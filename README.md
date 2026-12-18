# Sequencer – power sequencing for Home Assistant

🇬🇧 English · 🇸🇪 [Svenska](README.sv.md)

Adds a **Sequences** tab to the sidebar. Draw up your system there, e.g. mixer → DSP → amplifiers and hearing loop, and divide it into groups, e.g. the main hall, side hall, auditorium, gallery or basement. Then start and stop the groups in the right order: from the panel, from a switch, or directly from a remote control. No automations needed.

## Tabs

| Tab | What you do there |
|---|---|
| **Control** | Start and stop groups and sequences, "Turn everything off", and a live diagram of what is running. |
| **Equipment & rules** | *Diagram:* add equipment with a picture and draw arrows between units. An arrow means **started before** and **turned off after**. *Rules:* the same order as text, plus priority (always first / always last), delays and wait conditions. The rules apply to the whole system. |
| **Groups** | Choose the equipment a group needs. Whatever is required before it is included automatically. This is also where you choose the group's status LED. |
| **Sequences** | Every group gets a sequence automatically. It can be adjusted by hand, and you can also make your own sequences without any groups. See below. |
| **Remotes** | One remote per group or sequence, with as many buttons as you like, each set to *Start*, *Turn off* or *Toggle*. Listen mode finds the button for you. |

## Sequences

- **Automatic:** built from the rules and the group's equipment, and follows along when something changes.
- **Moments** (light/colour, pause, wait until …, DMX scene, service, turn an entity on/off) can be placed anywhere. Moments follow no rules and never give warnings. In an automatic sequence they don't lock it either – it keeps following the rules.
- **Customised** (🟡): when you move, remove or add equipment or change a delay, the sequence becomes customised and no longer updates itself. *Reset to automatic* is always available.
- **The group has changed** (🟠): if the group or the rules change after you customised the sequence, you see what is missing and can choose *Add missing at the suggested position*, *Keep my version* or *Reset*.
- **⚠ A warning** appears **only** when your order breaks a rule, e.g. amplifier before mixer. The sequence still runs in your order.
- **Whatever is already running:** is skipped, including its wait and delay – e.g. the mixer another hall has already started.
- **Shared equipment** is skipped when turning off if another running group or sequence uses it, unless the step is marked *always turn off*.

## Listen – add by button press

Find a wireless plug or a device with a physical button by pressing the button:

- **Equipment & rules → Diagram → Add by button press**: creates new equipment with a name and a guessed picture.
- **In the equipment settings → Listen**: adds the entity to existing equipment.
- **For wait conditions → Watch status**: creates the condition "wait until X = the new state".

## Mobile

The panel adapts to its width. On mobile the tabs move to a bottom bar, editors open full screen, tables become cards and the diagram gets zoom buttons. Connections can also be made in the equipment settings under *Connections*, so you don't have to draw arrows with your finger.

## Shared equipment

If the main hall and the side hall share the same mixer:

- The mixer is started when the first group starts. Anything already running is skipped.
- The mixer is only turned off when **no** other group using it is running.

## Per piece of equipment

- **Turning on and off:** turn the entities on/off, any service with JSON data, or *no action* – the latter suits passive speakers that should only appear in the diagram.
- **Wait after turning on / off** in seconds.
- **Wait until …** one or more entities (optionally an attribute) have a certain value, e.g. `sensor.amp_status = ready`. Choose *all* (X and Y) or *any* (X or Y), a maximum time, and whether the sequence should continue or abort when the time runs out.
- **Check that it started:** after turning on, Sequencer checks that the entities really report *on* – within 10 s by default (180 s for Wake on LAN), adjustable per unit, 0 = off. The sequence carries on meanwhile; the group's result and LED wait until the check is done. If the unit didn't start or is offline, it counts as an error (fast blinking LED).
- **Offline:** units whose entities are unavailable get a red *offline* label in the diagram. When turning off, the off command is always sent, even to offline units.
- **Priority:** *Always first* means the unit starts before everything else in the same run and turns off last. *Always last* is the opposite. Priority only affects the order – it doesn't pull the unit into a group; the arrows and group selection do that.
- **Test:** buttons to turn a unit on or off right away.

