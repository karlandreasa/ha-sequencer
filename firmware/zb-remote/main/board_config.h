#pragma once
/*
 * Hårdvarukonfiguration för Olimex ESP32-H2-DevKit-LiPo (Rev A).
 * Källa: Olimex schema ESP32-H2-DevKit-LiPo_Rev_A.pdf + användarmanual.
 *
 * Upptagna pinnar på kortet:
 *   GPIO8   användar-LED (LED1)              – strapping (boot-läge)
 *   GPIO9   användarknapp (BUT1/BOOT)        – strapping (boot-läge)
 *   GPIO23/24  UART0 -> CH340X (USB-seriell, konsol)
 *   GPIO26/27  USB direkt till ESP32-H2
 *   GPIO25  PWR_SENS (bara om bygel PWR_SENSE_E1 löds) – strapping (JTAG)
 *   GPIO2   BAT_SENS (bara om bygel BAT_SENS_E1 löds) – lämna bygeln öppen!
 *   GPIO12/22  I2C SCL/SDA på pUEXT + Qwiic, har 2,2k pull-up -> bra som knappar
 *   GPIO10/11  UART1 på pUEXT – lediga om inget sitter i pUEXT
 *   GPIO0,1,3,4,5  SPI på pUEXT – lediga om inget sitter i pUEXT
 *   GPIO13/14  32 kHz-kristall är INTE monterad -> lediga
 */

/* Knappar: 1–4 st. GPIO <-> knapp <-> GND. */
#define BUTTON_COUNT 4
static const int BUTTON_GPIOS[BUTTON_COUNT] = {10, 11, 12, 22};

/* Status-LED:ar: 1–8 st. GPIO -> motstånd (330–1k) -> LED -> GND.
 * Ordningen följer stiftlisten J1 (pinne 3–10). */
#define LED_COUNT 8
static const int LED_GPIOS[LED_COUNT] = {0, 1, 2, 3, 13, 14, 4, 5};
#define LED_ACTIVE_HIGH 1

/* Blinktakt (halv period). Samma takt som Sequencer använder. */
#define LED_SLOW_HALF_MS 700
#define LED_FAST_HALF_MS 180

/* Kortets egen LED (GPIO8): blinkar tills enheten är ansluten till Zigbee. */
#define STATUS_LED_GPIO 8

/* Kortets knapp (GPIO9): håll 5 s för att lämna nätverket och para om. */
#define BOOT_BUTTON_GPIO 9
#define FACTORY_RESET_HOLD_MS 5000

/* Trycktider */
#define LONG_PRESS_MS   800 /* hålls minst så länge = långt tryck        */
#define DOUBLE_CLICK_MS 300 /* max paus mellan två tryck = dubbeltryck   */

/* Zigbee-endpoints */
#define LED_EP_BASE 1     /* LED 1..8   -> endpoint 1..8   */
#define BUTTON_EP_BASE 11 /* Knapp 1..4 -> endpoint 11..14 */

/* Visas i Home Assistant. Första tecknet är strängens längd (ZCL-format). */
#define ZB_MANUFACTURER "\x0C" "karlandreasa"
#define ZB_MODEL        "\x0A" "seq-remote"

/* Firmwareversion – visas som "Firmware" på enhetssidan i ZHA. */
#define FW_VERSION      "0.2.0"
#define ZB_SW_BUILD_ID  "\x05" FW_VERSION
