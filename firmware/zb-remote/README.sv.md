# seq-remote – Zigbee-fjärrkontroll för Sequencer (v0.2)

🇬🇧 [English](README.md) · 🇸🇪 Svenska

Firmware för en hemmabyggd Zigbee-fjärrkontroll med **1–4 tryckknappar** och **upp till 8 status-LED:ar**. Den är gjord för Sequencer men fungerar med vilken Home Assistant-installation som helst med ZHA.

- Knapparna skiljer på **kort tryck, dubbeltryck och långt tryck**.
- Varje LED blir en **switch** och ett **LED-läge** (av, på, långsam eller snabb blink) i Home Assistant. Blinkningen sker i kortet, så Zigbee bär bara själva lägesbytet. Sequencer kan använda LED:en som status-LED för en grupp.
- Kortet drivs via USB-C och är en **Zigbee-router**, så det förstärker också Zigbee-nätet.

> **Status v0.2:** otestad på riktig hårdvara. Rapportera gärna problem.

## Hårdvara

| Del | Antal | Kommentar |
|---|---|---|
| [Olimex ESP32-H2-DevKit-LiPo](https://www.olimex.com/Products/IoT/ESP32-H2/ESP32-H2-DevKit-LiPo/) | 1 | Ca 8 EUR. Andra ESP32-H2- och ESP32-C6-kort fungerar också, men då behöver pinnarna ändras. |
| Tryckknapp (slutande) | 1–4 | Valfri typ. Ingen resistor behövs. |
| LED | 1–8 | Valfri 3 mm- eller 5 mm-LED. |
| Resistor, 330 Ω–1 kΩ | 1 per LED | 1 kΩ räcker gott för moderna LED:ar och skonar GPIO-pinnarna. |
| USB-C-kabel och nätdel | 1 | Strömförsörjning. |

## Kortet: vad som redan är upptaget

Uppgifterna kommer från Olimex schema (Rev A) och användarmanual.

| GPIO | Används av kortet till | Följd |
|---|---|---|
| 8 | Användar-LED (LED1) | Firmwaren använder den som Zigbee-statuslampa. |
| 9 | Användarknapp (BUT1/BOOT) | Firmwaren använder den för att para om (håll 5 s). |
| 23, 24 | UART0 till CH340X (USB-seriell) | Konsol och flashning. Rör inte. |
| 26, 27 | USB direkt till ESP32-H2 | Rör inte. |
| 25 | PWR_SENS, bara om bygeln PWR_SENSE_E1 är lödd | Strapping-pinne. Används inte. |
| 2 | BAT_SENS, bara om bygeln BAT_SENS_E1 är lödd | **Bygeln måste vara öppen** (så är den från fabrik), eftersom GPIO2 används för LED 3. |
| 12, 22 | I²C på pUEXT och Qwiic, med 2,2 kΩ pull-up på kortet | Fungerar bra som knappingångar. Koppla inget till Qwiic. |
| 10, 11 | UART1 på pUEXT | Används till knappar. Koppla inget till pUEXT. |
| 0, 1, 3, 4, 5 | SPI på pUEXT | Används till LED:ar. Koppla inget till pUEXT. |
| 13, 14 | 32 kHz-kristall, men den är **inte monterad** | Lediga, används till LED:ar. |

## Koppling

Kortet har två stiftlister med 15 pinnar vardera, **J1** och **J3**. På kretskortet är de märkta **EXT1** och **EXT2**. Pinne 1 är den som ligger närmast antennen. Pinnumreringen finns i [Olimex manual](https://github.com/OLIMEX/ESP32-H2-DevKit-Lipo/blob/main/DOCUMENTS/ESP32-H2-DevKit-Lipo-user-manual.pdf) på sidan 7. Den är också kompatibel med Espressifs ESP32-H2-DevKitM-1.

### Knappar – stiftlist J3

Varje knapp kopplas mellan GPIO-pinnen och GND. Kortet aktiverar en intern pull-up, så inga resistorer behövs.

| Knapp | GPIO | J3-pinne | GND |
|---|---|---|---|
| Knapp 1 | GPIO10 | J3-4 | J3-1, J3-10, J3-12 eller J3-15 |
| Knapp 2 | GPIO11 | J3-5 | ″ |
| Knapp 3 | GPIO12 | J3-7 | ″ |
| Knapp 4 | GPIO22 | J3-9 | ″ |

### LED:ar – stiftlist J1

Koppla varje LED så här: **GPIO-pinne → resistor → LED:ens långa ben (anod) → kort ben (katod) → GND**.

| LED | GPIO | J1-pinne | GND |
|---|---|---|---|
| LED 1 | GPIO0 | J1-3 | J1-13 eller J1-15 |
| LED 2 | GPIO1 | J1-4 | ″ |
| LED 3 | GPIO2 | J1-5 | ″ |
| LED 4 | GPIO3 | J1-6 | ″ |
| LED 5 | GPIO13 | J1-7 | ″ |
| LED 6 | GPIO14 | J1-8 | ″ |
| LED 7 | GPIO4 | J1-9 | ″ |
| LED 8 | GPIO5 | J1-10 | ″ |

Rör inte de övriga pinnarna:

| Pinne | Funktion |
|---|---|
| J1-1 | 3,3 V |
| J1-2 | EN (reset) |
| J1-12 | VBAT |
| J1-14 | **Endast +5 V in** |
| J3-2, J3-3 | UART0 |
| J3-6 | GPIO25 |
| J3-8 | Kortets LED |
| J3-11 | Kortets knapp |
| J3-13, J3-14 | USB |

### Färre knappar eller LED:ar

Ändra `BUTTON_COUNT` och `LED_COUNT` i [`main/board_config.h`](main/board_config.h). Firmwaren använder de första pinnarna i respektive lista. Där kan du också byta pinnar, ändra trycktider och vända LED-polariteten (`LED_ACTIVE_HIGH`).

## Bygga och flasha

1. Installera [ESP-IDF](https://docs.espressif.com/projects/esp-idf/en/stable/esp32h2/get-started/), version 5.3 eller senare. Det enklaste är VS Code-tillägget "ESP-IDF" eller installationsskriptet.
2. Koppla kortet till datorn via USB-C-porten **märkt UART** (CH340X).
   - Linux: porten heter oftast `/dev/ttyUSB0`.
   - macOS: `/dev/cu.wchusbserial…`.
   - Windows: `COMx`.
3. Kör kommandona nedan. Zigbee-biblioteken (`esp-zigbee-lib` och `esp-zboss-lib`) hämtas automatiskt vid första bygget.

   ```sh
   cd firmware/zb-remote
   idf.py set-target esp32h2
   idf.py build
   idf.py -p /dev/ttyUSB0 erase-flash flash monitor
   ```

4. Använd `erase-flash` **första gången**. Då är Zigbee-lagringen garanterat tom. Vid senare uppdateringar räcker `flash`, och då behåller kortet sin parning.
5. Om flashningen inte startar: håll in **BUT1**, tryck på **RST**, släpp BUT1 och försök igen.

När allt fungerar ser du i monitorn:

```
seq-remote firmware 0.2.0
Ny enhet – söker nätverk (aktivera parning i HA)
```

## Para med Home Assistant (ZHA)

1. Gå till **Inställningar → Enheter och tjänster → Zigbee Home Automation → Lägg till enhet**.
2. Sätt ström på kortet. Kortets gröna LED **blinkar** medan det letar efter ett nätverk och **slocknar** när det har anslutit.
3. Enheten dyker upp som **karlandreasa seq-remote**, med firmwareversionen 0.2.0 på enhetssidan.

Lyckas inte parningen? Håll in **BUT1 i 5 sekunder**. Då lämnar kortet nätverket, startar om och söker igen.

## Vad som syns i Home Assistant

### LED:ar = switch + LED-läge

LED 1–8 är endpoint 1–8. Varje LED ger två entiteter, och de hänger ihop:

| Entitet | Gör |
|---|---|
| `switch.…` | **På** = fast sken, **av** = släckt. Visar "på" även när LED:en blinkar. |
| `number.…` (LED mode) | **0** av, **1** på, **2** långsam blink (0,7 s), **3** snabb blink (0,18 s) |

Blinkningen sker i kortet. Ett lägesbyte är ett enda Zigbee-meddelande, oavsett hur länge LED:en blinkar. Byt gärna namn på entiteterna, till exempel "Status scen".

### Knappar = `zha_event`

Knapparna skapar inga entiteter. Varje tryck skickar i stället en händelse:

| Tryck | `command` | När skickas den |
|---|---|---|
| Kort tryck | `toggle` | 300 ms efter att du släppt knappen (firmwaren väntar för att se om ett andra tryck kommer) |
| Dubbeltryck | `on` | När du släpper andra trycket. De två trycken får ha högst 300 ms paus emellan. |
| Långt tryck | `off` | Direkt när du har hållit knappen i 0,8 s, medan du fortfarande håller den |

Knapp 1–4 har `endpoint_id` 11–14. Under **Utvecklarverktyg → Händelser** kan du lyssna på `zha_event` och se trycken live.

## Användning med Sequencer

**Fjärrkontroll:**
1. Gå till fliken **Fjärrkontroller** och lägg till en knapp.
2. Starta **Lyssna** och tryck på knappen på det sätt du vill använda den, till exempel ett dubbeltryck på knapp 2.
3. Sequencer fångar `zha_event` med rätt endpoint och kommando.

Varje trycktyp på varje knapp kan alltså göra en egen sak. Fyra knappar ger upp till tolv funktioner.

**Status-LED:** Under fliken **Grupper** väljer du LED:ens **number-entitet (LED mode)** som gruppens status-LED. Sequencer skickar då bara lägesbyten, och kortet blinkar själv. Kräver Sequencer 0.8.1 eller senare. Väljer du switchen i stället fungerar det också, men då blinkar Sequencer genom att slå av och på över Zigbee.

## Kända begränsningar i v0.1

- **Otestad på hårdvara.** API:t i esp-zigbee-sdk ändras ibland mellan versioner. Om bygget klagar på ett fältnamn, öppna ett ärende med felmeddelandet.
- **LED-läget sparas inte vid strömavbrott.** LED:arna är släckta efter omstart tills Home Assistant sätter dem igen.
- **Ingen ZHA-quirk ännu.** Knapparna går inte att välja som "enhetsutlösare" i automationsguiden. Använd Sequencers lyssnarläge eller en event-trigger i YAML.

## Exempel: automation utan Sequencer

```yaml
triggers:
  - trigger: event
    event_type: zha_event
    event_data:
      device_ieee: "xx:xx:xx:xx:xx:xx:xx:xx"   # står på enhetssidan
      endpoint_id: 11                          # knapp 1
      command: "on"                            # dubbeltryck
actions:
  - action: light.toggle
    target:
      entity_id: light.scen
```

## Exempel: blinka LED 1 från en automation

```yaml
actions:
  - action: number.set_value
    target:
      entity_id: number.karlandreasa_seq_remote_led_mode   # se ditt entitets-id
    data:
      value: 2   # långsam blink
```

## Versioner

| Version | Ändringar |
|---|---|
| 0.2.0 | Blinkningen sker i kortet. Nytt LED-läge (number) per LED: 0 av, 1 på, 2 långsam, 3 snabb. |
| 0.1.0 | Första versionen: 1–4 knappar (kort, dubbel och långt tryck), 1–8 LED:ar, router, statuslampa och omparning via BUT1. |