## Types of equipment

Each piece of equipment has a *turn-on* and a *turn-off* action:

| Action | Used for |
|---|---|
| **Turn on / Turn off** | Switches, plugs, media players and the like. |
| **Light up / dim** | Brightness, transition (instant, fast, soft, slow or custom) and colour or colour temperature. For light entities. You can choose to wait for the transition to finish before the next step. |
| **Wake on LAN** | Starts a computer by MAC address and optional broadcast address. Add a ping sensor as an entity to show its status and to wait until the computer is up. |
| **Shut down Windows PC (RPC)** | Same protocol as `shutdown /s /m \\pc`. Requires an administrator account, *File and Printer Sharing* allowed in the firewall and, for local accounts, `LocalAccountTokenFilterPolicy=1`. A helper library (impacket) is installed automatically the first time the feature is used. |
| **DMX** | Art-Net or sACN (E1.31) directly to a DMX node on the network. Channels are written as `1=255, 2-4=50%` and you choose a fade time. The turn-off action *turn off the same channels* fades down whatever was turned on. If you already have DMX lights as light entities in HA, you can use *Light up / dim* instead. |
| **Service** | Any HA service with JSON data. |

There are pictures for mixer, amplifier, DSP, speakers, lighting console, spotlight, PAR can, moving head, dimmer rack, DMX node, cross, computer, projector and more.

## Hardware: GPIO LEDs on the Raspberry Pi (SERVAND Sequencer box)

The Sequencer box uses five LEDs on the Pi's GPIO pins. Four are status LEDs for groups, one is the error LED:

| LED | GPIO (BCM) | Physical pin | Used for |
|---|---|---|---|
| Led 1 | 6 | 31 | Status LED for a group |
| Led 2 | 13 | 33 | Status LED for a group |
| Led 3 | 19 | 35 | Status LED for a group |
| Led 4 | 26 | 37 | Status LED for a group |
| Led Fel | 5 | 29 | Error LED (automation *Led fel*: Sequencer faults, wifi mode) |

They are set up in `configuration.yaml`:

```yaml
switch:
  - platform: rpi_gpio
    switches:
      - port: 26
        name: "Led 4"
      - port: 19
        name: "Led 3"
      - port: 13
        name: "Led 2"
      - port: 6
        name: "Led 1"
      - port: 5
        name: "Led Fel"
```

Keep the names *Led 1*–*Led 4*: Sequencer offers GPIO LEDs with exactly those names as status LEDs. *Led Fel* is deliberately not offered – it belongs to the *Led fel* automation (see *Recommended automations*). The wifi button uses the event `power_button` and the helper `input_boolean.wifi_pa`.

## Status LED and status lamp per group

**Status LEDs** are chosen with checkboxes: the Raspberry Pi's GPIO LEDs named *Led 1*, *Led 2* … and the LEDs on Sequencer's Zigbee remote. Another entity can still be chosen under *Other entity (advanced)*.

**Status lamp (optional):** a controllable lamp, e.g. a desk lamp, that is switched on last when the group has started and off last when it has been turned off. If it has colour it shows **orange** while starting/turning off, **green** when on and **red** if something failed (red stays until the group runs again). The three colours can be changed, and after a chosen time green changes to normal white light (0 = keep green).

### Status LED behaviour

Choose one or more light or switch entities, e.g. GPIO LEDs. All of them show the same status:

