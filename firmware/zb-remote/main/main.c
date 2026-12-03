/*
 * Zigbee-fjärrkontroll: 1–4 knappar + upp till 8 status-LED:ar.
 * Olimex ESP32-H2-DevKit-LiPo, ESP-IDF + esp-zigbee-sdk. Zigbee-roll: router.
 *
 *  - LED n   = endpoint LED_EP_BASE+n-1, med två kluster (server):
 *              On/Off        -> switch i HA (på/av)
 *              Analog Output -> number i HA, LED-läge 0 av, 1 på,
 *                               2 långsam blink, 3 snabb blink.
 *              Blinkningen sker i kortet; Zigbee bär bara lägesbytet.
 *  - Knapp n = endpoint BUTTON_EP_BASE+n-1, On/Off-kluster (klient).
 *              Skickar ett kommando till koordinatorn per händelse:
 *                kort tryck  -> "toggle"
 *                dubbeltryck -> "on"
 *                långt tryck -> "off"
 *              I ZHA blir det en zha_event med endpoint_id och command.
 */
#include <stdbool.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "nvs_flash.h"
#include "esp_zigbee_core.h"
#include "board_config.h"

#if BUTTON_COUNT < 1 || BUTTON_COUNT > 4
#error "BUTTON_COUNT måste vara 1–4"
#endif
#if LED_COUNT < 1 || LED_COUNT > 8
#error "LED_COUNT måste vara 1–8"
#endif

static const char *TAG = "zb_remote";
static volatile bool s_joined = false;

typedef enum { PRESS_SINGLE, PRESS_DOUBLE, PRESS_LONG } press_t;
static const char *PRESS_NAME[] = {"kort", "dubbel", "långt"};

/* LED-lägen. Styrs via Analog Output (number i HA) eller On/Off (switch i HA). */
enum { LED_OFF = 0, LED_ON = 1, LED_SLOW = 2, LED_FAST = 3 };
static volatile uint8_t s_led_mode[LED_COUNT];
static volatile int64_t s_led_since_ms[LED_COUNT]; /* när blinkningen startade */

/* ---------- GPIO ---------- */

static void led_set(int idx, bool on)
{
    gpio_set_level(LED_GPIOS[idx], LED_ACTIVE_HIGH ? on : !on);
}

/* Sätt ett LED-läge. Själva blinkandet sköts av led_tick() i knapptråden. */
static void led_mode_set(int idx, uint8_t mode)
{
    if (mode > LED_FAST) {
        mode = LED_FAST;
    }
    s_led_since_ms[idx] = esp_timer_get_time() / 1000;
    s_led_mode[idx] = mode;
    if (mode == LED_OFF || mode == LED_ON) {
        led_set(idx, mode == LED_ON);
    }
}

/* Anropas var 10:e ms. Blinkar börjar alltid med tänd fas. */
static void led_tick(int64_t now_ms)
{
    for (int i = 0; i < LED_COUNT; i++) {
        uint8_t mode = s_led_mode[i];
        if (mode == LED_SLOW || mode == LED_FAST) {
            int64_t half = mode == LED_SLOW ? LED_SLOW_HALF_MS : LED_FAST_HALF_MS;
            int64_t t = now_ms - s_led_since_ms[i];
            led_set(i, (t / half) % 2 == 0);
        }
    }
}

