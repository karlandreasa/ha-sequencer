# seq-remote – Zigbee remote for Sequencer (v0.2)

🇬🇧 English · 🇸🇪 [Svenska](README.sv.md)

Firmware for a DIY Zigbee remote with **1–4 push buttons** and **up to 8 status LEDs**. It is made for Sequencer but works with any Home Assistant setup that uses ZHA.

- The buttons tell apart a **short press, a double press and a long press**.
- Each LED becomes a **switch** and an **LED mode** (off, on, slow or fast blink) in Home Assistant. The board does the blinking itself, so Zigbee only carries the mode change. Sequencer can use the LED as a group's status LED.
- The board is powered over USB-C and acts as a **Zigbee router**, so it also strengthens your mesh.

> **Status v0.2:** not yet tested on real hardware. Please report any issues.

## Hardware

| Part | Qty | Note |
|---|---|---|
| [Olimex ESP32-H2-DevKit-LiPo](https://www.olimex.com/Products/IoT/ESP32-H2/ESP32-H2-DevKit-LiPo/) | 1 | About EUR 8. Other ESP32-H2 or ESP32-C6 boards also work, but the pins need changing. |
| Push button (normally open) | 1–4 | Any type. No resistor needed. |
| LED | 1–8 | Any 3 mm or 5 mm LED. |
| Resistor, 330 Ω–1 kΩ | 1 per LED | 1 kΩ is plenty for modern LEDs and is gentle on the GPIO pins. |
| USB-C cable and power supply | 1 | Power. |

## The board: what is already in use

This comes from the Olimex schematic (Rev A) and user manual.

| GPIO | Used by the board for | Consequence |
|---|---|---|
| 8 | User LED (LED1) | The firmware uses it as the Zigbee status light. |
| 9 | User button (BUT1/BOOT) | The firmware uses it to re-pair (hold for 5 s). |
| 23, 24 | UART0 to the CH340X (USB serial) | Console and flashing. Do not use. |
| 26, 27 | Native USB | Do not use. |
| 25 | PWR_SENS, only if the PWR_SENSE_E1 jumper is soldered | Strapping pin. Not used. |
| 2 | BAT_SENS, only if the BAT_SENS_E1 jumper is soldered | **Keep the jumper open** (it is open from the factory), because GPIO2 drives LED 3. |
| 12, 22 | I²C on pUEXT and Qwiic, with 2.2 kΩ pull-ups on the board | Work well as button inputs. Leave Qwiic empty. |
| 10, 11 | UART1 on pUEXT | Used for buttons. Leave pUEXT empty. |
| 0, 1, 3, 4, 5 | SPI on pUEXT | Used for LEDs. Leave pUEXT empty. |
| 13, 14 | 32 kHz crystal, but it is **not fitted** | Free, used for LEDs. |

## Wiring

The board has two 15-pin headers, **J1** and **J3**. On the board they are labelled **EXT1** and **EXT2**. Pin 1 is the one closest to the antenna. The pin numbering is on page 7 of the [Olimex manual](https://github.com/OLIMEX/ESP32-H2-DevKit-Lipo/blob/main/DOCUMENTS/ESP32-H2-DevKit-Lipo-user-manual.pdf). It is also compatible with Espressif's ESP32-H2-DevKitM-1.

### Buttons – header J3

Wire each button between its GPIO pin and GND. The board enables an internal pull-up, so no resistors are needed.

| Button | GPIO | J3 pin | GND |
|---|---|---|---|
| Button 1 | GPIO10 | J3-4 | J3-1, J3-10, J3-12 or J3-15 |
| Button 2 | GPIO11 | J3-5 | ″ |
| Button 3 | GPIO12 | J3-7 | ″ |
| Button 4 | GPIO22 | J3-9 | ″ |

### LEDs – header J1

Wire each LED like this: **GPIO pin → resistor → the LED's long leg (anode) → short leg (cathode) → GND**.

| LED | GPIO | J1 pin | GND |
|---|---|---|---|
| LED 1 | GPIO0 | J1-3 | J1-13 or J1-15 |
| LED 2 | GPIO1 | J1-4 | ″ |
| LED 3 | GPIO2 | J1-5 | ″ |
| LED 4 | GPIO3 | J1-6 | ″ |
| LED 5 | GPIO13 | J1-7 | ″ |
| LED 6 | GPIO14 | J1-8 | ″ |
| LED 7 | GPIO4 | J1-9 | ″ |
| LED 8 | GPIO5 | J1-10 | ″ |

Leave the other pins alone:

| Pin | Function |
|---|---|
| J1-1 | 3.3 V |
| J1-2 | EN (reset) |
| J1-12 | VBAT |
| J1-14 | **+5 V input only** |
| J3-2, J3-3 | UART0 |
| J3-6 | GPIO25 |
| J3-8 | Board LED |
| J3-11 | Board button |
| J3-13, J3-14 | USB |

### Fewer buttons or LEDs

Change `BUTTON_COUNT` and `LED_COUNT` in [`main/board_config.h`](main/board_config.h). The firmware uses the first pins in each list. You can also change the pins, the press timings and the LED polarity (`LED_ACTIVE_HIGH`) there.

## Build and flash

1. Install [ESP-IDF](https://docs.espressif.com/projects/esp-idf/en/stable/esp32h2/get-started/), version 5.3 or later. The easiest way is the "ESP-IDF" extension for VS Code or the install script.
2. Connect the board to your computer through the USB-C port **marked UART** (CH340X).
   - Linux: the port is usually `/dev/ttyUSB0`.
   - macOS: `/dev/cu.wchusbserial…`.
   - Windows: `COMx`.
3. Run the commands below. The Zigbee libraries (`esp-zigbee-lib` and `esp-zboss-lib`) are downloaded automatically on the first build.

   ```sh
   cd firmware/zb-remote
   idf.py set-target esp32h2
   idf.py build
   idf.py -p /dev/ttyUSB0 erase-flash flash monitor
   ```

4. Use `erase-flash` **the first time**, so the Zigbee storage is guaranteed to be empty. For later updates, `flash` is enough and the board keeps its pairing.
5. If flashing does not start: hold **BUT1**, press **RST**, release BUT1 and try again.

When everything works, the monitor shows:

```
seq-remote firmware 0.2.0
Ny enhet – söker nätverk (aktivera parning i HA)
```

## Pair with Home Assistant (ZHA)

1. Go to **Settings → Devices & services → Zigbee Home Automation → Add device**.
2. Power the board. Its green LED **blinks** while it searches for a network and **turns off** once it has joined.
3. The device appears as **karlandreasa seq-remote**, with firmware version 0.2.0 on the device page.

Pairing not working? Hold **BUT1 for 5 seconds**. The board leaves the network, restarts and searches again.

## What appears in Home Assistant

### LEDs = switch + LED mode

LEDs 1–8 are endpoints 1–8. Each LED gives two entities, and they are linked:

| Entity | Does |
|---|---|
| `switch.…` | **On** = steady light, **off** = dark. Shows "on" while the LED blinks too. |
| `number.…` (LED mode) | **0** off, **1** on, **2** slow blink (0.7 s), **3** fast blink (0.18 s) |

The board does the blinking. A mode change is a single Zigbee message, however long the LED blinks. You may want to rename the entities, for example "Stage status".

### Buttons = `zha_event`

The buttons create no entities. Instead, every press sends an event:

| Press | `command` | When it is sent |
|---|---|---|
| Short press | `toggle` | 300 ms after you release the button (the firmware waits to see whether a second press follows) |
| Double press | `on` | When you release the second press. There may be at most 300 ms between the two presses. |
| Long press | `off` | As soon as you have held the button for 0.8 s, while you are still holding it |

Buttons 1–4 have `endpoint_id` 11–14. Under **Developer tools → Events** you can listen to `zha_event` and watch the presses live.

## Using it with Sequencer

**Remote:**
1. Go to the **Remotes** tab and add a button.
2. Start **Listen** and press the button the way you want to use it, for example a double press on button 2.
3. Sequencer captures the `zha_event` with the right endpoint and command.

Each press type on each button can therefore do its own thing. Four buttons give up to twelve functions.

**Status LED:** On the **Groups** tab, choose the LED's **number entity (LED mode)** as the group's status LED. Sequencer then only sends mode changes, and the board blinks by itself. This needs Sequencer 0.8.1 or later. Choosing the switch instead also works, but then Sequencer blinks it by switching it off and on over Zigbee.

## Known limitations in v0.1

- **Not tested on hardware.** The esp-zigbee-sdk API sometimes changes between versions. If the build complains about a field name, open an issue with the error message.
- **The LED state is not kept through a power cut.** The LEDs are off after a restart until Home Assistant sets them again.
- **No ZHA quirk yet.** The buttons cannot be picked as "device triggers" in the automation editor. Use Sequencer's Listen mode or an event trigger in YAML.

## Example: automation without Sequencer

```yaml
triggers:
  - trigger: event
    event_type: zha_event
    event_data:
      device_ieee: "xx:xx:xx:xx:xx:xx:xx:xx"   # shown on the device page
      endpoint_id: 11                          # button 1
      command: "on"                            # double press
actions:
  - action: light.toggle
    target:
      entity_id: light.stage
```

## Example: blink LED 1 from an automation

```yaml
actions:
  - action: number.set_value
    target:
      entity_id: number.karlandreasa_seq_remote_led_mode   # see your entity id
    data:
      value: 2   # slow blink
```

## Versions

| Version | Changes |
|---|---|
| 0.2.0 | The board does the blinking. New LED mode (number) per LED: 0 off, 1 on, 2 slow, 3 fast. |
| 0.1.0 | First release: 1–4 buttons (short, double and long press), 1–8 LEDs, router, status light and re-pairing via BUT1. |