- **Slow blinking** while the sequence runs.
- **Steady light** as long as the group is on. After a successful turn-off: off directly by default, or a short confirmation of any number of seconds.
- **Shared LED:** if several groups use the same LED, it stays lit as long as any of them is on. Priority: error (fast blinking) first, then a running sequence (slow blinking), then steady light – so an error is never hidden by another group.
- If you change or remove a group's LED, the old LED is switched off and the new one shows the current status straight away. When HA starts, LEDs of running groups are lit and the others switched off.
- **Fast blinking** on errors, until the group runs again.
- **LEDs that blink by themselves:** a number entity (such as the *LED mode* of [seq-remote](firmware/zb-remote/README.md)) gets the mode 0 off, 1 on, 2 slow blink or 3 fast blink. Sequencer sends one message per change and the device blinks on its own – much less Zigbee traffic. For the remote's LEDs Sequencer automatically offers the *LED mode* entity when it exists.
- **Watching while on:** as long as a group is on, its equipment is watched. If something is offline or switched off for more than 10 s, the group shows an error (fast blinking, *Error* in the panel). When it is back on, the error clears and the LED is lit again. Equipment that is last in the chain (nothing in the group starts after it, e.g. an amplifier) is switched on again automatically – once; anything earlier (e.g. a mixer) is not touched, to avoid pops – restart the group instead. The same check runs 20 s after HA has started.

## Remotes

A remote controls one group or sequence and can have any number of buttons. Each button has its own action, so the on and off buttons live in the same window, and several buttons can do the same thing. Click **+ Button to start / turn off / toggle**, then press the button on the remote. **Edit** on a button lets you change it or use the modes below; ✕ removes it. Remotes from older versions are converted automatically.

- **Listen:** press the button within 60 s and choose the right row. Works with ZHA, deCONZ, Hue, Z-Wave, Zigbee2MQTT (action sensors), event entities and buttons.
- **Device:** choose device and button, just like in HA's automation editor.
- **Entity** or **Event:** manual modes for advanced cases.

**Build your own:** [`firmware/zb-remote`](firmware/zb-remote/README.md) is firmware for a DIY Zigbee remote on an ESP32-H2. It has 1–4 buttons (short, double and long press) and up to 8 status LEDs.

## In Home Assistant

- `switch.<group>`: on starts the group, off turns it off. Attributes show status, current step, what it is waiting for and any errors. Created for both groups and own sequences.
- The event `sequencer_event` (`type: started/finished`, `action: start/stop`, `zone_id`, `errors`).

## Installation

**Marketplace (HA 2026.11+):** Settings → Marketplace → *Add from link* → `karlandreasa/ha-sequencer` → install → restart. Then add the *Sequencer* integration under Devices & services.

Sequences from version 1 are converted to equipment and groups automatically.

**Updating:** after an update and an HA restart the panel reloads itself to the new version (once, and not if you have unsaved changes – then a *Reload now* button is shown). If the panel is newer than what HA runs, a reminder to restart HA is shown.

## Safe mode and backups

**Safe mode:** if Sequencer fails to start three times in a row (or HA keeps restarting before Sequencer has run for a minute), the next start is made in *safe mode* – with empty settings, as after a new installation. Your own settings are not deleted: they are kept as a backup, and a red box in the panel explains what happened. If Sequencer works in safe mode, the problem is in the settings; if it doesn't start even then, it is in Sequencer itself (a debug report says which). The box also says if an update for Sequencer is available – it may have fixed the problem. From the box you can **try again with your settings**, **download them**, **download the debug report**, **show it**, or **continue without them** (they stay in the backups). A normal restart of HA or a reload never counts as a failed start.

**Whole of Home Assistant:** under **Settings** you can also start a backup of all of HA (settings, Marketplace integrations incl. Sequencer, and on HA OS apps and their data) with one click – it uses HA's automatic backup settings (location, encryption). The latest and next automatic backup are shown. Restoring is done on HA's own backup page, which the button opens. To restore from a backup file, tap the three dots ⋮ at the top right of that page → *Upload backup*.