static void gpio_setup(void)
{
    for (int i = 0; i < LED_COUNT; i++) {
        gpio_reset_pin(LED_GPIOS[i]);
        gpio_set_direction(LED_GPIOS[i], GPIO_MODE_OUTPUT);
        led_set(i, false);
    }
    for (int i = 0; i < BUTTON_COUNT; i++) {
        gpio_reset_pin(BUTTON_GPIOS[i]);
        gpio_set_direction(BUTTON_GPIOS[i], GPIO_MODE_INPUT);
        gpio_set_pull_mode(BUTTON_GPIOS[i], GPIO_PULLUP_ONLY);
    }
    gpio_reset_pin(BOOT_BUTTON_GPIO);
    gpio_set_direction(BOOT_BUTTON_GPIO, GPIO_MODE_INPUT);
    gpio_set_pull_mode(BOOT_BUTTON_GPIO, GPIO_PULLUP_ONLY);

    gpio_reset_pin(STATUS_LED_GPIO);
    gpio_set_direction(STATUS_LED_GPIO, GPIO_MODE_OUTPUT);
    gpio_set_level(STATUS_LED_GPIO, 0);
}

/* Läs LED-lägesattributen och sätt LED:arna därefter. */
static void leds_sync_from_attributes(void)
{
    for (int i = 0; i < LED_COUNT; i++) {
        esp_zb_zcl_attr_t *a = esp_zb_zcl_get_attribute(
            LED_EP_BASE + i, ESP_ZB_ZCL_CLUSTER_ID_ANALOG_OUTPUT,
            ESP_ZB_ZCL_CLUSTER_SERVER_ROLE, ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_PRESENT_VALUE_ID);
        if (a && a->data_p) {
            led_mode_set(i, (uint8_t)(*(float *)a->data_p + 0.5f));
        }
    }
}

/* ---------- Knappar ---------- */

static void button_send(int idx, press_t type)
{
    ESP_LOGI(TAG, "Knapp %d: %s tryck", idx + 1, PRESS_NAME[type]);
    if (!s_joined) {
        return;
    }
    static const uint8_t cmd_for[] = {
        [PRESS_SINGLE] = ESP_ZB_ZCL_CMD_ON_OFF_TOGGLE_ID,
        [PRESS_DOUBLE] = ESP_ZB_ZCL_CMD_ON_OFF_ON_ID,
        [PRESS_LONG]   = ESP_ZB_ZCL_CMD_ON_OFF_OFF_ID,
    };
    esp_zb_zcl_on_off_cmd_t cmd = {0};
    cmd.zcl_basic_cmd.dst_addr_u.addr_short = 0x0000; /* koordinatorn */
    cmd.zcl_basic_cmd.dst_endpoint = 1;
    cmd.zcl_basic_cmd.src_endpoint = BUTTON_EP_BASE + idx;
    cmd.address_mode = ESP_ZB_APS_ADDR_MODE_16_ENDP_PRESENT;
    cmd.on_off_cmd_id = cmd_for[type];

    esp_zb_lock_acquire(portMAX_DELAY);
    esp_zb_zcl_on_off_cmd_req(&cmd);
    esp_zb_lock_release();
}

#define POLL_MS 10
#define DEBOUNCE_TICKS 3 /* 30 ms stabil nivå */

typedef struct {
    bool stable;          /* avstudsat läge: true = nere            */
    uint8_t cnt;          /* avstudsningsräknare                    */
    int64_t down_ms;      /* när senaste trycket började            */
    int64_t single_at_ms; /* >0: skicka kort tryck vid denna tid    */
    bool long_sent;       /* långt tryck redan skickat för trycket  */
    bool second;          /* pågående tryck är andra i ett dubbel   */
} btn_t;

static void button_task(void *arg)
{
    btn_t b[BUTTON_COUNT] = {0};
    uint32_t boot_held_ms = 0;
    uint32_t blink_ms = 0;

    while (true) {
        int64_t now = esp_timer_get_time() / 1000;

        for (int i = 0; i < BUTTON_COUNT; i++) {
            bool raw = gpio_get_level(BUTTON_GPIOS[i]) == 0;

            if (raw != b[i].stable) {
                if (++b[i].cnt >= DEBOUNCE_TICKS) {
                    b[i].stable = raw;
                    b[i].cnt = 0;
                    if (raw) { /* nedtryck */
                        b[i].down_ms = now;
                        b[i].long_sent = false;
                        if (b[i].single_at_ms > 0) { /* inom dubbelklickfönstret */
                            b[i].single_at_ms = 0;
                            b[i].second = true;
                        } else {
                            b[i].second = false;
                        }
                    } else { /* släppt */
                        if (b[i].long_sent) {
                            /* redan hanterat */
                        } else if (b[i].second) {
                            button_send(i, PRESS_DOUBLE);
                            b[i].second = false;
                        } else {
                            b[i].single_at_ms = now + DOUBLE_CLICK_MS;
                        }
                    }
                }
            } else {
                b[i].cnt = 0;
            }

            /* Långt tryck: skickas medan knappen fortfarande hålls. */
            if (b[i].stable && !b[i].long_sent && !b[i].second &&
                now - b[i].down_ms >= LONG_PRESS_MS) {
                b[i].long_sent = true;
                button_send(i, PRESS_LONG);
            }

            /* Kort tryck: skickas när dubbelklickfönstret gått ut. */
            if (b[i].single_at_ms > 0 && now >= b[i].single_at_ms) {
                b[i].single_at_ms = 0;
                button_send(i, PRESS_SINGLE);
            }
        }

        /* Kortets BOOT-knapp: håll 5 s för fabriksåterställning av Zigbee. */
        if (gpio_get_level(BOOT_BUTTON_GPIO) == 0) {
            boot_held_ms += POLL_MS;
            if (boot_held_ms == FACTORY_RESET_HOLD_MS) {
                ESP_LOGW(TAG, "Fabriksåterställer Zigbee – startar om och söker nätverk");
                esp_zb_lock_acquire(portMAX_DELAY);
                esp_zb_factory_reset(); /* startar om enheten */
                esp_zb_lock_release();
            }
        } else {
            boot_held_ms = 0;
        }

        led_tick(now);

        /* Kortets LED: blinkar (1 Hz) tills ansluten, sedan släckt. */
        blink_ms += POLL_MS;
        gpio_set_level(STATUS_LED_GPIO, !s_joined && (blink_ms % 1000) < 500);

        vTaskDelay(pdMS_TO_TICKS(POLL_MS));
    }
}

/* ---------- Zigbee ---------- */

/* Skicka ett attributvärde till koordinatorn så att HA visar rätt läge.
 * Anropas från Zigbee-tråden (action handler), så inget lås behövs. */
static void attr_report(uint8_t ep, uint16_t cluster, uint16_t attr)
{
    if (!s_joined) {
        return;
    }
    esp_zb_zcl_report_attr_cmd_t cmd = {0};
    cmd.zcl_basic_cmd.dst_addr_u.addr_short = 0x0000;
    cmd.zcl_basic_cmd.dst_endpoint = 1;
    cmd.zcl_basic_cmd.src_endpoint = ep;
    cmd.address_mode = ESP_ZB_APS_ADDR_MODE_16_ENDP_PRESENT;
    cmd.clusterID = cluster;
    cmd.attributeID = attr;
    cmd.direction = ESP_ZB_ZCL_CMD_DIRECTION_TO_CLI;
    esp_zb_zcl_report_attr_cmd_req(&cmd);
}