**Backups:** under **Settings** → *Backups of the settings*. A copy is saved automatically every time you save a change, before a restore and when safe mode starts (15 kept, compressed). You can also make a copy yourself with a name of your choice – those are kept until you remove them. Each copy can be renamed, restored, downloaded or removed. You can also download the current settings as a file and load settings from a file – handy before larger changes or when moving to another HA.

## Devices (Zigbee and Plejd)

- **Pair a new plug or light:** open the equipment (Equipment & rules) → *What switches it on and off?* → **Pair new plug or light (Zigbee)**. The Zigbee network opens for 3 minutes (or until you press *Stop searching*); put the device in pairing mode. Every device that joins is shown in a green box, *✓ Paired: …*, asking what it is for – e.g. *Yes, connect to Mixer* (name and picture are filled in if missing). Nothing is connected by itself, and the ✕ in the box removes the device from the Zigbee network again (handy if something else happened to join). Devices already in HA are chosen as before, under *Entities controlled* or with *Listen*.
- **Replace device** (e.g. if a plug broke): on the equipment → **Replace device**. You choose whether the old one is removed from the Zigbee network or kept, then pair the new one. Conditions, moments and LEDs that pointed at the old one move to the new one (when it is one switch for one).
- **New remote:** a new remote controls no group until you choose one under *Controls*. Remotes → choose remote → **Pair remote**, then learn the buttons as usual. The same pairing is under **Settings → Devices → Pair new Zigbee device**, where you choose *New equipment* or *New remote*.
- **Removing equipment or a remote** that uses a Zigbee device (that nothing else in Sequencer uses): you choose **Remove both** (the device is removed from the Zigbee network when you save) or **Remove, keep the device** for use elsewhere.
- **Settings → Devices:** the list of paired Zigbee devices (not the Zigbee adapter, e.g. ZBT-2) with where Sequencer uses them. ✎ renames (entity IDs are not changed), ✕ removes the device from the Zigbee network and HA in one step – if equipment uses it, you can replace the device instead. After removal Sequencer reminds you to factory reset the device before pairing it again. With Zigbee2MQTT, pair on its own page.
- **Plejd:** needs the *Plejd BLE* integration (hass-plejd) from HACS and Bluetooth in HA (adapter or Bluetooth proxy). After installing and restarting, connect either right on the equipment (*What switches it on and off?* → *Connect Plejd*) or under **Settings → Devices**: log in with the Plejd app account and choose the site. The lights can then be chosen on the equipment.

**One thing – one job:** an entity can only be controlled from one place – by one piece of equipment, *or* as a status LED, *or* as a status lamp (the same status LED may be shared between groups). If you choose an entity that is already used, Sequencer tells you where, and nothing can be saved while something clashes. If two groups need the same thing, put the same equipment in both groups. For remotes this applies to each individual press: the same press cannot be used twice, but short press, double press and long press on the same button can do different things (e.g. on and off).

All questions in the panel (remove, restore …) appear in a box of their own with real buttons, so they work the same in the mobile app.

## Wifi access point

Under **Settings** → *Wifi access point* you change the network name and password (8–63 characters) of the access point app (e.g. *Hass.io Access Point*). Use only a–z, A–Z, digits and common symbols (no å, ä, ö or emoji): the app writes the values straight into hostapd without checking them, and an invalid name or password makes the access point silently fail to start – Sequencer blocks such values before saving. Turn on and off: short press on the small white button in the hole above the unit (reach it with something pointed, e.g. a paper clip); while the access point is on, the bottom red light blinks two blinks at a time. If it is running it restarts, and connected devices – maybe you – are disconnected and reconnect with the new password. Requires Home Assistant OS.

## Recommended automations

Under **Settings** → *Recommended automations* Sequencer shows whether the three automations belonging to the Sequencer box exist and are up to date – *Wifi on short press*, *Error LED* (Led fel) and *Sequencer watchdog* – with *Open*, *Copy YAML* and *Show*. Sequencer never warns about them.