static esp_err_t zb_action_handler(esp_zb_core_action_callback_id_t id, const void *message)
{
    if (id != ESP_ZB_CORE_SET_ATTR_VALUE_CB_ID) {
        return ESP_OK;
    }
    const esp_zb_zcl_set_attr_value_message_t *m = message;
    if (!m || m->info.status != ESP_ZB_ZCL_STATUS_SUCCESS) {
        return ESP_ERR_INVALID_ARG;
    }
    int ep = m->info.dst_endpoint;
    if (ep < LED_EP_BASE || ep >= LED_EP_BASE + LED_COUNT || !m->attribute.data.value) {
        return ESP_OK;
    }
    int idx = ep - LED_EP_BASE;

    if (m->info.cluster == ESP_ZB_ZCL_CLUSTER_ID_ON_OFF &&
        m->attribute.id == ESP_ZB_ZCL_ATTR_ON_OFF_ON_OFF_ID) {
        /* Switchen i HA: på = fast sken, av = släckt. Spegla till lägesattributet. */
        bool on = *(bool *)m->attribute.data.value;
        ESP_LOGI(TAG, "LED %d -> %s", idx + 1, on ? "på" : "av");
        led_mode_set(idx, on ? LED_ON : LED_OFF);
        float mode = on ? LED_ON : LED_OFF;
        esp_zb_zcl_set_attribute_val(ep, ESP_ZB_ZCL_CLUSTER_ID_ANALOG_OUTPUT,
                                     ESP_ZB_ZCL_CLUSTER_SERVER_ROLE,
                                     ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_PRESENT_VALUE_ID, &mode, false);
        attr_report(ep, ESP_ZB_ZCL_CLUSTER_ID_ANALOG_OUTPUT,
                    ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_PRESENT_VALUE_ID);
    } else if (m->info.cluster == ESP_ZB_ZCL_CLUSTER_ID_ANALOG_OUTPUT &&
               m->attribute.id == ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_PRESENT_VALUE_ID) {
        /* LED-läget i HA (number): 0 av, 1 på, 2 långsam blink, 3 snabb blink. */
        float v = *(float *)m->attribute.data.value;
        uint8_t mode = v <= 0 ? LED_OFF : (uint8_t)(v + 0.5f);
        static const char *names[] = {"av", "på", "långsam blink", "snabb blink"};
        led_mode_set(idx, mode);
        ESP_LOGI(TAG, "LED %d -> %s", idx + 1, names[s_led_mode[idx]]);
        /* Switchen visar "på" så länge LED:en lyser eller blinkar. */
        bool on = s_led_mode[idx] != LED_OFF;
        esp_zb_zcl_set_attribute_val(ep, ESP_ZB_ZCL_CLUSTER_ID_ON_OFF,
                                     ESP_ZB_ZCL_CLUSTER_SERVER_ROLE,
                                     ESP_ZB_ZCL_ATTR_ON_OFF_ON_OFF_ID, &on, false);
        attr_report(ep, ESP_ZB_ZCL_CLUSTER_ID_ON_OFF, ESP_ZB_ZCL_ATTR_ON_OFF_ON_OFF_ID);
    }
    return ESP_OK;
}

static void bdb_start_cb(uint8_t mode_mask)
{
    if (esp_zb_bdb_start_top_level_commissioning(mode_mask) != ESP_OK) {
        ESP_LOGE(TAG, "Kunde inte starta commissioning");
    }
}

void esp_zb_app_signal_handler(esp_zb_app_signal_t *signal_struct)
{
    uint32_t *p_sg_p = signal_struct->p_app_signal;
    esp_err_t err = signal_struct->esp_err_status;
    esp_zb_app_signal_type_t sig = *p_sg_p;

    switch (sig) {
    case ESP_ZB_ZDO_SIGNAL_SKIP_STARTUP:
        esp_zb_bdb_start_top_level_commissioning(ESP_ZB_BDB_MODE_INITIALIZATION);
        break;
    case ESP_ZB_BDB_SIGNAL_DEVICE_FIRST_START:
    case ESP_ZB_BDB_SIGNAL_DEVICE_REBOOT:
        if (err == ESP_OK) {
            if (esp_zb_bdb_is_factory_new()) {
                ESP_LOGI(TAG, "Ny enhet – söker nätverk (aktivera parning i HA)");
                esp_zb_bdb_start_top_level_commissioning(ESP_ZB_BDB_MODE_NETWORK_STEERING);
            } else {
                ESP_LOGI(TAG, "Återansluten till nätverket");
                s_joined = true;
                leds_sync_from_attributes();
            }
        } else {
            ESP_LOGW(TAG, "Zigbee-start misslyckades (%s), försöker igen", esp_err_to_name(err));
            esp_zb_scheduler_alarm((esp_zb_callback_t)bdb_start_cb,
                                   ESP_ZB_BDB_MODE_INITIALIZATION, 1000);
        }
        break;
    case ESP_ZB_BDB_SIGNAL_STEERING:
        if (err == ESP_OK) {
            ESP_LOGI(TAG, "Ansluten! PAN 0x%04hx, kanal %d, adress 0x%04hx",
                     esp_zb_get_pan_id(), esp_zb_get_current_channel(),
                     esp_zb_get_short_address());
            s_joined = true;
            leds_sync_from_attributes();
        } else {
            ESP_LOGI(TAG, "Inget nätverk hittat, försöker igen om 5 s");
            esp_zb_scheduler_alarm((esp_zb_callback_t)bdb_start_cb,
                                   ESP_ZB_BDB_MODE_NETWORK_STEERING, 5000);
        }
        break;
    case ESP_ZB_ZDO_SIGNAL_LEAVE:
        s_joined = false;
        break;
    default:
        ESP_LOGI(TAG, "ZDO-signal: %s (0x%x), status: %s",
                 esp_zb_zdo_signal_to_string(sig), sig, esp_err_to_name(err));
        break;
    }
}

static void add_endpoint(esp_zb_ep_list_t *ep_list, esp_zb_cluster_list_t *cl,
                         uint8_t ep, uint16_t device_id)
{
    esp_zb_endpoint_config_t cfg = {
        .endpoint = ep,
        .app_profile_id = ESP_ZB_AF_HA_PROFILE_ID,
        .app_device_id = device_id,
        .app_device_version = 0,
    };
    ESP_ERROR_CHECK(esp_zb_ep_list_add_ep(ep_list, cl, cfg));
}

static esp_zb_attribute_list_t *make_basic(bool with_names)
{
    esp_zb_basic_cluster_cfg_t basic_cfg = {
        .zcl_version = ESP_ZB_ZCL_BASIC_ZCL_VERSION_DEFAULT_VALUE,
        .power_source = 0x04, /* DC-källa (USB) */
    };
    esp_zb_attribute_list_t *basic = esp_zb_basic_cluster_create(&basic_cfg);
    if (with_names) {
        esp_zb_basic_cluster_add_attr(basic, ESP_ZB_ZCL_ATTR_BASIC_MANUFACTURER_NAME_ID,
                                      (void *)ZB_MANUFACTURER);
        esp_zb_basic_cluster_add_attr(basic, ESP_ZB_ZCL_ATTR_BASIC_MODEL_IDENTIFIER_ID,
                                      (void *)ZB_MODEL);
        esp_zb_basic_cluster_add_attr(basic, ESP_ZB_ZCL_ATTR_BASIC_SW_BUILD_ID,
                                      (void *)ZB_SW_BUILD_ID);
    }
    return basic;
}