## Automations that interfere

Sequencer needs no automations. If an automation or script **controls** equipment (or a status LED) that Sequencer controls – turns it on/off or changes it, also via its device or area – a warning appears on the **Control** tab, listing each one and what it controls, with *Open* and *Hide*. Using such automations is at your own risk: they can e.g. switch something off in the middle of a sequence. Automations that only react to or check the equipment, and automations that switch a whole group on/off (the group's switch), are harmless and not shown. Disabled automations are not shown either.

## Heartbeat (watchdog)

`binary_sensor.sequencer_ok` is *on* while Sequencer is loaded and running, and its attribute `last_heartbeat` is updated every 15 s (not stored in history). If the sensor is not *on* (e.g. *unavailable* because the integration failed) or the heartbeat is old, Sequencer has stopped working. Use it in an automation, e.g. reload the integration with `homeassistant.reload_config_entry` (target `binary_sensor.sequencer_ok`) and light a warning LED if that doesn't help.

The attribute `fault_since_ha_start` becomes *true* when something has gone wrong (failed start, unexpected error, or a report from a watchdog) and stays true until **Home Assistant** is restarted – a reload of Sequencer does not clear it. Use it to keep a warning LED lit.

## Debug reports

Under **Settings** (the cog) → *Debug reports* you find reports with the whole setup in readable form (equipment, arrows, groups with their start and stop sequences, LEDs, remotes and buttons), Sequencer's recent events, its warnings/errors, state and the raw configuration (passwords removed). They are created automatically when Sequencer cannot start (once until it starts again) or logs an unexpected error, by the service `sequencer.create_report` (e.g. from a watchdog automation), or by hand. If the same thing happens again, it is counted on the existing report (how many times and when) instead of creating a new one – manual reports are always new. Everything is in one file: the setup, events, Sequencer's log (including debug lines – without filling HA's log), warnings and errors from other integrations that concern your setup (e.g. ZHA about your switches), system info and state. Each report can be shown, copied, downloaded as a .zip (report as text + JSON) or removed; stored reports are compressed. The same content is available via HA's own *Download diagnostics* on the Sequencer integration. The 25 latest are kept.

## Start page and sidebar

During installation you can choose to make Sequencer the start page and hide the other pages at the top of the sidebar (Overview, Map, Energy …). It is applied the first time each user opens Sequencer, and only once – pages you show again yourself stay visible. Settings and Developer tools are never hidden. Under **Settings** (the cog at the top right of the panel) you can apply it again, choose *start page only*, or restore the sidebar as it was. It is a per-user setting that follows the user to all devices. Since the panel requires an administrator, it only affects admin users.

## Language

The panel is shown in Swedish if your HA language is Swedish, otherwise in English. Each user can choose Swedish or English under **Settings** (the cog) – error messages from Home Assistant still follow HA's language. Developers: new texts are written in Swedish in the code with `T("…")` and get an English translation in `tools/i18n/en.json`. Run `python3 tools/i18n/build.py` (and `tools/i18n/check_backend.py`) to inject and check the translations.

## Third party and acknowledgements

- **Art-Net™** Designed by and Copyright Artistic Licence Engineering Ltd. Sequencer sends ArtDmx packets according to the published, royalty-free specification.
- **sACN / ANSI E1.31** is an open standard from ESTA.
- **Windows shutdown** uses the [MS-RSP] protocol, published by Microsoft as an Open Specification, via the **[Impacket](https://github.com/fortra/impacket)** library ("This product includes software developed by SecureAuth Corporation"). Impacket is not included in this repository; Home Assistant installs it from PyPI the first time the feature is used, under Impacket's own license (a modified Apache Software License 1.1).
- The equipment pictures are original, simple SVG drawings.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). You may use, modify and distribute the code, including commercially, as long as the license and NOTICE are included. The license grants no right to use the project's name or trademarks.