static void zigbee_task(void *arg)
{
    esp_zb_cfg_t nwk_cfg = {
        .esp_zb_role = ESP_ZB_DEVICE_TYPE_ROUTER,
        .install_code_policy = false,
        .nwk_cfg.zczr_cfg = { .max_children = 10 },
    };
    esp_zb_init(&nwk_cfg);

    esp_zb_ep_list_t *ep_list = esp_zb_ep_list_create();

    /* LED-endpoints: On/Off-server. Endpoint 1 bär även tillverkare/modell + Identify. */
    for (int i = 0; i < LED_COUNT; i++) {
        esp_zb_cluster_list_t *cl = esp_zb_zcl_cluster_list_create();
        esp_zb_cluster_list_add_basic_cluster(cl, make_basic(i == 0),
                                              ESP_ZB_ZCL_CLUSTER_SERVER_ROLE);
        if (i == 0) {
            esp_zb_identify_cluster_cfg_t id_cfg = {
                .identify_time = ESP_ZB_ZCL_IDENTIFY_IDENTIFY_TIME_DEFAULT_VALUE,
            };
            esp_zb_cluster_list_add_identify_cluster(cl, esp_zb_identify_cluster_create(&id_cfg),
                                                     ESP_ZB_ZCL_CLUSTER_SERVER_ROLE);
        }
        esp_zb_on_off_cluster_cfg_t onoff_cfg = { .on_off = false };
        esp_zb_cluster_list_add_on_off_cluster(cl, esp_zb_on_off_cluster_create(&onoff_cfg),
                                               ESP_ZB_ZCL_CLUSTER_SERVER_ROLE);

        /* LED-läge 0–3 som Analog Output -> number-entitet i ZHA. */
        esp_zb_analog_output_cluster_cfg_t ao_cfg = {
            .out_of_service = false,
            .present_value = LED_OFF,
            .status_flags = 0,
        };
        esp_zb_attribute_list_t *ao = esp_zb_analog_output_cluster_create(&ao_cfg);
        float ao_min = 0, ao_max = 3, ao_res = 1;
        esp_zb_analog_output_cluster_add_attr(ao, ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_MIN_PRESENT_VALUE_ID, &ao_min);
        esp_zb_analog_output_cluster_add_attr(ao, ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_MAX_PRESENT_VALUE_ID, &ao_max);
        esp_zb_analog_output_cluster_add_attr(ao, ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_RESOLUTION_ID, &ao_res);
        esp_zb_analog_output_cluster_add_attr(ao, ESP_ZB_ZCL_ATTR_ANALOG_OUTPUT_DESCRIPTION_ID,
                                              (void *)"\x08" "LED mode");
        esp_zb_cluster_list_add_analog_output_cluster(cl, ao, ESP_ZB_ZCL_CLUSTER_SERVER_ROLE);

        add_endpoint(ep_list, cl, LED_EP_BASE + i, ESP_ZB_HA_ON_OFF_OUTPUT_DEVICE_ID);
    }

    /* Knapp-endpoints: On/Off-klient (skickar kommandon). */
    for (int i = 0; i < BUTTON_COUNT; i++) {
        esp_zb_cluster_list_t *cl = esp_zb_zcl_cluster_list_create();
        esp_zb_cluster_list_add_basic_cluster(cl, make_basic(false),
                                              ESP_ZB_ZCL_CLUSTER_SERVER_ROLE);
        esp_zb_cluster_list_add_on_off_cluster(cl,
            esp_zb_zcl_attr_list_create(ESP_ZB_ZCL_CLUSTER_ID_ON_OFF),
            ESP_ZB_ZCL_CLUSTER_CLIENT_ROLE);
        add_endpoint(ep_list, cl, BUTTON_EP_BASE + i, ESP_ZB_HA_ON_OFF_SWITCH_DEVICE_ID);
    }

    esp_zb_device_register(ep_list);
    esp_zb_core_action_handler_register(zb_action_handler);
    esp_zb_set_primary_network_channel_set(ESP_ZB_TRANSCEIVER_ALL_CHANNELS_MASK);
    ESP_ERROR_CHECK(esp_zb_start(false));
    esp_zb_stack_main_loop();
}

void app_main(void)
{
    esp_zb_platform_config_t config = {
        .radio_config = { .radio_mode = ZB_RADIO_MODE_NATIVE },
        .host_config = { .host_connection_mode = ZB_HOST_CONNECTION_MODE_NONE },
    };
    ESP_ERROR_CHECK(nvs_flash_init());
    ESP_ERROR_CHECK(esp_zb_platform_config(&config));

    ESP_LOGI(TAG, "seq-remote firmware %s", FW_VERSION);
    gpio_setup();
    xTaskCreate(zigbee_task, "zigbee", 4096, NULL, 5, NULL);
    xTaskCreate(button_task, "buttons", 3072, NULL, 4, NULL);
}
