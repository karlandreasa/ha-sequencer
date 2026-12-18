/* Sequencer – sidebar panel for Home Assistant (plain web component, no build step). */

const VERSION = "0.19.13";
const PANEL_PATH = "sequencer";
const SUPPORT = { name: "SERVAND", email: "support@servand.se" };
/** The automations recommended for a SERVAND Sequencer box (wifi button, error LED, watchdog). */
const RECOMMENDED = [
  { key: "wifi", title: "Wifi vid snabbtryck", text: "Ett kort tryck på strömknappen startar eller stänger av wifi-accesspunkten.", yaml: "alias: Starta wifi vid snabbtryck\ndescription: \"\"\ntriggers:\n  - trigger: event\n    event_type: power_button\n    event_data:\n      state: short_press\nconditions: []\nactions:\n  - if:\n      - condition: state\n        entity_id: input_boolean.wifi_pa\n        state: \"off\"\n    then:\n      - action: hassio.addon_start\n        data:\n          addon: 4f175a34_hassio-access-point\n      - action: input_boolean.turn_on\n        target:\n          entity_id: input_boolean.wifi_pa\n    else:\n      - action: hassio.addon_stop\n        data:\n          addon: 4f175a34_hassio-access-point\n      - action: input_boolean.turn_off\n        target:\n          entity_id: input_boolean.wifi_pa\nmode: single\n" },
  { key: "led_fel", title: "Led fel", text: "Led Fel lyser vid fel i Sequencer (tills HA startas om) och blinkar i wifi-läge.", yaml: "alias: Led fel\ndescription: \"Sequencer-fel = konstant p\u00e5 tills HA startas om, wifi = blinkm\u00f6nster, annars sl\u00e4ckt\"\ntriggers:\n  - trigger: state\n    entity_id: input_boolean.wifi_pa\n  - trigger: homeassistant\n    event: start\n  - trigger: template\n    value_template: >-\n      {% set e = 'binary_sensor.sequencer_ok' %}\n      {% set st = states[e] %}\n      {% set hb = state_attr(e, 'last_heartbeat') %}\n      {% set since = (now() - st.last_changed).total_seconds() if st else 0 %}\n      {% set age = (now() - as_datetime(hb)).total_seconds() if hb else 0 %}\n      {{ (states(e) != 'on' and since > 180) or (states(e) == 'on' and age > 180)\n         or state_attr(e, 'fault_since_ha_start') == true }}\nactions:\n  - if:\n      - condition: template\n        value_template: >-\n          {% set e = 'binary_sensor.sequencer_ok' %}\n          {% set st = states[e] %}\n          {% set hb = state_attr(e, 'last_heartbeat') %}\n          {% set since = (now() - st.last_changed).total_seconds() if st else 0 %}\n          {% set age = (now() - as_datetime(hb)).total_seconds() if hb else 0 %}\n          {{ (states(e) != 'on' and since > 180) or (states(e) == 'on' and age > 180)\n             or state_attr(e, 'fault_since_ha_start') == true }}\n    then:\n      - action: switch.turn_on\n        target:\n          entity_id: switch.led_fel\n      - stop: \"Sequencer-fel \u2013 lyser tills HA startas om\"\n  - if:\n      - condition: state\n        entity_id: input_boolean.wifi_pa\n        state: \"on\"\n    then:\n      - repeat:\n          while:\n            - condition: state\n              entity_id: input_boolean.wifi_pa\n              state: \"on\"\n          sequence:\n            - action: switch.turn_on\n              target:\n                entity_id: switch.led_fel\n            - delay: \"00:00:01\"\n            - action: switch.turn_off\n              target:\n                entity_id: switch.led_fel\n            - delay: \"00:00:01\"\n  - action: switch.turn_off\n    target:\n      entity_id: switch.led_fel\nmode: restart\n" },
  { key: "watchdog", title: "Sequencer vakthund", text: "Laddar om Sequencer om den slutat fungera och skapar en felrapport.", yaml: "alias: Sequencer vakthund\ndescription: \"Laddar om Sequencer tills den fungerar, skapar sedan en felrapport\"\ntriggers:\n  - trigger: template\n    value_template: >-\n      {% set e = 'binary_sensor.sequencer_ok' %}\n      {% set st = states[e] %}\n      {% set hb = state_attr(e, 'last_heartbeat') %}\n      {% set since = (now() - st.last_changed).total_seconds() if st else 0 %}\n      {% set age = (now() - as_datetime(hb)).total_seconds() if hb else 0 %}\n      {{ (states(e) != 'on' and since > 60) or (states(e) == 'on' and age > 60) }}\nactions:\n  - repeat:\n      sequence:\n        - action: homeassistant.reload_config_entry\n          target:\n            entity_id: binary_sensor.sequencer_ok\n          continue_on_error: true\n        - delay: \"00:02:00\"\n      until:\n        - condition: state\n          entity_id: binary_sensor.sequencer_ok\n          state: \"on\"\n  - action: sequencer.create_report\n    data:\n      reason: \"Vakthunden: Sequencer slutade fungera och laddades om\"\nmode: single\n" },
];
/** Icons offered in the group icon chooser: [mdi name, search words]. */
const GROUP_ICONS = [
  ["mdi:speaker-multiple", "ljud högtalare speakers sound audio"], ["mdi:speaker", "högtalare speaker"], ["mdi:speaker-wireless", "trådlös högtalare wireless"],
  ["mdi:amplifier", "förstärkare slutsteg amplifier"], ["mdi:tune-vertical", "mixer ljudbord mixing"], ["mdi:knob", "ratt volym knob volume"],
  ["mdi:microphone", "mikrofon microphone"], ["mdi:microphone-variant", "mikrofon sång vocal"], ["mdi:music", "musik music"], ["mdi:music-note", "musik not music note"],
  ["mdi:piano", "piano orgel organ keyboard"], ["mdi:guitar-electric", "gitarr band guitar"], ["mdi:playlist-play", "sekvens spellista playlist sequence"], ["mdi:play-circle", "start play"],
  ["mdi:church", "kyrka church"], ["mdi:cross", "kors cross"], ["mdi:candle", "ljus candle"], ["mdi:book-cross", "bibel bible"],
  ["mdi:sofa", "vardagsrum soffa living room"], ["mdi:television", "tv television"], ["mdi:theater", "teater bio scen theater cinema stage"], ["mdi:projector", "projektor projector"],
  ["mdi:presentation", "presentation konferens conference"], ["mdi:video", "video kamera camera"], ["mdi:broadcast", "sändning stream broadcast"], ["mdi:record-rec", "inspelning recording"],
  ["mdi:lightbulb", "ljus lampa light lamp"], ["mdi:lightbulb-group", "belysning lighting"], ["mdi:spotlight-beam", "strålkastare spotlight"], ["mdi:ceiling-light", "taklampa ceiling"],
  ["mdi:stove", "kök kitchen"], ["mdi:silverware-fork-knife", "matsal restaurang dining"], ["mdi:coffee", "kafé fika café coffee"], ["mdi:bed", "sovrum bedroom"],
  ["mdi:desk", "kontor skrivbord office desk"], ["mdi:school", "skola klassrum school classroom"], ["mdi:account-group", "möte grupp meeting group"], ["mdi:party-popper", "fest party"],
  ["mdi:home", "hem home house"], ["mdi:home-group", "byggnad building"], ["mdi:office-building", "kontor office"], ["mdi:door", "entré dörr entrance door"],
  ["mdi:stairs", "trappa stairs"], ["mdi:garage", "garage"], ["mdi:tree", "trädgård ute garden outdoor"], ["mdi:pool", "pool"],
  ["mdi:power", "ström power"], ["mdi:power-plug", "uttag plug"], ["mdi:server", "server rack"], ["mdi:monitor", "dator computer"],
];
const ALL = "__all__";
const OFF = ["off", "unavailable", "unknown", "standby"];
const NODE_W = 150;
const NODE_H = 104;
const GRID = 20;
const ZONE_COLORS = ["#2196f3", "#e91e63", "#4caf50", "#ff9800", "#9c27b0", "#00bcd4", "#795548", "#607d8b"];

const IMG = (body) =>
  `<svg viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const IMAGES = {
  mixer: ["Mixer", IMG(`<rect x="3" y="10" width="58" height="30" rx="3"/><path d="M13 16v18M24 16v18M35 16v18M46 16v18"/><rect x="10" y="26" width="6" height="4" rx="1" fill="currentColor"/><rect x="21" y="19" width="6" height="4" rx="1" fill="currentColor"/><rect x="32" y="29" width="6" height="4" rx="1" fill="currentColor"/><rect x="43" y="22" width="6" height="4" rx="1" fill="currentColor"/><circle cx="55" cy="18" r="2.5"/><circle cx="55" cy="28" r="2.5"/>`)],
  amp: ["Slutsteg", IMG(`<rect x="3" y="12" width="58" height="24" rx="2"/><circle cx="14" cy="24" r="5"/><path d="M14 24l2.5-3"/><circle cx="28" cy="24" r="5"/><path d="M28 24l2.5-3"/><path d="M40 18v12M44 18v12M48 18v12"/><circle cx="56" cy="24" r="1.8" fill="currentColor"/><path d="M7 36v4M57 36v4"/>`)],
  dsp: ["DSP / processor", IMG(`<rect x="3" y="14" width="58" height="20" rx="2"/><rect x="8" y="19" width="20" height="10" rx="1"/><path d="M11 26l3-4 3 3 3-5 3 4"/><circle cx="36" cy="24" r="2"/><circle cx="43" cy="24" r="2"/><circle cx="50" cy="24" r="2"/><circle cx="56.5" cy="24" r="1.5" fill="currentColor"/>`)],
  receiver: ["Receiver", IMG(`<rect x="3" y="12" width="58" height="26" rx="2"/><rect x="8" y="17" width="26" height="7" rx="1"/><circle cx="49" cy="25" r="7"/><circle cx="49" cy="25" r="2"/><path d="M8 31h4M15 31h4M22 31h4M29 31h4"/>`)],
  speaker: ["Högtalare", IMG(`<rect x="18" y="2" width="28" height="44" rx="3"/><circle cx="32" cy="12" r="4"/><circle cx="32" cy="31" r="9"/><circle cx="32" cy="31" r="3"/>`)],
  sub: ["Subwoofer", IMG(`<rect x="8" y="6" width="48" height="38" rx="3"/><circle cx="32" cy="25" r="14"/><circle cx="32" cy="25" r="5"/>`)],
  ceiling: ["Takhögtalare", IMG(`<circle cx="32" cy="24" r="19"/><circle cx="32" cy="24" r="12"/><path d="M26 24h12M32 18v12"/>`)],
  power: ["Strömfördelare", IMG(`<rect x="3" y="14" width="58" height="20" rx="2"/><circle cx="14" cy="24" r="5"/><circle cx="28" cy="24" r="5"/><path d="M12.5 24h.01M15.5 24h.01M26.5 24h.01M29.5 24h.01"/><path d="M50 19v5"/><path d="M46.5 21.5a5 5 0 1 0 7 0"/>`)],
  streamer: ["Streamer / spelare", IMG(`<rect x="6" y="14" width="52" height="22" rx="4"/><path d="M24 19v12l10-6z"/><path d="M42 21a6 6 0 0 1 0 8M46 18a10 10 0 0 1 0 14"/>`)],
  mic: ["Mikrofon", IMG(`<rect x="25" y="3" width="14" height="24" rx="7"/><path d="M19 21a13 13 0 0 0 26 0M32 34v9M24 44h16"/>`)],
  tv: ["TV / skärm", IMG(`<rect x="6" y="5" width="52" height="30" rx="2"/><path d="M24 43h16M32 35v8"/>`)],
  projector: ["Projektor", IMG(`<rect x="6" y="16" width="52" height="20" rx="4"/><circle cx="20" cy="26" r="6"/><circle cx="20" cy="26" r="2"/><path d="M34 22h16M34 27h16M34 32h10M12 36v4M52 36v4"/>`)],
  network: ["Nätverk", IMG(`<rect x="3" y="16" width="58" height="16" rx="2"/><path d="M8 21h5v6H8zM16 21h5v6h-5zM24 21h5v6h-5zM32 21h5v6h-5zM40 21h5v6h-5z"/><circle cx="54" cy="24" r="1.8" fill="currentColor"/>`)],
  light: ["Ljus", IMG(`<path d="M24 6h16l6 18H18z"/><path d="M32 24v12M24 42h16"/>`)],
  console: ["Ljusbord", IMG(`<rect x="18" y="4" width="28" height="14" rx="1.5"/><path d="M24 14l4-5 4 3 4-4 4 6"/><path d="M3 42l7-18h44l7 18z"/><path d="M15 38v-9M22 38v-9M29 38v-9M36 38v-9M43 38v-9M50 38v-9"/><path d="M13 33h4M20 31h4M27 35h4M34 32h4M41 30h4M48 34h4"/>`)],
  spot: ["Strålkastare", IMG(`<rect x="10" y="13" width="26" height="18" rx="3"/><path d="M36 11l12-5v32l-12-5z"/><path d="M23 31v7M15 42h16"/><path d="M53 14l6-3M54 22h7M53 30l6 3"/>`)],
  par: ["PAR-lampa", IMG(`<path d="M10 14h22l8 10-8 10H10z"/><ellipse cx="42" cy="24" rx="4" ry="12"/><path d="M18 34v6M12 42h14M10 14V8h22v6"/>`)],
  movinghead: ["Moving head", IMG(`<rect x="16" y="38" width="32" height="7" rx="2"/><path d="M20 38V20a4 4 0 0 1 4-4M44 38V20a4 4 0 0 0-4-4"/><circle cx="32" cy="21" r="10"/><circle cx="32" cy="21" r="4"/>`)],
  dimmer: ["Dimmerrack", IMG(`<rect x="3" y="12" width="58" height="24" rx="2"/><circle cx="13" cy="24" r="4.5"/><circle cx="26" cy="24" r="4.5"/><circle cx="39" cy="24" r="4.5"/><path d="M13 24l2.5-3M26 24l2.5-3M39 24l2.5-3"/><path d="M50 18v12M55 18v12"/>`)],
  dmxnode: ["DMX-nod", IMG(`<rect x="6" y="12" width="52" height="24" rx="3"/><circle cx="22" cy="24" r="7"/><circle cx="42" cy="24" r="7"/><path d="M19.5 22h.01M24.5 22h.01M22 27h.01M39.5 22h.01M44.5 22h.01M42 27h.01"/><path d="M12 8l6 4M52 8l-6 4"/>`)],
  cross: ["Kors", IMG(`<path d="M28 3h8v11h11v8H36v23h-8V22H17v-8h11z"/>`)],
  pc: ["Dator", IMG(`<rect x="4" y="7" width="36" height="25" rx="2"/><path d="M15 41h14M22 32v9"/><rect x="46" y="7" width="14" height="35" rx="2"/><path d="M50 13h6M50 18h6"/><circle cx="53" cy="35" r="2"/>`)],
  generic: ["Övrigt", IMG(`<rect x="10" y="10" width="44" height="28" rx="4"/><path d="M32 16v8"/><path d="M26 19.5a8 8 0 1 0 12 0"/>`)],
};

const ICON_PRESS = `<ha-icon class="bi" icon="mdi:gesture-tap-button"></ha-icon>`;
const ICON_WATCH = `<ha-icon class="bi" icon="mdi:eye-outline"></ha-icon>`;
const RANK_LABEL = { first: "Alltid först", normal: "Normal", last: "Alltid sist" };
const ZONE_ACTION_LABEL = { start: "Starta", stop: "Stäng av", toggle: "Växla på/av" };

/* ---------------------------------------------------------------- i18n
 * Swedish is the source language. T(swedishText, ...args) returns the English
 * text from EN when the user's HA language is not Swedish. {0}, {1} … are filled
 * from args. EN is injected from tools/i18n/en.json by tools/i18n/build.py. */
let LANG = "en";
const EN = /*EN_DICT*/{
 " (varje ändring)": " (every change)",
 " · sekvens anpassad": " · sequence customised",
 " – gruppen eller reglerna har ändrats efter att du ändrade sekvensen": " – the group or the rules have changed after you edited the sequence",
 " – gruppen har ändrats sedan dess": " – the group has changed since then",
 "\"A startas före B\" betyder också att A stängs av <i>efter</i> B. Reglerna är samma sak som pilarna i flödesschemat.": "\"A starts before B\" also means A turns off <i>after</i> B. The rules are the same as the arrows in the diagram.",
 "\"Alltid först\" passar t.ex. en mixer eller strömfördelare: den startas före allt annat och stängs av sist. \"Alltid sist\" passar slutsteg.": "\"Always first\" suits e.g. a mixer or power distributor: it starts before everything else and turns off last. \"Always last\" suits amplifiers.",
 "(+{0} till)": "(+{0} more)",
 "+ Knapp för {0}": "+ Button to {0}",
 "+ Koppla en knapp": "+ Link a button",
 "+ Lägg till manuellt (avancerat)": "+ Add manually (advanced)",
 "+ Lägg till moment…": "+ Add moment…",
 "+ Lägg till utrustning": "+ Add equipment",
 "+ Lägg till utrustning…": "+ Add equipment…",
 "+ Lägg till…": "+ Add…",
 "+ Ny egen sekvens": "+ New own sequence",
 "+ Ny fjärrkontroll": "+ New remote",
 "+ Ny grupp": "+ New group",
 "+ Villkor": "+ Condition",
 "1 knapp": "1 button",
 "1 sida är dold i sidomenyn.": "1 page is hidden in the sidebar.",
 "1. Kontot ska vara administratör på datorn.": "1. The account must be an administrator on the PC.",
 "2. Tillåt <i>Fil- och skrivardelning</i> i Windows-brandväggen (port 445).": "2. Allow <i>File and Printer Sharing</i> in Windows Firewall (port 445).",
 "3. För ett <b>lokalt</b> konto (inte domän/Microsoft-konto): kör som admin": "3. For a <b>local</b> account (not domain/Microsoft account): run as admin",
 "30 s": "30 s",
 "<b>1. Utrustning</b> – lägg till din utrustning (mixer, DSP, slutsteg, hörslinga …) och dra pilar mellan dem. En pil betyder att något <i>startas före</i> nästa sak och <i>stängs av efter</i>. Har du ett nytt Zigbee-uttag eller en ny lampa? Öppna utrustningen och tryck <i>Para nytt uttag eller ny lampa</i> – den kopplas till utrustningen direkt.": "<b>1. Equipment</b> – add your equipment (mixer, DSP, amplifiers, hearing loop …) and draw arrows between them. An arrow means something is <i>started before</i> the next thing and <i>turned off after</i> it. Got a new Zigbee plug or light? Open the equipment and press <i>Pair new plug or light</i> – it is connected to the equipment right away.",
 "<b>2. Regler</b> (under Utrustning) – finjustera ordning, prioritet (\"alltid först\"), fördröjningar och villkor som \"vänta tills slutsteget rapporterar på\".": "<b>2. Rules</b> (under Equipment) – fine-tune order, priority (\"always first\"), delays and conditions such as \"wait until the amplifier reports on\".",
 "<b>3. Grupper</b> – skapa t.ex. en grupp per lokal – stora salen, sidosalen, aulan, läktaren, barnrummet, källarvåningen … – och välj vilken utrustning den behöver. Delad utrustning (t.ex. en gemensam mixer) startas när första gruppen startar och stängs av först när sista gruppen stängs av.": "<b>3. Groups</b> – e.g. one group per space – main hall, side hall, auditorium, gallery, children's room, basement … – and choose the equipment it needs. Shared equipment (e.g. a common mixer) starts with the first group and is only turned off when the last group turns off.",
 "<b>4. Sekvenser</b> – varje grupp får en sekvens automatiskt. Justera den för hand om du vill, eller gör egna sekvenser utan grupper.": "<b>4. Sequences</b> – every group gets a sequence automatically. Adjust it by hand if you like, or create your own sequences without groups.",
 "<b>5. Fjärrkontroller</b> – koppla knappar direkt till grupper och sekvenser, utan automationer.": "<b>5. Remotes</b> – link buttons directly to groups and sequences, no automations needed.",
 "<b>5. Fjärrkontroller</b> – koppla knappar direkt till grupper och sekvenser, utan automationer. En fjärrkontroll kan ha flera knappar, t.ex. en för på och en för av.": "<b>5. Remotes</b> – link buttons directly to groups and sequences, without automations. A remote can have several buttons, e.g. one for on and one for off.",
 "<b>5. Fjärrkontroller</b> – koppla knappar direkt till grupper och sekvenser. En fjärrkontroll kan ha flera knappar, t.ex. en för på och en för av.": "<b>5. Remotes</b> – link buttons directly to groups and sequences. A remote can have several buttons, e.g. one for on and one for off.",
 "<b>Anpassad för hand.</b> Uppdateras inte längre automatiskt.": "<b>Customised by hand.</b> No longer updated automatically.",
 "<b>Automatisk.</b> Byggs av reglerna och gruppens utrustning och uppdateras av sig själv. Ändrar du något nedan blir den anpassad.": "<b>Automatic.</b> Built from the rules and the group's equipment and updates itself. If you change anything below it becomes customised.",
 "<b>Automatisk</b> – byggs av reglerna": "<b>Automatic</b> – built from the rules",
 "<b>Det finns en uppdatering av Sequencer</b> ({0}). Den kan ha löst problemet – uppdatera och välj sedan <i>Försök igen med mina inställningar</i>.": "<b>There is an update for Sequencer</b> ({0}). It may have fixed the problem – update and then choose <i>Try again with my settings</i>.",
 "<b>Gruppen eller reglerna har ändrats</b> sedan du anpassade sekvensen.": "<b>The group or the rules have changed</b> since you customised the sequence.",
 "<b>Har du säkerhetskopian som fil?</b> Öppna sidan och tryck på de tre prickarna <b>⋮</b> uppe till höger → <i>Ladda upp säkerhetskopia</i>.": "<b>Have the backup as a file?</b> Open the page and tap the three dots <b>⋮</b> at the top right → <i>Upload backup</i>.",
 "<b>Slå på och av:</b> ett kort tryck på den lilla vita knappen i hålet ovanför enheten – den nås med något vasst, t.ex. ett gem. När accesspunkten är på blinkar den nedersta röda lampan – två blink i taget.": "<b>Turn on and off:</b> a short press on the small white button in the hole above the unit – reach it with something pointed, e.g. a paper clip. While the access point is on, the bottom red light blinks – two blinks at a time.",
 "<b>Vad betyder det?</b> Fungerar Sequencer nu, är det troligen något i dina inställningar som orsakar felet. Hade Sequencer inte kunnat starta ens nu, hade felet legat i själva Sequencer.": "<b>What does this mean?</b> If Sequencer works now, something in your settings is probably causing the problem. Had Sequencer not been able to start even now, the fault would be in Sequencer itself.",
 "<b>Vad betyder det?</b> Sequencer fungerar utan dina inställningar. Troligen har något i dem avslöjat en brist i programmet – eller så har inställningarna blivit skadade. Hade Sequencer inte startat ens nu, hade felet legat i själva programmet.": "<b>What does this mean?</b> Sequencer works without your settings. Most likely something in them has revealed a flaw in the program – or the settings have been damaged. Had Sequencer not started even now, the fault would have been in the program itself.",
 "<b>stängs alltid av</b>": "<b>always turned off</b>",
 "<b>{0}</b> startas före <b>{1}</b> och stängs av efter": "<b>{0}</b> starts before <b>{1}</b> and turns off after",
 "<b>{0}</b> är borttagen. Ska den paras igen, här eller i ett annat system? <b>Nollställ den först</b> (fabriksåterställning) – annars tror den att den fortfarande hör till det gamla nätet och vill inte ansluta. Hur det görs står i dess manual, ofta: håll inne knappen 5–10 sekunder tills den blinkar, eller slå av och på strömmen 5–6 gånger.": "<b>{0}</b> has been removed. Pairing it again, here or in another system? <b>Reset it first</b> (factory reset) – otherwise it thinks it still belongs to the old network and won't join. Its manual says how, often: hold the button 5–10 seconds until it blinks, or switch the power off and on 5–6 times.",
 "= värde": "= value",
 "Accesspunkten startas om med de nya uppgifterna. Den som är ansluten via den (kanske du själv) kopplas bort och får ansluta igen med det nya lösenordet. Fortsätta?": "The access point restarts with the new details. Anyone connected through it (maybe you) is disconnected and has to reconnect with the new password. Continue?",
 "Aktiv": "Enabled",
 "Alla": "All",
 "Alla (X och Y)": "All (X and Y)",
 "Alla Zigbee-enheter…": "All Zigbee devices…",
 "Alla grupper": "All groups",
 "Alla ikoner finns på pictogrammers.com/library/mdi.": "All icons are listed at pictogrammers.com/library/mdi.",
 "Alltid först": "Always first",
 "Alltid först – startas först, stängs av sist": "Always first – starts first, turns off last",
 "Alltid sist": "Always last",
 "Alltid sist – startas sist, stängs av först": "Always last – starts last, turns off first",
 "Andra integrationer – varningar och fel som rör uppsättningen": "Other integrations – warnings and errors concerning the setup",
 "Andra valda": "Other chosen",
 "Anläggning": "Site",
 "Anläggningen just nu": "System right now",
 "Annan entitet (avancerat)": "Other entity (advanced)",
 "Annan ikon (mdi-namn)": "Other icon (mdi name)",
 "Annat, t.ex. wifi-uttag eller nätverksprylar:": "Something else, e.g. wifi plugs or network gear:",
 "Anpassa": "Fit",
 "Anpassad för hand": "Customised by hand",
 "Anropa tjänst…": "Call service…",
 "Anslut Plejd": "Connect Plejd",
 "Ansluten – läser in enheten…": "Connected – reading the device…",
 "Ansluten: {0}": "Connected: {0}",
 "Ansluter till Home Assistant igen…": "Reconnecting to Home Assistant…",
 "Ansluter…": "Connecting…",
 "Anslutningen bröts – troligen för att accesspunkten startades om. Anslut igen med det nya lösenordet.": "The connection was lost – probably because the access point restarted. Reconnect with the new password.",
 "Använd": "Use",
 "Använd i Sequencer": "Use in Sequencer",
 "Använd som fjärrkontroll": "Use as remote",
 "Användare": "User",
 "Använder du Zigbee2MQTT parar du enheter på dess egen sida.": "If you use Zigbee2MQTT, pair devices on its own page.",
 "Används av": "Used by",
 "Används av {0}": "Used by {0}",
 "Art-Net": "Art-Net",
 "Attribut": "Attribute",
 "Automationer styr utrustning som Sequencer också styr": "Automations control equipment that Sequencer also controls",
 "Automatiska säkerhetskopior är inte inställda i Home Assistant, så kopian sparas bara lokalt – går enheten sönder försvinner den också. Ställ in dem en gång (plats och kryptering), så sparas kopiorna även på t.ex. en NAS eller i molnet.": "Automatic backups are not set up in Home Assistant, so the backup is only stored locally – if the device breaks, it is lost too. Set them up once (location and encryption), and backups are also stored on e.g. a NAS or in the cloud.",
 "Av": "Off",
 "Avancerat": "Advanced",
 "Avbryt": "Cancel",
 "Avbryt sekvensen": "Abort the sequence",
 "Avstängning": "Turning off",
 "Avstängning (allt):": "Turn-off order (everything):",
 "Bara startsida": "Start page only",
 "Behåll": "Keep",
 "Behåll den gamla": "Keep the old one",
 "Behåll min version": "Keep my version",
 "Behåll, använd inte i Sequencer": "Keep, don't use in Sequencer",
 "Behålls i Home Assistant – används inte av Sequencer.": "Kept in Home Assistant – not used by Sequencer.",
 "Behöver du hjälp? Kontakta {0} på {1} och bifoga felrapporten och inställningsfilen (ladda ned dem med knapparna ovan).": "Need help? Contact {0} at {1} and attach the debug report and the settings file (download them with the buttons above).",
 "Bekräftelse (s)": "Confirmation (s)",
 "Bevaka status": "Watch status",
 "Bild": "Image",
 "Blinkar långsamt medan sekvensen körs och lyser fast så länge gruppen är igång. Efter lyckad avstängning enligt valet ovan. Blinkar snabbt vid fel tills gruppen körs igen. Delar flera grupper på samma LED lyser den så länge någon av dem är igång, och fel visas alltid först.": "Blinks slowly while the sequence runs and stays lit as long as the group is on. After a successful turn-off as chosen above. Blinks fast on errors until the group runs again. If several groups share an LED, it stays lit as long as any of them is on, and errors are always shown first.",
 "Blinkar långsamt medan sekvensen körs och lyser fast så länge gruppen är igång. Efter lyckad avstängning enligt valet ovan. Blinkar snabbt vid fel tills gruppen körs igen. Delar flera grupper på samma LED lyser den så länge någon av dem är igång.": "Blinks slowly while the sequence runs and stays lit as long as the group is on. After a successful turn-off as chosen above. Blinks fast on errors until the group runs again. If several groups share an LED, it stays lit as long as any of them is on.",
 "Blinkar långsamt medan sekvensen körs. Efter lyckad start lyser den fast i angiven tid (0 = tills nästa gång), efter lyckad avstängning enligt valet nedan. Blinkar snabbt vid fel tills gruppen körs igen.": "Blinks slowly while the sequence runs. After a successful start it stays lit for the given time (0 = until next time), after a successful turn-off as chosen below. Blinks fast on errors until the group runs again.",
 "Broadcast-adress (valfritt)": "Broadcast address (optional)",
 "Byt enhet": "Replace device",
 "Byt enhet på {0}…": "Replace device on {0}…",
 "Byt knapp eller avancerade inställningar": "Change button or advanced settings",
 "Byt knapp – lyssna igen": "Change button – listen again",
 "Byt namn": "Rename",
 "Byt {0} på {1}? Den nya enheten ersätter den gamla när den har parats.": "Replace {0} on {1}? The new device replaces the old one once it has been paired.",
 "Börja lyssna": "Start listening",
 "DMX (Art-Net / sACN)": "DMX (Art-Net / sACN)",
 "DMX – egna värden": "DMX – own values",
 "DMX – släck samma kanaler": "DMX – turn off the same channels",
 "DMX-nod": "DMX node",
 "DMX-scen": "DMX scene",
 "DSP / processor": "DSP / processor",
 "Data (JSON)": "Data (JSON)",
 "Dator": "Computer",
 "Dator (IP eller namn)": "Computer (IP or name)",
 "De här automationerna och skripten slår på, stänger av eller ändrar utrustning som Sequencer styr. Det kan störa sekvenserna – t.ex. att något stängs av mitt i, eller att bevakningen visar fel och slår på det igen. <b>Användning av sådana automationer sker på egen risk.</b>": "These automations and scripts turn on, turn off or change equipment that Sequencer controls. This can interfere with the sequences – e.g. something being turned off midway, or the monitoring showing an error and switching it on again. <b>Using such automations is at your own risk.</b>",
 "De här tre automationerna hör till Sequencer-lådan: wifi-knappen, fel-LED:en och vakthunden. Sequencer varnar aldrig för dem. Saknas eller är någon gammal: kopiera YAML, skapa en ny automation i HA, välj ⋮ → Redigera i YAML och klistra in.": "These three automations belong to the Sequencer box: the wifi button, the error LED and the watchdog. Sequencer never warns about them. If one is missing or old: copy the YAML, create a new automation in HA, choose ⋮ → Edit in YAML and paste.",
 "Delas med {0}": "Shared with {0}",
 "Den använder Zigbee-enheten <b>{0}</b>. Ska den tas bort från Zigbee-nätet också, eller behållas så att du kan använda den till något annat?": "It uses the Zigbee device <b>{0}</b>. Should it be removed from the Zigbee network too, or kept so you can use it for something else?",
 "Den automatiska ordningen har ändrats.": "The automatic order has changed.",
 "Den gamla används även på annat håll i Sequencer och behålls därför.": "The old one is also used elsewhere in Sequencer and is therefore kept.",
 "Den har inget som Sequencer kan slå på och av.": "It has nothing Sequencer can switch on and off.",
 "Den nya enheten är kopplad till {0}. Spara för att använda den.": "The new device is connected to {0}. Save to use it.",
 "Den regeln finns redan.": "That rule already exists.",
 "Det finns inga grupper än – fjärrkontrollen styr alla grupper tills du väljer en här.": "There are no groups yet – the remote controls all groups until you choose one here.",
 "Det går inte – då skulle reglerna motsäga varandra (en loop).": "Not possible – the rules would then contradict each other (a loop).",
 "Det här ser ut att vara en fjärrkontroll, inte ett uttag eller en lampa.": "This looks like a remote, not a plug or a light.",
 "Det här ser ut att vara ett uttag eller en lampa, inte en fjärrkontroll.": "This looks like a plug or a light, not a remote.",
 "Det skulle skapa en loop – något kan inte startas före sig självt.": "That would create a loop – something cannot start before itself.",
 "Det skulle skapa en loop.": "That would create a loop.",
 "Det slutar fungera där om du tar bort enheten.": "It stops working there if you remove the device.",
 "Det som redan är igång (t.ex. från en annan sal) hoppas över, och sekvensen fortsätter direkt. Tomt väntefält = utrustningens standard.": "Anything already running (e.g. from another hall) is skipped, and the sequence continues at once. Empty wait field = the equipment's default.",
 "Det som redan är igång hoppas över vid start. Switch i HA: {0} (ungefär) när gruppen sparats.": "Anything already running is skipped at start. Switch in HA: {0} (roughly) once the group is saved.",
 "Det trycket används redan på {0}. Ett tryck kan bara göra en sak – använd t.ex. dubbeltryck eller långt tryck till något annat.": "That press is already used on {0}. One press can only do one thing – use e.g. double press or long press for something else.",
 "Dimmerrack": "Dimmer rack",
 "Direkt": "Instant",
 "Domän (valfritt)": "Domain (optional)",
 "Dra en enhet för att flytta den. Dra från den högra punkten till en annan enhet för att koppla ihop dem. Pilen betyder <b>startas före</b> och <b>stängs av efter</b>. Klicka på en pil för att markera den.": "Drag a unit to move it. Drag from the right-hand dot to another unit to connect them. The arrow means <b>started before</b> and <b>turned off after</b>. Click an arrow to select it.",
 "Dra i en enhet för att flytta den. Tryck på den för att ändra inställningar och kopplingar.": "Drag a unit to move it. Tap it to change settings and connections.",
 "Dra till en annan enhet för att koppla": "Drag to another unit to connect",
 "Du har osparade ändringar": "You have unsaved changes",
 "Du har osparade ändringar som försvinner. Fortsätta?": "You have unsaved changes that will be lost. Continue?",
 "Dölj": "Hide",
 "E-post (samma som i Plejd-appen)": "Email (same as in the Plejd app)",
 "Efter lyckad avstängning": "After a successful turn-off",
 "Efter tiden byter lampan till vanligt vitt ljus (0 = behåll färgen). Rött ligger kvar tills gruppen körs igen.": "After that time the lamp changes to normal white light (0 = keep the colour). Red stays until the group runs again.",
 "Efter {0}": "After {0}",
 "Egen sekvens": "Own sequence",
 "Egna": "Own",
 "En fjärrkontroll styr en grupp eller sekvens och kan ha flera knappar – t.ex. en knapp som startar och en som stänger av. Lägg till knappar genom att trycka på dem.": "A remote controls a group or sequence and can have several buttons – e.g. one button that starts and one that turns off. Add buttons by pressing them.",
 "En grupp kör bara den del av ordningen som den behöver. Se fliken Sekvenser.": "A group only runs the part of the order it needs. See the Sequences tab.",
 "En grupp saknar namn.": "A group has no name.",
 "En grupp är t.ex. en sal, aulan eller läktaren. Välj vilken utrustning den behöver. Det som krävs före (enligt flödesschemat) tas med automatiskt, och utrustning som delas med en annan grupp som är igång stängs inte av.": "A group is e.g. a hall, the auditorium or the gallery. Choose the equipment it needs. Whatever is required before it (according to the diagram) is included automatically, and equipment shared with another group that is running is not turned off.",
 "En kopia sparas automatiskt varje gång du sparar en ändring, innan en återställning och när Sequencer går i säkert läge – de 15 senaste behålls. Kopior du gör själv sparas tills du tar bort dem.": "A copy is saved automatically every time you save a change, before a restore and when Sequencer goes into safe mode – the 15 latest are kept. Copies you make yourself are kept until you remove them.",
 "En kopia sparas automatiskt varje gång du sparar en ändring, innan en återställning och när Sequencer går i säkert läge. De 15 senaste behålls.": "A copy is saved automatically every time you save a change, before a restore and when Sequencer goes into safe mode. The 15 latest are kept.",
 "En lokal säkerhetskopia skapas. Automatiska säkerhetskopior är inte inställda i HA, så den sparas bara på den här enheten.": "A local backup is being created. Automatic backups are not set up in HA, so it is only stored on this device.",
 "En sekvens saknar namn.": "A sequence has no name.",
 "En styrbar lampa, t.ex. en skrivbordslampa, som tänds sist när gruppen har startat och släcks sist när den stängts av. Har den färg visar den också vad som händer.": "A controllable lamp, e.g. a desk lamp, that is switched on last when the group has started and off last when it has been turned off. If it has colour, it also shows what is happening.",
 "En vanlig lampa, t.ex. en taklampa, som tänds sist när gruppen har startat och släcks sist när den stängts av. Har den färg visar den också vad som händer.": "An ordinary lamp, e.g. a ceiling light, that is switched on last when the group has started and off last when it has been turned off. If it has colour, it also shows what is happening.",
 "Enhet": "Device",
 "Enheten har inga knapphändelser. Prova Lyssna eller Entitet.": "The device has no button events. Try Listen or Entity.",
 "Enheter": "Devices",
 "Enskilda sidor kan du också visa eller dölja själv: håll inne rubriken högst upp i sidomenyn.": "You can also show or hide individual pages yourself: press and hold the title at the top of the sidebar.",
 "Entitet": "Entity",
 "Entiteter": "Entities",
 "Entiteter som styrs": "Controlled entities",
 "Ett kort tryck på strömknappen startar eller stänger av wifi-accesspunkten.": "A short press on the power button starts or stops the wifi access point.",
 "Extra data (JSON)": "Extra data (JSON)",
 "Fel": "Error",
 "Fel e-post eller lösenord.": "Wrong email or password.",
 "Felrapporter": "Debug reports",
 "Finns den redan i Home Assistant? Välj den under Entiteter eller tryck Lyssna. Dator eller DMX? Välj under Påslag.": "Already in Home Assistant? Choose it under Entities or press Listen. Computer or DMX? Choose under Turn on.",
 "Finns den redan i Home Assistant? Välj den under Entiteter eller tryck Lyssna. Dator eller DMX? Välj under Påslag. Plejd-lampor: anslut Plejd under Inställningar – sedan finns de att välja här.": "Already in Home Assistant? Choose it under Entities or press Listen. Computer or DMX? Choose under Turn on. Plejd lights: connect Plejd under Settings – then they can be chosen here.",
 "Fjärrar": "Remotes",
 "Fjärrkontroll": "Remote",
 "Fjärrkontroller": "Remotes",
 "Flera värden separeras med komma, t.ex. <code>on,playing</code>. Tomt värde = vad som helst utom otillgänglig. Attribut är valfritt.": "Separate several values with commas, e.g. <code>on,playing</code>. Empty value = anything except unavailable. Attribute is optional.",
 "Flytta ned": "Move down",
 "Flytta upp": "Move up",
 "Fortsätt utan mina inställningar": "Continue without my settings",
 "Fortsätt ändå": "Continue anyway",
 "Fortsätta utan dina gamla inställningar? De finns kvar under Säkerhetskopior och kan återställas senare.": "Continue without your old settings? They remain under Backups and can be restored later.",
 "Från grupper": "From groups",
 "Fyll i alla fält.": "Fill in all fields.",
 "Färg": "Colour",
 "Färgtemperatur": "Colour temperature",
 "Fördröjning (s)": "Delay (s)",
 "Först": "First",
 "Försök igen kan krascha igen – då hamnar du här efter några försök.": "Trying again may crash again – then you end up here after a few attempts.",
 "Försök igen kan krascha igen – då hamnar du här efter några försök. Skicka gärna felrapporten och inställningsfilen till den som hjälper dig.": "Trying again may crash again – then you end up here after a few attempts. Feel free to send the debug report and the settings file to whoever is helping you.",
 "Försök igen med mina inställningar": "Try again with my settings",
 "Försök nu": "Try now",
 "Försöker igen automatiskt. ({0})": "Trying again automatically. ({0})",
 "Gjord för hand – tas inte bort automatiskt": "Made by hand – not removed automatically",
 "Grupp / sekvens": "Group / sequence",
 "Grupp {0}": "Group {0}",
 "Grupp · anpassad": "Group · customised",
 "Grupp · automatisk": "Group · automatic",
 "Gruppen får en switch i Home Assistant när den har sparats – på startar gruppen, av stänger av.": "The group gets a switch in Home Assistant once it has been saved – on starts the group, off turns it off.",
 "Gruppen har ändrats": "The group has changed",
 "Gruppens utrustning →": "The group's equipment →",
 "Grupper": "Groups",
 "Gäller din användare och följer med till alla dina enheter. Inställningar och Utvecklarverktyg döljs aldrig.": "Applies to your user and follows you to all your devices. Settings and Developer tools are never hidden.",
 "Gäller panelen för din användare. Felmeddelanden från Home Assistant följer HA:s språk.": "Applies to the panel for your user. Error messages from Home Assistant follow HA's language.",
 "Gör": "Do",
 "Gör Sequencer till startsida och dölj övriga sidor": "Make Sequencer the start page and hide other pages",
 "Har den varit parad förut? Nollställ den först.": "Has it been paired before? Reset it first.",
 "Har hänt {0} gånger": "Has happened {0} times",
 "Hjälp": "Help",
 "Home Assistant har hittat ditt Plejd-nät.": "Home Assistant has found your Plejd network.",
 "Home Assistant hittar ingen Bluetooth-adapter som kan ansluta. Kontrollera Bluetooth under Enheter och tjänster (en Bluetooth-proxy fungerar också).": "Home Assistant finds no Bluetooth adapter that can connect. Check Bluetooth under Devices & services (a Bluetooth proxy works too).",
 "Home Assistant läser in enheten – vänta några sekunder …": "Home Assistant is reading the device – wait a few seconds …",
 "Hämtar…": "Loading…",
 "Händelse": "Event",
 "Händelsedata som ska matcha (JSON)": "Event data to match (JSON)",
 "Händelser": "Events",
 "Händelsetyp": "Event type",
 "Håll muspekaren över en grupp för att se vilken utrustning den använder. Färgprickarna visar vilka grupper som delar på en enhet.": "Hover over a group to see which equipment it uses. The coloured dots show which groups share a unit.",
 "Högtalare": "Speaker",
 "I Home Assistant heter gruppen {0} – slå på den för att starta gruppen, av för att stänga av. Den kan användas i automationer och på instrumentpaneler.": "In Home Assistant the group is called {0} – switch it on to start the group, off to turn it off. It can be used in automations and on dashboards.",
 "IP till DMX-noden (tomt = broadcast/multicast)": "IP of the DMX node (empty = broadcast/multicast)",
 "Igång · ": "Running · ",
 "Ikon": "Icon",
 "Inga fjärrkontroller ännu.": "No remotes yet.",
 "Inga fjärrkontroller ännu. En fjärrkontroll styr en grupp eller sekvens och kan ha flera knappar, t.ex. en för på och en för av.": "No remotes yet. A remote controls a group or sequence and can have several buttons, e.g. one for on and one for off.",
 "Inga grupper ännu.": "No groups yet.",
 "Inga knappar kopplade ännu.": "No buttons linked yet.",
 "Inga knappar kopplade ännu. Koppla knappar på fjärrkontroller direkt till grupperna – tryck på Lyssna och sedan på knappen.": "No buttons linked yet. Link remote buttons directly to the groups – press Listen and then the button.",
 "Inga knappar än – lägg till nedan.": "No buttons yet – add below.",
 "Inga parade enheter.": "No paired devices.",
 "Inga rapporter.": "No reports.",
 "Inga regler ännu.": "No rules yet.",
 "Inga status-LED:er hittades. Sequencer visar GPIO-LED:er som heter \"Led 1\", \"Led 2\" … och LED:erna på Sequencers Zigbee-fjärrkontroll.": "No status LEDs found. Sequencer shows GPIO LEDs named \"Led 1\", \"Led 2\" … and the LEDs on Sequencer's Zigbee remote.",
 "Inga steg.": "No steps.",
 "Inga säkerhetskopior ännu.": "No backups yet.",
 "Inga träffar bland förslagen.": "No matches among the suggestions.",
 "Ingen Bluetooth hittades i Home Assistant. Plejd behöver en Bluetooth-adapter (eller en Bluetooth-proxy) nära lamporna.": "No Bluetooth found in Home Assistant. Plejd needs a Bluetooth adapter (or a Bluetooth proxy) near the lights.",
 "Ingen automatisk säkerhetskopia hittades.": "No automatic backup found.",
 "Ingen grupp ännu": "No group yet",
 "Ingen knapp vald än": "No button chosen yet",
 "Ingen ny enhet hittades. Kontrollera att den är i parningsläge och nära, och sök igen. Har den varit parad förut (här eller någon annanstans)? Nollställ den först.": "No new device found. Check that it is in pairing mode and close by, and search again. Has it been paired before (here or elsewhere)? Reset it first.",
 "Ingen utrustning ännu.": "No equipment yet.",
 "Ingen wifi-accesspunkt-app hittades i Home Assistant.": "No wifi access point app found in Home Assistant.",
 "Ingen åtgärd": "No action",
 "Ingår inte längre automatiskt: {0}": "No longer included automatically: {0}",
 "Innehåller alla HA:s inställningar, integrationer från Marketplace (bl.a. Sequencer med dess inställningar) och – på Home Assistant OS – appar och deras data. Bra att ta innan uppdateringar eller större ändringar.": "Contains all of HA's settings, integrations from the Marketplace (including Sequencer and its settings) and – on Home Assistant OS – apps and their data. Good to make before updates or larger changes.",
 "Inställningar": "Settings",
 "Inställningarna är inlästa.": "The settings have been loaded.",
 "Inställningen avbröts: {0}": "Setup was cancelled: {0}",
 "Ja, använd den här": "Yes, use this one",
 "Ja, koppla till {0}": "Yes, connect to {0}",
 "Kan inte spara:": "Cannot save:",
 "Kan inte tolka \"{0}\" – skriv t.ex. 1=255, 2-4=50%": "Cannot parse \"{0}\" – write e.g. 1=255, 2-4=50%",
 "Kanal utanför 1–512 i \"{0}\"": "Channel outside 1–512 in \"{0}\"",
 "Kanaler och värden": "Channels and values",
 "Klar": "Done",
 "Klar · fjärrkontroll": "Ready · remote",
 "Klar · inget som Sequencer kan slå på/av": "Ready · nothing Sequencer can turn on/off",
 "Klar · {0} att styra": "Ready · {0} to control",
 "Klicka på <b>+ Lägg till utrustning</b> för att börja.": "Click <b>+ Add equipment</b> to get started.",
 "Klicka på en av knapparna ovan och tryck sedan på fjärrkontrollen. Du kan lägga till flera knappar som gör samma sak.": "Click one of the buttons above and then press the button on the remote. You can add several buttons that do the same thing.",
 "Knapp": "Button",
 "Knapp / händelse": "Button / event",
 "Knappar": "Buttons",
 "Kom igång": "Get started",
 "Kommer det en uppdatering av Sequencer kan den ha löst problemet – uppdatera och välj sedan <i>Försök igen med mina inställningar</i>.": "If an update for Sequencer comes out, it may have fixed the problem – update and then choose <i>Try again with my settings</i>.",
 "Konfigurationen ändrades någon annanstans. Spara skriver över den.": "The configuration was changed elsewhere. Saving will overwrite it.",
 "Kontrollera att den startat inom (s)": "Check that it started within (s)",
 "Kontrollera igen": "Check again",
 "Kontrollera villkor och moment som pekade på den gamla enheten ({0}).": "Check conditions and moments that pointed at the old device ({0}).",
 "Kopiera": "Copy",
 "Kopiera YAML": "Copy YAML",
 "Kopierat": "Copied",
 "Koppla knappar på fjärrkontroller (Zigbee, Z-Wave, Hue, Shelly, IKEA …) direkt till grupperna. Enklast är <b>Lyssna</b>: tryck på knappen så hittar panelen den åt dig.": "Link remote buttons (Zigbee, Z-Wave, Hue, Shelly, IKEA …) directly to the groups. The easiest way is <b>Listen</b>: press the button and the panel finds it for you.",
 "Koppla till {0}": "Connect to {0}",
 "Kopplad till {0}. Spara när du är klar.": "Connected to {0}. Save when you are done.",
 "Kopplingar": "Connections",
 "Kopplingen finns redan.": "The connection already exists.",
 "Kors": "Cross",
 "Krav": "Require",
 "Kräver Home Assistant OS (appar/tillägg).": "Requires Home Assistant OS (apps/add-ons).",
 "Kunde inte byta namn: {0}": "Could not rename: {0}",
 "Kunde inte hämta Zigbee-enheterna: {0}": "Could not fetch the Zigbee devices: {0}",
 "Kunde inte ladda: {0}": "Could not load: {0}",
 "Kunde inte läsa accesspunktens inställningar: {0}": "Could not read the access point's settings: {0}",
 "Kunde inte läsa in filen: {0}": "Could not load the file: {0}",
 "Kunde inte nå Plejds server. Kontrollera internetanslutningen och försök igen.": "Could not reach Plejd's server. Check the internet connection and try again.",
 "Kunde inte skapa säkerhetskopian: {0}": "Could not create the backup: {0}",
 "Kunde inte skapa säkerhetskopian: {0}. Ställ in automatiska säkerhetskopior i HA först.": "Could not create the backup: {0}. Set up automatic backups in HA first.",
 "Kunde inte spara: {0}": "Could not save: {0}",
 "Kunde inte ta bort enheten: {0}": "Could not remove the device: {0}",
 "Kunde inte ta bort {0} från Zigbee: {1}": "Could not remove {0} from Zigbee: {1}",
 "Kunde inte ändra sidomenyn: {0}": "Could not change the sidebar: {0}",
 "Kunde inte öppna Zigbee-nätet: {0}": "Could not open the Zigbee network: {0}",
 "Källa": "Source",
 "LED-entitet": "LED entity",
 "LED-entitet (light/switch)": "LED entity (light/switch)",
 "LED-entiteter": "LED entities",
 "LED-entiteter (light/switch)": "LED entities (light/switch)",
 "LED:er på Raspberry Pi": "LEDs on the Raspberry Pi",
 "LED:er på Sequencer-fjärrkontrollen": "LEDs on the Sequencer remote",
 "Ladda ned": "Download",
 "Ladda ned (.txt)": "Download (.txt)",
 "Ladda ned (.zip)": "Download (.zip)",
 "Ladda ned felrapport": "Download debug report",
 "Ladda ned mina inställningar": "Download my settings",
 "Ladda ned nuvarande inställningar": "Download current settings",
 "Ladda om nu": "Reload now",
 "Laddar om Sequencer om den slutat fungera och skapar en felrapport.": "Reloads Sequencer if it has stopped working and creates a debug report.",
 "Lampan har ingen färg: den tänds när gruppen har startat och släcks när den stängts av.": "The lamp has no colour: it is switched on when the group has started and off when it has been turned off.",
 "Led Fel lyser vid fel i Sequencer (tills HA startas om) och blinkar i wifi-läge.": "The error LED lights on Sequencer faults (until HA restarts) and blinks in wifi mode.",
 "Led fel": "Error LED",
 "Led:s på huvudenhet": "LEDs on the main unit",
 "Ljus": "Light",
 "Ljusbord": "Lighting console",
 "Ljusstyrka:": "Brightness:",
 "Logg": "Log",
 "Logga in med samma konto som i Plejd-appen. Inloggningen används bara för att hämta anläggningens nycklar – lamporna styrs sedan direkt via Bluetooth.": "Log in with the same account as in the Plejd app. The login is only used to fetch the site's keys – the lights are then controlled directly over Bluetooth.",
 "Lys 10 s som bekräftelse, sedan släck": "Light 10 s as confirmation, then off",
 "Lys en kort stund som bekräftelse, sedan släck": "Light briefly as confirmation, then off",
 "Lys lika länge som efter start": "Stay lit as long as after a start",
 "Lyssna": "Listen",
 "Lyssna – tryck på knappen på enheten": "Listen – press the button on the device",
 "Lyssnar… {0} s": "Listening… {0} s",
 "Lyssnar… {0} s · Sluta": "Listening… {0} s · Stop",
 "Lyssnar… {0} s – klicka för att sluta": "Listening… {0} s – click to stop",
 "Lägg till": "Add",
 "Lägg till LED…": "Add LED…",
 "Lägg till Zigbee-integrationen…": "Add the Zigbee integration…",
 "Lägg till enheter": "Add devices",
 "Lägg till entitet…": "Add entity…",
 "Lägg till integration…": "Add integration…",
 "Lägg till med knapptryck": "Add by button press",
 "Lägg till minst en light-entitet ovan.": "Add at least one light entity above.",
 "Lägg till regel": "Add rule",
 "Lägg till saknade på föreslagen plats": "Add missing at the suggested position",
 "Lägg till utrustning i <b>Schema</b> först.": "Add equipment in <b>Diagram</b> first.",
 "Lägg till utrustning under fliken <b>Utrustning & regler</b>.": "Add equipment on the <b>Equipment & rules</b> tab.",
 "Läs in från fil…": "Load from file…",
 "Läsa in inställningarna från filen? Dina nuvarande inställningar sparas först som en säkerhetskopia.": "Load the settings from the file? Your current settings are saved as a backup first.",
 "Långsamt 10 s": "Slow 10 s",
 "Lösenord": "Password",
 "Lösenordet får bara innehålla a–z, A–Z, siffror, mellanslag och vanliga tecken – inte å, ä, ö eller emoji.": "The password may only contain a–z, A–Z, digits, spaces and common symbols – no å, ä, ö or emoji.",
 "Lösenordet ska vara 8–63 tecken.": "The password must be 8–63 characters.",
 "Lösenordet: 8–63 tecken. Använd bara a–z, A–Z, siffror och vanliga tecken (inte å, ä, ö) i både namn och lösenord – annars startar accesspunkten inte.": "Password: 8–63 characters. Use only a–z, A–Z, digits and common symbols (no å, ä, ö) in both name and password – otherwise the access point does not start.",
 "MAC-adress": "MAC address",
 "Mikrofon": "Microphone",
 "Minst 8 tecken.": "At least 8 characters.",
 "Misslyckades": "Failed",
 "Mixer": "Mixer",
 "Mjukt 3 s": "Soft 3 s",
 "Moment": "Moment",
 "Moment (färg, paus, DMX-scen …) följer inga regler och ger aldrig varningar. I en automatisk sekvens låser de den inte heller – den fortsätter följa reglerna.": "Moments (colour, pause, DMX scene …) follow no rules and never give warnings. In an automatic sequence they don't lock it either – it keeps following the rules.",
 "Moving head": "Moving head",
 "Namn": "Name",
 "Namn på ny säkerhetskopia (valfritt)": "Name of new backup (optional)",
 "Namnlös fjärrkontroll": "Unnamed remote",
 "Namnlös knapp": "Unnamed button",
 "Normal": "Normal",
 "Normal – följer pilarna": "Normal – follows the arrows",
 "Nu: {0}": "Now: {0}",
 "Ny Zigbee-fjärrkontroll som inte är parad än?": "New Zigbee remote that is not paired yet?",
 "Ny fjärrkontroll": "New remote",
 "Ny utrustning": "New equipment",
 "Nya uttag och lampor kan du också para direkt på utrustningen, och fjärrkontroller på fjärrkontrollens sida. ✎ byter namn, ✕ tar bort enheten ur Zigbee-nätet och Home Assistant i ett steg. Zigbee-adaptern (t.ex. ZBT-2) visas inte.": "New plugs and lights can also be paired right on the equipment, and remotes on the remote's page. ✎ renames, ✕ removes the device from the Zigbee network and Home Assistant in one step. The Zigbee adapter (e.g. ZBT-2) is not shown.",
 "Nya uttag och lampor parar du direkt på utrustningen (Utrustning & regler → välj utrustning), nya fjärrkontroller under Fjärrkontroller. Här byter du namn på och tar bort enheter – ✕ tar bort enheten ur Zigbee-nätet och Home Assistant i ett steg. Zigbee-adaptern (t.ex. ZBT-2) visas inte.": "New plugs and lights are paired directly on the equipment (Equipment & rules → choose equipment), new remotes under Remotes. Here you rename and remove devices – ✕ removes the device from the Zigbee network and Home Assistant in one step. The Zigbee adapter (e.g. ZBT-2) is not shown.",
 "När knappen trycks": "When the button is pressed",
 "När läget blir (tomt = varje ändring)": "When the state becomes (empty = every change)",
 "Nästa": "Next",
 "Nästa: {0}": "Next: {0}",
 "Nätverk": "Network",
 "Nätverksnamn": "Network name",
 "Nätverksnamnet får bara innehålla a–z, A–Z, siffror, mellanslag och vanliga tecken – inte å, ä, ö eller emoji.": "The network name may only contain a–z, A–Z, digits, spaces and common symbols – no å, ä, ö or emoji.",
 "Nätverksnamnet ska vara 1–32 tecken.": "The network name must be 1–32 characters.",
 "Nätverksnamnet ska vara 2–32 tecken.": "The network name must be 2–32 characters.",
 "Något (X eller Y)": "Any (X or Y)",
 "OK": "OK",
 "Obs: osparade ändringar kommer inte med – spara först om de ska ingå.": "Note: unsaved changes are not included – save first if they should be.",
 "Offline: {0}": "Offline: {0}",
 "Okänd enhet": "Unknown device",
 "Om tiden går ut": "On timeout",
 "Ordning": "Order",
 "Orsak": "Reason",
 "PAR-lampa": "PAR can",
 "Para en ny enhet till {0}": "Pair a new device to {0}",
 "Para en till": "Pair another",
 "Para fjärrkontroll": "Pair remote",
 "Para ny": "Pair new",
 "Para ny Zigbee-enhet": "Pair new Zigbee device",
 "Para nytt uttag eller ny lampa (Zigbee)": "Pair new plug or light (Zigbee)",
 "Parad. Lägg nu till knappar nedan: klicka på en knapp här och tryck sedan på fjärrkontrollen.": "Paired. Now add buttons below: click a button here and then press the remote.",
 "Parade Zigbee-enheter": "Paired Zigbee devices",
 "Paus": "Pause",
 "Placering": "Position",
 "Plejd styrs via Bluetooth och behöver integrationen Plejd BLE (hass-plejd). Installera den från HACS och starta om Home Assistant – sedan gör du resten här.": "Plejd is controlled over Bluetooth and needs the Plejd BLE integration (hass-plejd). Install it from HACS and restart Home Assistant – then do the rest here.",
 "Plejd är anslutet: {0}. Lamporna dyker upp som enheter om en liten stund.": "Plejd is connected: {0}. The lights appear as devices shortly.",
 "Plejd är redan inställt.": "Plejd is already set up.",
 "Plejd-lampa? Installera integrationen Plejd BLE (hass-plejd) från HACS och starta om Home Assistant – sedan ansluter du den här.": "Plejd light? Install the Plejd BLE integration (hass-plejd) from HACS and restart Home Assistant – then connect it here.",
 "Plejd-lampor väljer du under Entiteter nedan.": "Plejd lights are chosen under Entities below.",
 "Port": "Port",
 "Prioritet": "Priority",
 "Prioritet, fördröjningar och villkor": "Priority, delays and conditions",
 "Projektor": "Projector",
 "Protokoll": "Protocol",
 "På": "On",
 "Påslag": "Turning on",
 "Receiver": "Receiver",
 "Regeln säger att {0} startas före": "The rule says {0} starts first",
 "Regeln säger att {0} stängs av före": "The rule says {0} turns off first",
 "Regler": "Rules",
 "Rekommenderade automationer": "Recommended automations",
 "Resultat": "Result",
 "Risk för konflikt mellan Automation och Sequencer!": "Risk of conflict between Automation and Sequencer!",
 "Saknas: {0}": "Missing: {0}",
 "Samma krav som för <code>shutdown /s /m \\\\dator</code>. Första gången installeras ett hjälpbibliotek i HA (kan ta en minut). Lösenordet sparas i HA:s lagring.": "Same requirements as <code>shutdown /s /m \\\\pc</code>. The first time, a helper library is installed in HA (may take a minute). The password is stored in HA's storage.",
 "Samma tryck används också på {0}.": "The same press is also used on {0}.",
 "Schema": "Diagram",
 "Sekunder": "Seconds",
 "Sekvens": "Sequence",
 "Sekvens {0}": "Sequence {0}",
 "Sekvens: ": "Sequence: ",
 "Sekvensen fortsätter direkt. Har den inte startat när tiden gått blir det ett fel (snabbt blinkande LED). Tomt = standard, 0 = ingen kontroll.": "The sequence continues straight away. If it has not started when the time is up, it counts as an error (fast blinking LED). Empty = default, 0 = no check.",
 "Sekvenser": "Sequences",
 "Sekvensstyrning": "Sequencer",
 "Senast tryckt {0}": "Last pressed {0}",
 "Senaste felet:": "Latest error:",
 "Senaste lyckade automatiska säkerhetskopia: {0}": "Latest successful automatic backup: {0}",
 "Sequencer behöver bara de rekommenderade automationerna (wifi, Led fel och vakthund – se Inställningar); grupper, sekvenser, fjärrkontroller och LED:er sköts här. Automationer som bara reagerar på utrustningen eller startar/stänger av en hel grupp (gruppens switch) är ofarliga och visas inte.": "Sequencer only needs the recommended automations (wifi, error LED and watchdog – see Settings); groups, sequences, remotes and LEDs are handled here. Automations that only react to the equipment or start/stop a whole group (the group's switch) are harmless and are not shown.",
 "Sequencer behöver inga automationer för att fungera – grupper, sekvenser, fjärrkontroller och LED:er sköts här. Automationer som bara reagerar på utrustningen eller startar/stänger av en hel grupp (gruppens switch) är ofarliga och visas inte.": "Sequencer needs no automations to work – groups, sequences, remotes and LEDs are handled here. Automations that only react to the equipment or start/stop a whole group (the group's switch) are harmless and are not shown.",
 "Sequencer i säkert läge": "Sequencer in safe mode",
 "Sequencer kunde inte starta {0} gånger i rad med dina inställningar och har därför startat som efter en nyinstallation ({1}). <b>Dina inställningar är inte borttagna</b> – de är sparade som en säkerhetskopia.": "Sequencer could not start {0} times in a row with your settings and has therefore started as after a new installation ({1}). <b>Your settings have not been deleted</b> – they are saved as a backup.",
 "Sequencer startas om…": "Sequencer is restarting…",
 "Sequencer vakthund": "Sequencer watchdog",
 "Sequencer {0} är installerat.": "Sequencer {0} is installed.",
 "Sequencer är din startsida.": "Sequencer is your start page.",
 "Sequencer är inte din startsida.": "Sequencer is not your start page.",
 "Sequencer är nu startsida. Övriga sidor är dolda – du kan ändra det under Inställningar (kugghjulet).": "Sequencer is now the start page. Other pages are hidden – you can change this under Settings (the cog).",
 "Sequencers logg, även debug": "Sequencer's log, including debug",
 "Sidan är version {0} men Home Assistant kör fortfarande {1}.": "The page is version {0} but Home Assistant still runs {1}.",
 "Sidomenyn är återställd.": "The sidebar has been restored.",
 "Ska den slå på och av {0}?": "Should it switch {0} on and off?",
 "Ska du byta till en annan enhet på {0} (t.ex. om den här gått sönder), eller bara ta bort den?": "Do you want to switch {0} to another device (e.g. if this one broke), or just remove it?",
 "Skapa en grupp först.": "Create a group first.",
 "Skapa en säkerhetskopia av hela Home Assistant nu? Det kan ta några minuter; HA fungerar som vanligt under tiden.": "Create a backup of the whole of Home Assistant now? It can take a few minutes; HA works as usual meanwhile.",
 "Skapa grupper så får de sekvenser automatiskt, eller gör en egen sekvens för hand.": "Create groups and they get sequences automatically, or make your own sequence by hand.",
 "Skapa rapport nu": "Create report now",
 "Skapa säkerhetskopia nu": "Create backup now",
 "Skapar säkerhetskopia…": "Creating backup…",
 "Skapas automatiskt när Sequencer inte kan starta eller får ett oväntat fel, och när en automation anropar tjänsten sequencer.create_report. Händer samma sak igen räknas det på samma rapport i stället för en ny. Allt i en fil: uppsättning, händelser, Sequencers logg (även debug), relevanta varningar och fel från andra integrationer, system och status – lösenord tas bort.": "Created automatically when Sequencer cannot start or hits an unexpected error, and when an automation calls the service sequencer.create_report. If the same thing happens again it is counted on the same report instead of creating a new one. Everything in one file: setup, events, Sequencer's log (including debug), relevant warnings and errors from other integrations, system and status – passwords are removed.",
 "Skapas automatiskt när Sequencer inte kan starta eller får ett oväntat fel, och när en automation anropar tjänsten sequencer.create_report. Händer samma sak igen räknas det på samma rapport i stället för en ny. Innehåller uppsättning, händelser, logg och status – lösenord tas bort.": "Created automatically when Sequencer cannot start or hits an unexpected error, and when an automation calls the service sequencer.create_report. If the same thing happens again it is counted on the same report instead of creating a new one. Contains setup, events, log and status – passwords are removed.",
 "Skapas automatiskt när Sequencer inte kan starta eller får ett oväntat fel, och när en automation anropar tjänsten sequencer.create_report. Innehåller händelser, logg och status – lösenord tas bort.": "Created automatically when Sequencer cannot start or hits an unexpected error, and when an automation calls the service sequencer.create_report. Contains events, log and status – passwords are removed.",
 "Sluta söka": "Stop searching",
 "Slutsteg": "Amplifier",
 "Släck / dimma ner ljus": "Turn off / dim down light",
 "Släck direkt": "Turn off directly",
 "Släck efter start (min)": "Turn off after start (min)",
 "Släcker kanalerna som påslaget tänder.": "Turns off the channels that turning on lights up.",
 "Slå på": "Turn on",
 "Slå på entiteterna": "Turn on the entities",
 "Slå på nu": "Turn on now",
 "Snabbt 1 s": "Fast 1 s",
 "Som Home Assistant": "Same as Home Assistant",
 "Spara": "Save",
 "Spara dina ändringar och ladda om sidan för att få den nya versionen.": "Save your changes and reload the page to get the new version.",
 "Sparar…": "Saving…",
 "Sparat ✓": "Saved ✓",
 "Sparat. Accesspunkten har startats om – anslut med det nya lösenordet.": "Saved. The access point has restarted – connect with the new password.",
 "Sparat. Gäller nästa gång accesspunkten startas.": "Saved. Applies the next time the access point starts.",
 "Språk": "Language",
 "Standardfärger": "Default colours",
 "Standardikon": "Default icon",
 "Start": "Start",
 "Start:": "Start:",
 "Starta": "Start",
 "Starta om Home Assistant för att slutföra uppdateringen.": "Restart Home Assistant to finish the update.",
 "Starta om Sequencer med dina egna inställningar? Om felet finns kvar hamnar du i säkert läge igen efter några försök.": "Restart Sequencer with your own settings? If the fault remains, you will end up in safe mode again after a few attempts.",
 "Starta om i stället för att stänga av": "Restart instead of shutting down",
 "Startar": "Starting",
 "Startar/stänger av": "Starting/turning off",
 "Startar…": "Starting…",
 "Startas <b>efter</b> (och stängs av före):": "Starts <b>after</b> (and turns off before):",
 "Startas <b>före</b> (och stängs av efter):": "Starts <b>before</b> (and turns off after):",
 "Startordning (allt):": "Start order (everything):",
 "Startsida och sidomeny": "Start page and sidebar",
 "Status": "Status",
 "Status och konfiguration (rådata)": "State and configuration (raw data)",
 "Status-LED": "Status LED",
 "Status-LED (valfritt)": "Status LED (optional)",
 "Statuslampa (valfritt)": "Status lamp (optional)",
 "Streamer / spelare": "Streamer / player",
 "Strålkastare": "Spotlight",
 "Strömfördelare": "Power distributor",
 "Styr": "Controls",
 "Styrning": "Control",
 "Ställ in automatiska säkerhetskopior…": "Set up automatic backups…",
 "Stäng": "Close",
 "Stäng av": "Turn off",
 "Stäng av Windows-dator (RPC)": "Shut down Windows PC (RPC)",
 "Stäng av allt": "Turn everything off",
 "Stäng av entiteterna": "Turn off the entities",
 "Stäng av nu": "Turn off now",
 "Stänga av datorn {0} nu?": "Shut down the computer {0} now?",
 "Stänger av": "Turning off",
 "Stänger av…": "Turning off…",
 "Subwoofer": "Subwoofer",
 "System": "System",
 "Säkerhetskopia av hela Home Assistant": "Backup of the whole of Home Assistant",
 "Säkerhetskopian är skapad.": "The backup has been created.",
 "Säkerhetskopian är startad. Du ser den under Återställ / visa alla när den är klar.": "The backup has started. You will see it under Restore / show all when it is done.",
 "Säkerhetskopian är återställd.": "The backup has been restored.",
 "Säkerhetskopior av inställningar": "Backups of the settings",
 "Säkert läge – Sequencer har startat utan dina inställningar": "Safe mode – Sequencer has started without your settings",
 "Sätt enheten i parningsläge nu (se dess manual – ofta håll inne knappen tills den blinkar, eller slå av och på strömmen några gånger).": "Put the device in pairing mode now (see its manual – often hold the button until it blinks, or switch the power off and on a few times).",
 "Sätt fjärrkontrollen i parningsläge nu (se dess manual – ofta håll inne en knapp tills den blinkar).": "Put the remote in pairing mode now (see its manual – often hold a button until it blinks).",
 "Sätt uttaget eller lampan i parningsläge nu (se dess manual – ofta håll inne knappen tills den blinkar, eller slå av och på strömmen några gånger).": "Put the plug or light in pairing mode now (see its manual – often hold the button until it blinks, or switch the power off and on a few times).",
 "Så förbereder du Windows-datorn": "How to prepare the Windows PC",
 "Sök efter Zigbee-enheter": "Search for Zigbee devices",
 "Sök igen": "Search again",
 "Sök, t.ex. kyrka, ljud, scen …": "Search, e.g. church, sound, stage …",
 "Söker… {0}": "Searching… {0}",
 "T.ex. Fjärr läktaren": "E.g. Gallery remote",
 "T.ex. Fjärr vardagsrum – PÅ": "E.g. Living room remote – ON",
 "T.ex. Före ombyggnad av koret": "E.g. Before rebuilding the choir",
 "T.ex. Gudstjänst": "E.g. Sunday service",
 "T.ex. Slutsteg kyrksal": "E.g. Church hall amplifier",
 "T.ex. Stora salen": "E.g. Main hall",
 "TV / skärm": "TV / display",
 "Ta bort": "Remove",
 "Ta bort \"{0}\"?": "Remove \"{0}\"?",
 "Ta bort alla": "Remove all",
 "Ta bort båda": "Remove both",
 "Ta bort den gamla från Zigbee": "Remove the old one from Zigbee",
 "Ta bort enheten": "Remove the device",
 "Ta bort fjärrkontrollen": "Remove the remote",
 "Ta bort från Zigbee": "Remove from Zigbee",
 "Ta bort grupp": "Remove group",
 "Ta bort gruppen \"{0}\"?": "Remove the group \"{0}\"?",
 "Ta bort knapp": "Remove button",
 "Ta bort koppling": "Remove connection",
 "Ta bort moment": "Remove moment",
 "Ta bort sekvensen": "Remove the sequence",
 "Ta bort sekvensen \"{0}\"?": "Remove the sequence \"{0}\"?",
 "Ta bort steg": "Remove step",
 "Ta bort tar enheten ur Zigbee-nätet och Home Assistant i ett steg. Zigbee-adaptern (t.ex. ZBT-2) visas inte här.": "Remove takes the device out of the Zigbee network and Home Assistant in one step. The Zigbee adapter (e.g. ZBT-2) is not shown here.",
 "Ta bort utrustning": "Remove equipment",
 "Ta bort vald koppling": "Remove selected connection",
 "Ta bort {0} från Zigbee-nätet och Home Assistant?": "Remove {0} from the Zigbee network and Home Assistant?",
 "Ta bort, behåll {0}": "Remove, keep {0}",
 "Takhögtalare": "Ceiling speaker",
 "Temperatur:": "Temperature:",
 "Test misslyckades: {0}": "Test failed: {0}",
 "Testa": "Test",
 "Tid": "Time",
 "Tillbaka": "Back",
 "Tips: lägg till en ping-sensor (binary_sensor) för datorn som entitet ovan. Då visas om den är igång, och du kan använda \"vänta tills\" för nästa steg.": "Tip: add a ping sensor (binary_sensor) for the computer as an entity above. Its status is then shown, and you can use \"wait until\" for the next step.",
 "Tjänst": "Service",
 "Tryck på Sök och sätt sedan enheten i parningsläge (se dess manual – ofta håll inne en knapp tills den blinkar, eller slå av och på strömmen några gånger). Nya enheter visas här när de anslutit.": "Press Search, then put the device in pairing mode (see its manual – often hold a button until it blinks, or switch the power off and on a few times). New devices appear here once they have joined.",
 "Tryck på knappen nu. Allt som ändrar läge visas här.": "Press the button now. Everything that changes state is shown here.",
 "Tryck på knappen på fjärrkontrollen. Allt som händer visas nedan – välj rätt rad.": "Press the button on the remote. Everything that happens is shown below – choose the right row.",
 "Tryck på knappen på fjärrkontrollen. Det senaste trycket hamnar överst.": "Press the button on the remote. The latest press appears at the top.",
 "Tryck på knappen på uttaget eller enheten du vill lägga till. Allt som ändrar läge visas här.": "Press the button on the plug or device you want to add. Everything that changes state is shown here.",
 "Tvinga stängning av öppna program": "Force-close open programs",
 "Tänd / dimma ljus": "Light up / dim",
 "Universum": "Universe",
 "Uppsättning": "Setup",
 "Utrustning": "Equipment",
 "Utrustning & regler": "Equipment & rules",
 "Utrustning som en annan grupp eller sekvens fortfarande använder hoppas över – om du inte kryssar i ”stäng alltid av”.": "Equipment still used by another group or sequence is skipped – unless you tick ”always turn off”.",
 "Utrustning som gruppen behöver": "Equipment the group needs",
 "Utrustning som redan är igång (t.ex. för en annan grupp) hoppas över vid start.": "Equipment that is already on (e.g. for another group) is skipped at start.",
 "Vad ska den användas till?": "What should it be used for?",
 "Vad ska hända med den gamla?": "What should happen to the old one?",
 "Vad slår på och av den?": "What switches it on and off?",
 "Varje grupp får en sekvens automatiskt utifrån reglerna. Du kan justera den för hand – då markeras den med en gul prick. Du kan också skapa egna sekvenser helt utan grupper.": "Every group gets a sequence automatically from the rules. You can adjust it by hand – it is then marked with a yellow dot. You can also create your own sequences without any groups.",
 "Vill du para en annan enhet till {0} (t.ex. om den gamla gått sönder), eller bara ta bort den?": "Do you want to pair another device to {0} (e.g. if the old one broke), or just remove it?",
 "Villkor…": "Conditions…",
 "Visa": "Show",
 "Visa Plejd-enheter…": "Show Plejd devices…",
 "Visa felrapport": "Show debug report",
 "Visa grönt i (s)": "Show green for (s)",
 "Visa inte varningen för den här igen": "Don't show the warning for this one again",
 "Visa och ändra sekvensen →": "View and edit the sequence →",
 "Visa parade Zigbee-enheter…": "Show paired Zigbee devices…",
 "Välj LED": "Choose LED",
 "Välj det som är unikt för gruppen, t.ex. salens slutsteg. Det som måste vara igång före tas med automatiskt (streckad ram).": "Choose what is unique to the group, e.g. the hall's amplifiers. Whatever must be running first is included automatically (dashed border).",
 "Välj enhet…": "Choose device…",
 "Välj entitet…": "Choose entity…",
 "Välj färg": "Choose colour",
 "Välj ikon": "Choose icon",
 "Välj knapp, event eller action-sensor": "Choose button, event or action sensor",
 "Välj lampa…": "Choose lamp…",
 "Välj två olika utrustningar.": "Choose two different pieces of equipment.",
 "Välj utrustning ovan.": "Choose equipment above.",
 "Välj vilken Plejd-anläggning Home Assistant ska styra.": "Choose which Plejd site Home Assistant should control.",
 "Välj…": "Choose…",
 "Vänta efter av (s)": "Wait after off (s)",
 "Vänta efter avstängning (s)": "Wait after turning off (s)",
 "Vänta efter på (s)": "Wait after on (s)",
 "Vänta efter påslag (s)": "Wait after turning on (s)",
 "Vänta innan avstängning tills…": "Before turning off, wait until…",
 "Vänta innan påslag tills…": "Before turning on, wait until…",
 "Vänta tills faden är klar": "Wait for the fade to finish",
 "Vänta tills övergången är klar": "Wait for the transition to finish",
 "Vänta tills övergången är klar innan nästa steg": "Wait for the transition to finish before the next step",
 "Vänta tills…": "Wait until…",
 "Väntar innan påslag på": "Before turning on, waits for",
 "Väntar på": "Waits for",
 "Väntar på en ny enhet till {0}.": "Waiting for a new device for {0}.",
 "Värde 0–255 eller procent. Intervall med bindestreck, t.ex. <code>1-12=100%</code>.": "Value 0–255 or percent. Ranges with a hyphen, e.g. <code>1-12=100%</code>.",
 "Värde utanför 0–255 i \"{0}\"": "Value outside 0–255 in \"{0}\"",
 "Växla på/av": "Toggle on/off",
 "Wake on LAN (starta dator)": "Wake on LAN (start computer)",
 "Wifi vid snabbtryck": "Wifi on short press",
 "Wifi-accesspunkt": "Wifi access point",
 "Wifi-nätet som Home Assistant sänder ut, t.ex. efter ett kort tryck på strömknappen. App: {0} · {1}": "The wifi network Home Assistant broadcasts, e.g. after a short press on the power button. App: {0} · {1}",
 "Wifi-nätet som Home Assistant sänder ut. App: {0} · {1}": "The wifi network Home Assistant broadcasts. App: {0} · {1}",
 "YAML kopierad – klistra in i en ny automation (⋮ → Redigera i YAML).": "YAML copied – paste it into a new automation (⋮ → Edit in YAML).",
 "Zigbee (ZHA) är inte inställt. Koppla in en Zigbee-adapter (t.ex. Home Assistant Connect ZBT-2) och lägg till integrationen Zigbee Home Automation.": "Zigbee (ZHA) is not set up. Plug in a Zigbee adapter (e.g. Home Assistant Connect ZBT-2) and add the Zigbee Home Automation integration.",
 "Zooma in": "Zoom in",
 "Zooma ut": "Zoom out",
 "ange minst en kanal": "enter at least one channel",
 "anslutningen till HA bröts": "the connection to HA was lost",
 "antal gånger": "number of times",
 "attribut": "attribute",
 "automation": "automation",
 "automatiskt": "automatically",
 "av": "off",
 "avstängd": "disabled",
 "blinkar långsamt – sekvensen körs": "blinks slowly – the sequence is running",
 "blinkar snabbt – fel, tills gruppen körs igen": "blinks fast – error, until the group runs again",
 "delad LED: lyser så länge någon av grupperna är igång, fel prioriteras": "shared LED: lit as long as any of the groups is on, errors take priority",
 "delad LED: lyser så länge någon av grupperna är igång, fel visas först. Styrs LED:en också av en automation kan de krocka – välj hellre en annan LED.": "shared LED: lit as long as any of the groups is on, errors shown first. If the LED is also controlled by an automation they may conflict – better choose another LED.",
 "delas med {0}": "shared with {0}",
 "den här fjärrkontrollen": "this remote",
 "dubbeltryck": "double press",
 "eller": "or",
 "endast i schemat": "diagram only",
 "enkeltryck": "single press",
 "fall": "drop",
 "felrapport": "debug report",
 "finns": "present",
 "fjärrkontrollen": "the remote",
 "fungerar inte just nu": "not working right now",
 "fyrdubbeltryck": "quadruple press",
 "för hand": "by hand",
 "gruppen har ändrats sedan dess": "the group has changed since then",
 "hoppas över om den är igång": "skipped if it is running",
 "händelse": "event",
 "håll": "hold",
 "håll (ner)": "hold (down)",
 "håll (upp)": "hold (up)",
 "i Sequencer: {0}": "in Sequencer: {0}",
 "igång": "running",
 "inga kanaler": "no channels",
 "ingen entitet vald": "no entity selected",
 "ingen lampa vald": "no light selected",
 "ingen tjänst vald": "no service selected",
 "inte igång": "not running",
 "knapp {0}": "button {0}",
 "kort tryck": "short press",
 "lyser – gruppen är igång": "lit – the group is on",
 "längd": "length",
 "långt tryck": "long press",
 "moment": "moment",
 "nyss": "just now",
 "något": "anything",
 "och": "and",
 "offline": "offline",
 "oväntat fel": "unexpected error",
 "på": "on",
 "sACN (E1.31)": "sACN (E1.31)",
 "saknas": "missing",
 "sekvensen är ändrad för hand": "the sequence has been edited by hand",
 "sist ⑨": "last ⑨",
 "skakning": "shake",
 "skript": "script",
 "släpp": "release",
 "släpp efter håll": "release after hold",
 "sparas": "kept",
 "start": "start-up",
 "startas alltid före": "always starts before",
 "status-LED:en för \"{0}\"": "the status LED of \"{0}\"",
 "statuslampan för \"{0}\"": "the status lamp of \"{0}\"",
 "steg ner": "step down",
 "steg upp": "step up",
 "styr: {0}": "controls: {0}",
 "stäng alltid av": "always turn off",
 "säkert läge": "safe mode",
 "t.ex. media_player.select_source": "e.g. media_player.select_source",
 "t.ex. on, single, 1_single": "e.g. on, single, 1_single",
 "t.ex. scene.turn_on": "e.g. scene.turn_on",
 "t.ex. zha_event, deconz_event, hue_event": "e.g. zha_event, deconz_event, hue_event",
 "tjänst/automation": "service/automation",
 "trippeltryck": "triple press",
 "tryck": "press",
 "tryckt": "pressed",
 "utrustningen": "the equipment",
 "utrustningen \"{0}\"": "the equipment \"{0}\"",
 "vridning": "rotate",
 "vänta": "wait",
 "väntar på villkor först": "waits for conditions first",
 "väntar på {0}": "waiting for {0}",
 "växla": "toggle",
 "{0} ({1})": "{0} ({1})",
 "{0} används i Sequencer av: {1}.": "{0} is used in Sequencer by: {1}.",
 "{0} används också av gruppen {1}.": "{0} is also used by the group {1}.",
 "{0} används också av {1}. En entitet kan bara styras från ett ställe – ta bort den här eller där.": "{0} is also used by {1}. An entity can only be controlled from one place – remove it here or there.",
 "{0} används redan av {1}. En entitet kan bara styras från ett ställe – ta bort den där först.": "{0} is already used by {1}. An entity can only be controlled from one place – remove it there first.",
 "{0} används redan av {1}. LED:en delas då: den lyser så länge någon av grupperna är igång, och fel visas först.": "{0} is already used by {1}. The LED is then shared: it stays lit as long as any of the groups is on, and errors are shown first.",
 "{0} delas med {1}": "{0} is shared with {1}",
 "{0} enheter": "{0} units",
 "{0} entiteter": "{0} entities",
 "{0} finns kvar i Sequencer utan enhet – spara när du är klar.": "{0} remains in Sequencer without a device – save when you are done.",
 "{0} finns redan i schemat.": "{0} is already in the diagram.",
 "{0} gånger, senast {1}": "{0} times, latest {1}",
 "{0} har anslutit – läser in…": "{0} has joined – reading…",
 "{0} hittades men har inget som kan slås på och av.": "{0} was found but has nothing that can be switched on and off.",
 "{0} knappar": "{0} buttons",
 "{0} s sedan": "{0} s ago",
 "{0} sidor är dolda i sidomenyn.": "{0} pages are hidden in the sidebar.",
 "{0} steg": "{0} steps",
 "{0} styrs också av {1}": "{0} is also controlled by {1}",
 "{0} styrs också av {1}. Sequencer släcker och tänder LED:en själv, så de kan krocka – välj hellre en annan LED.": "{0} is also controlled by {1}. Sequencer switches the LED on and off itself, so they may conflict – better choose another LED.",
 "{0} tas bort från Zigbee-nätet när du sparar.": "{0} is removed from the Zigbee network when you save.",
 "{0} utrustning · {1} grupper · {2} sekvenser · {3} fjärrar": "{0} equipment · {1} groups · {2} sequences · {3} remotes",
 "{0} villkor": "{0} conditions",
 "{0} är borttagen.": "{0} has been removed.",
 "{0} är borttagen. Sätt den nya enheten i parningsläge – sedan kopplar du den till {1}.": "{0} has been removed. Put the new device in pairing mode – then connect it to {1}.",
 "{0} är borttagen. {1} finns kvar i Sequencer utan enhet – spara när du är klar.": "{0} has been removed. {1} remains in Sequencer without a device – save when you are done.",
 "{0} – körs ändå i din ordning": "{0} – runs in your order anyway",
 "{0}: ange dator och användare för Windows-avstängning.": "{0}: enter computer and user for Windows shutdown.",
 "{0}: ange händelsetyp.": "{0}: enter an event type.",
 "{0}: ange tjänst som domän.tjänst.": "{0}: enter the service as domain.service.",
 "{0}: extra data måste vara ett JSON-objekt.": "{0}: extra data must be a JSON object.",
 "{0}: ogiltig JSON.": "{0}: invalid JSON.",
 "{0}: ogiltig LED-entitet.": "{0}: invalid LED entity.",
 "{0}: ogiltig MAC-adress.": "{0}: invalid MAC address.",
 "{0}: ogiltig entitet \"{1}\" i villkor.": "{0}: invalid entity \"{1}\" in condition.",
 "{0}: samma tryck används också på {1}.": "{0}: the same press is also used on {1}.",
 "{0}: statuslampan {1} används också av {2}.": "{0}: the status lamp {1} is also used by {2}.",
 "{0}: välj entitet att vänta på.": "{0}: choose an entity to wait for.",
 "{0}: {1} används också av {2}.": "{0}: {1} is also used by {2}.",
 "Ändra": "Edit",
 "Ändringar börjar gälla när du sparar.": "Changes take effect when you save.",
 "Är accesspunkten igång startas den om när du sparar – anslutna enheter kopplas bort en stund.": "If the access point is running, it restarts when you save – connected devices are disconnected for a moment.",
 "Är det fjärrkontrollen för {0}?": "Is it the remote for {0}?",
 "Ångra": "Undo",
 "Återställ": "Restore",
 "Återställ / visa alla…": "Restore / show all…",
 "Återställ som innan": "Restore as before",
 "Återställ till automatisk": "Reset to automatic",
 "Återställa den här säkerhetskopian? Dina nuvarande inställningar sparas först som en ny säkerhetskopia.": "Restore this backup? Your current settings are saved as a new backup first.",
 "Återställa till den automatiska sekvensen? Dina ändringar försvinner.": "Reset to the automatic sequence? Your changes will be lost.",
 "Återställning görs i HA:s egen säkerhetskopiesida – där väljer du vad som ska återställas och anger krypteringsnyckeln. HA startar om efteråt.": "Restoring is done on HA's own backup page – there you choose what to restore and enter the encryption key. HA restarts afterwards.",
 "Öppna": "Open",
 "Öppna HACS…": "Open HACS…",
 "Öppna enhetssidan": "Open device page",
 "Öppna flödesschemat": "Open the flow chart",
 "Övergång": "Transition",
 "Övrigt": "Other",
 "äldre version": "older version",
 "ändrad för hand": "changed by hand",
 "ändrad för hand, men gruppen eller reglerna har ändrats efteråt – kontrollera sekvensen": "edited by hand, but the group or the rules have changed since – check the sequence",
 "⏳ Vänta tills…": "⏳ Wait until…",
 "⏸ Paus": "⏸ Pause",
 "⏻ Slå på entitet": "⏻ Turn on entity",
 "① först": "① first",
 "⚙ Tjänst": "⚙ Service",
 "✓ Parad: {0}": "✓ Paired: {0}",
 "✓ {0} är kopplad hit. Spara när du är klar.": "✓ {0} is connected here. Save when you are done.",
 "✓ {0} är parad. Lägg nu till knappar nedan: klicka på en knapp här och tryck sedan på fjärrkontrollen.": "✓ {0} is paired. Now add buttons below: click a button here and then press the remote.",
 "⭘ Stäng av entitet": "⭘ Turn off entity",
 "🎚 DMX-scen": "🎚 DMX scene",
 "💡 Ljus: färg / dimning": "💡 Light: colour / dimming"
}/*END_EN_DICT*/;
function T(sv, ...args) {
  let s = LANG === "sv" ? sv : (EN[sv] ?? sv);
  if (args.length) s = s.replace(/\{(\d+)\}/g, (m, i) => (args[i] ?? ""));
  return s;
}
/** Minimal ZIP writer: files are deflated with the browser's CompressionStream when
 *  available (all current browsers), otherwise stored uncompressed. */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
async function deflateRaw(data) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) { return null; }
}
async function makeZip(files) {
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const [name, text] of files) {
    const raw = enc.encode(text); const nameB = enc.encode(name); const crc = crc32(raw);
    const packed = await deflateRaw(raw); const method = packed ? 8 : 0; const body = packed || raw;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
    h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
    h.setUint32(18, body.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, nameB.length, true);
    parts.push(new Uint8Array(h.buffer), nameB, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true);
    c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
    c.setUint32(20, body.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, nameB.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nameB);
    offset += 30 + nameB.length + body.length;
  }
  const cdSize = central.reduce((s, b) => s + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/zip" });
}

/** Per-user choice in Sequencer's settings ("sv" | "en"), or null = follow Home Assistant. */
let LANG_CHOICE = null;
function langFromHass(hass) {
  if (LANG_CHOICE) return LANG_CHOICE;
  const l = String(hass?.locale?.language || hass?.language || "en").toLowerCase();
  return l.startsWith("sv") ? "sv" : "en";
}

/** Compare versions like 0.19.3: >0 if a is newer than b. */
function newerVersion(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}

/** Readable text from any error – HA's websocket errors are objects like {code, message}. */
function errText(err) {
  if (!err) return "?";
  if (typeof err === "string") return err;
  if (err.message) return String(err.message);
  if (err.body?.message) return String(err.body.message);
  if (typeof err.body === "string" && err.body) return err.body;
  if (typeof err.error === "string") return err.error;
  if (err.error?.message) return String(err.error.message);
  if (err.code !== undefined) return err.code === 3 ? T("anslutningen till HA bröts") : `code ${err.code}`;
  try { return JSON.stringify(err); } catch (e) { return String(err); }
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Math.random().toString(36).slice(2, 12);
const clone = (o) => JSON.parse(JSON.stringify(o));
const fmtSec = (s) => {
  const n = Number(s) || 0;
  return (Number.isInteger(n) ? `${n}` : n.toFixed(1)).replace(".", ",");
};
const snap = (v) => Math.max(0, Math.round(v / GRID) * GRID);
const pretty = (s) => String(s ?? "").replace(/_/g, " ");
const ENTITY_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/* ------------------------------------------------------------ graph helpers */
function parentsMap(cfg) {
  const p = {};
  cfg.nodes.forEach((n) => (p[n.id] = []));
  cfg.edges.forEach((e) => { if (p[e.to] && p[e.from] && e.to !== e.from) p[e.to].push(e.from); });
  return p;
}
function childrenMap(cfg) {
  const c = {};
  cfg.nodes.forEach((n) => (c[n.id] = []));
  cfg.edges.forEach((e) => { if (c[e.from] && c[e.to]) c[e.from].push(e.to); });
  return c;
}
function descendants(children, start) {
  const seen = new Set(); const stack = [start];
  while (stack.length) for (const n of children[stack.pop()] || []) if (!seen.has(n)) { seen.add(n); stack.push(n); }
  return seen;
}
function closure(cfg, zoneIds) {
  const parents = parentsMap(cfg); const out = new Set(); const stack = [];
  for (const z of cfg.zones) if (zoneIds.includes(z.id)) stack.push(...z.nodes.filter((n) => parents[n]));
  while (stack.length) { const n = stack.pop(); if (out.has(n)) continue; out.add(n); stack.push(...parents[n]); }
  return out;
}
const RANK_N = { first: 0, normal: 1, last: 2 };
function order(cfg) {
  const nodes = Object.fromEntries(cfg.nodes.map((n) => [n.id, n]));
  const ch = childrenMap(cfg);
  const all = Object.fromEntries(Object.entries(ch).map(([k, v]) => [k, new Set(v)]));
  const rank = (id) => RANK_N[nodes[id].rank || "normal"] ?? 1;
  const ids = Object.keys(nodes);
  for (const a of ids) for (const b of ids) {
    if (a !== b && rank(a) < rank(b) && !all[a].has(b) && !descendants(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, [...v]])), b).has(a)) all[a].add(b);
  }
  const indeg = Object.fromEntries(ids.map((i) => [i, 0]));
  for (const a of ids) for (const b of all[a]) indeg[b]++;
  const key = (id) => [rank(id), Number(nodes[id].x) || 0, Number(nodes[id].y) || 0, nodes[id].name || "", id];
  const cmp = (a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) { if (ka[i] < kb[i]) return -1; if (ka[i] > kb[i]) return 1; } return 0; };
  let ready = ids.filter((i) => indeg[i] === 0).sort(cmp); const out = [];
  while (ready.length) {
    const n = ready.shift(); out.push(n);
    for (const c of all[n]) if (--indeg[c] === 0) ready.push(c);
    ready.sort(cmp);
  }
  for (const i of ids) if (!out.includes(i)) out.push(i);
  return out;
}
function autoStart(cfg, zid) { const need = closure(cfg, [zid]); return order(cfg).filter((n) => need.has(n)); }
function zoneNeeds(cfg, zid) {
  const z = cfg.zones.find((x) => x.id === zid);
  if (z?.custom) { const ids = new Set(cfg.nodes.map((n) => n.id)); return new Set(z.custom.start.map((s) => s.node).filter((n) => ids.has(n))); }
  return closure(cfg, [zid]);
}
/** What the diagram highlights for a group/sequence: the equipment it needs, plus equipment
 *  that is only in its stop sequence or is switched by one of its moments. */
function zoneHighlight(cfg, zid) {
  const set = new Set(zoneNeeds(cfg, zid));
  const z = cfg.zones.find((x) => x.id === zid);
  if (!z) return set;
  const steps = [...(z.custom?.start || []), ...(z.custom?.stop || []),
    ...((z.extras?.start || []).map((e) => e.step)), ...((z.extras?.stop || []).map((e) => e.step))];
  const ents = new Set();
  for (const st of steps) {
    if (!st) continue;
    if (isMoment(st)) (st.entities || []).forEach((e) => ents.add(e));
    else if (st.node) set.add(st.node);
  }
  if (ents.size) for (const n of cfg.nodes) if ((n.entities || []).some((e) => ents.has(e))) set.add(n.id);
  return set;
}
function zoneSteps(cfg, z, which) {
  if (z.custom) return z.custom[which];
  const a = autoStart(cfg, z.id);
  const base = (which === "start" ? a : [...a].reverse()).map((n) => ({ node: n, delay: null, force: false }));
  return mergeExtras(base, z.extras?.[which] || []);
}
function mergeExtras(base, extras) {
  const anchors = new Set(base.map((s) => s.node));
  const out = extras.filter((e) => !e.after).map((e) => e.step);
  for (const st of base) { out.push(st); out.push(...extras.filter((e) => e.after && e.after === st.node).map((e) => e.step)); }
  out.push(...extras.filter((e) => e.after && !anchors.has(e.after)).map((e) => e.step));
  return out;
}
const isMoment = (st) => st?.kind === "action";
// Keys that identify "this button on this device" per event type (the rest is noise).
const EVENT_KEYS = {
  zha_event: ["device_ieee", "endpoint_id", "cluster_id", "command", "args"],
  deconz_event: ["id", "device_id", "event"],
  hue_event: ["device_id", "id", "type", "subtype"],
  zwave_js_value_notification: ["device_id", "node_id", "endpoint", "command_class", "property", "property_key", "value"],
  zwave_js_notification: ["device_id", "node_id", "command_class", "event", "label"],
  shelly_click: ["device_id", "device", "channel", "click_type"],
  "shelly.click": ["device_id", "device", "channel", "click_type"],
  lutron_caseta_button_event: ["device_id", "button_number", "action"],
  tasmota_event: ["device_id", "trigger"],
};
const DECONZ_ACTIONS = { 0: "tryck", 1: "håll", 2: "kort tryck", 3: "släpp efter håll", 4: "dubbeltryck", 5: "trippeltryck", 6: "fyrdubbeltryck", 7: "skakning", 8: "fall", 9: "vridning" };
// Readable names for common button commands (raw name is shown in brackets).
const CMD_NAMES = { on: "på", off: "av", toggle: "växla", move_with_on_off: "håll (upp)", move: "håll (ner)", step_with_on_off: "steg upp", step: "steg ner",
  stop: "släpp", stop_with_on_off: "släpp", press: "tryck", hold: "håll", release: "släpp", initial_press: "tryck", repeat: "håll",
  short_release: "kort tryck", long_release: "släpp efter håll", long_press: "långt tryck", double_press: "dubbeltryck", single: "enkeltryck", double: "dubbeltryck" };
const cmdName = (raw) => (raw == null ? "" : CMD_NAMES[raw] ? T(CMD_NAMES[raw]) : pretty(raw));
function pickKeys(data, keys) {
  if (!keys) return data;
  const out = {};
  for (const k of keys) if (data[k] !== undefined && data[k] !== null && !(Array.isArray(data[k]) && !data[k].length && k !== "args")) out[k] = data[k];
  return Object.keys(out).length ? out : data;
}
function momentType(st) {
  if (st.wait?.conditions?.length) return "wait";
  const a = st.spec?.action || "none";
  return a === "none" ? "pause" : a;
}
const MOMENT_TYPES = [["light", "💡 Ljus: färg / dimning"], ["turn_on", "⏻ Slå på entitet"], ["turn_off", "⭘ Stäng av entitet"], ["pause", "⏸ Paus"],
  ["wait", "⏳ Vänta tills…"], ["dmx", "🎚 DMX-scen"], ["service", "⚙ Tjänst"]];
const MOMENT_ICON = { light: "💡", light_off: "💡", turn_on: "⏻", turn_off: "⭘", pause: "⏸", wait: "⏳", dmx: "🎚", service: "⚙", wol: "🖥", rpc_shutdown: "🖥" };
function seqOutdated(cfg, z) {
  if (!z.custom || z.standalone) return false;
  const a = autoStart(cfg, z.id);
  return JSON.stringify(a) !== JSON.stringify(z.custom.base_start || []);
}
function ruleWarnings(cfg, steps, which) {
  const idx = Object.fromEntries(steps.map((s, i) => [s.node, i]).filter(([n]) => n));
  const name = (id) => cfg.nodes.find((n) => n.id === id)?.name || "?";
  const warn = {};
  for (const e of cfg.edges) {
    if (!(e.from in idx) || !(e.to in idx)) continue;
    if (which === "start" && idx[e.to] < idx[e.from]) (warn[e.to] ||= []).push(T("Regeln säger att {0} startas före", name(e.from)));
    if (which === "stop" && idx[e.from] < idx[e.to]) (warn[e.from] ||= []).push(T("Regeln säger att {0} stängs av före", name(e.to)));
  }
  return warn;
}
function wouldCycle(cfg, from, to) {
  if (from === to) return true;
  return descendants(childrenMap(cfg), to).has(from);
}
function guessImage(c) {
  const t = `${c.entity_id} ${c.name || ""}`.toLowerCase();
  const rules = [[/ljusbord|console|grandma|chamsys|eos/, "console"], [/kors|cross/, "cross"], [/moving/, "movinghead"], [/strålkast|stralkast|spot|fresnel|profil/, "spot"],
    [/\bpar\b|par-|par_/, "par"], [/dimmer/, "dimmer"], [/dmx|artnet|art-net|sacn/, "dmxnode"], [/dator|pc\b|windows|desktop|computer|_pc/, "pc"], [/mixer|mixerbord/, "mixer"], [/slutsteg|amp|förstärk|forstark/, "amp"], [/dsp|processor/, "dsp"], [/receiver|reciever/, "receiver"],
    [/sub/, "sub"], [/tak|ceiling/, "ceiling"], [/högtal|hogtal|speaker/, "speaker"], [/projekt/, "projector"], [/tv|skärm|display|monitor/, "tv"],
    [/mic|mikrofon/, "mic"], [/switch|nätverk|router|poe/, "network"], [/stream|sonos|spelare|player|chromecast|apple/, "streamer"],
    [/uttag|plug|ström|power|socket|grenuttag/, "power"]];
  for (const [re, img] of rules) if (re.test(t)) return img;
  if (c.domain === "light") return "light";
  if (c.domain === "media_player") return "streamer";
  return "generic";
}
const ENTITY_STATE_ACTIONS = ["turn_on", "light", "wol"];
const entityBased = (n) => (n.entities || []).length > 0 && ENTITY_STATE_ACTIONS.includes((n.on || {}).action || "turn_on");
const MAC_RE = /^([0-9a-f]{2}[:-]?){5}[0-9a-f]{2}$/i;
function parseChannels(text) {
  const out = {};
  for (let part of String(text || "").split(/[,;\n]+/)) {
    part = part.trim(); if (!part) continue;
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?\s*[=:]\s*(\d+(?:[.,]\d+)?)\s*(%)?$/);
    if (!m) throw new Error(T("Kan inte tolka \"{0}\" – skriv t.ex. 1=255, 2-4=50%", part));
    const a = +m[1], b = +(m[2] || m[1]); let v = parseFloat(m[3].replace(",", ".")); if (m[4]) v = v * 255 / 100;
    if (!(a >= 1 && a <= b && b <= 512)) throw new Error(T("Kanal utanför 1–512 i \"{0}\"", part));
    if (!(v >= 0 && v <= 255)) throw new Error(T("Värde utanför 0–255 i \"{0}\"", part));
    for (let c = a; c <= b; c++) out[c] = Math.round(v);
  }
  return out;
}

/* ------------------------------------------------------------------- styles */
const STYLE = `
:host { display:block; min-height:100vh; background:var(--primary-background-color); color:var(--primary-text-color);
  font-family:var(--ha-font-family-body, Roboto, sans-serif); --ok:var(--success-color,#43a047); --warn:var(--warning-color,#ffa600); --err:var(--error-color,#db4437); }
.toolbar { display:flex; align-items:center; height:var(--header-height,56px); padding:0 12px; box-sizing:border-box;
  background:var(--app-header-background-color, var(--primary-color)); color:var(--app-header-text-color,#fff); font-size:20px; gap:8px; }
.toolbar .title { flex:1; margin-left:8px; }
.toolbar .ver { font-size:12px; opacity:.7; margin-right:4px; }
pre.report { max-height:50vh; overflow:auto; font-size:11px; line-height:1.35; background:var(--secondary-background-color,#f5f5f5); padding:8px 10px; border-radius:6px; margin:0; white-space:pre-wrap; word-break:break-word; }
.led-picks { display:flex; flex-wrap:wrap; gap:8px; margin:4px 0; }
label.led-pick { flex-direction:row; align-items:center; gap:8px; padding:7px 12px; border:1px solid var(--divider-color,#ddd); border-radius:8px; cursor:pointer; font-size:14px; color:var(--primary-text-color); }
label.led-pick.on { border-color:var(--primary-color); background:color-mix(in srgb, var(--primary-color) 10%, transparent); }
label.led-pick input { margin:0; }
label.led-pick .ledsym { margin-top:0; }
label.color-pick input[type=color] { width:56px; height:34px; padding:2px; border-radius:6px; }
.warn-card { border:1px solid var(--warn); background:color-mix(in srgb, var(--warn) 8%, var(--card-background-color,#fff)); }
.warn-card h2 { color:color-mix(in srgb, var(--warn) 80%, #000); }
.safe-banner { border:2px solid var(--err); background:color-mix(in srgb, var(--err) 6%, var(--card-background-color,#fff)); }
.safe-banner h2 { color:var(--err); }
.safe-banner .update-note { background:color-mix(in srgb, var(--ok) 12%, transparent); border:1px solid var(--ok); border-radius:8px; padding:8px 10px; }
.safe-banner .support { margin:10px 0 0; font-size:14px; }
.safe-banner .support a { color:var(--primary-color); font-weight:600; }
.safe-banner code { font-size:12px; word-break:break-word; }
.icon-btn { display:flex; align-items:center; gap:4px; padding:6px 10px; min-height:38px; }
.icon-btn.sel { border-color:var(--primary-color); }
.icon-chooser { border:1px solid var(--divider-color,#ddd); border-radius:10px; padding:10px; margin:4px 0 10px; }
.icon-chooser input[data-iconsearch] { width:100%; box-sizing:border-box; margin-bottom:8px; }
.icon-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(44px,1fr)); gap:6px; margin-bottom:8px; }
.icon-grid button { height:44px; display:flex; align-items:center; justify-content:center; padding:0; }
.icon-grid button.sel { border-color:var(--primary-color); background:color-mix(in srgb, var(--primary-color) 15%, transparent); color:var(--primary-color); }
.toolbar .tb-btn { background:none; border:0; color:inherit; cursor:pointer; padding:8px; border-radius:50%; display:flex; }
.toolbar .tb-btn:hover, .toolbar .tb-btn.sel { background:rgba(255,255,255,.18); }
.tabs { display:flex; gap:4px; padding:0 12px; overflow-x:auto; background:var(--app-header-background-color, var(--primary-color)); }
.tab { color:var(--app-header-text-color,#fff); opacity:.75; background:none; border:none; border-bottom:3px solid transparent;
  border-radius:0; padding:10px 14px; font-size:14px; white-space:nowrap; cursor:pointer; }
.tab:hover { background:rgba(255,255,255,.12); }
.tab.sel { opacity:1; border-bottom-color:var(--app-header-text-color,#fff); }
.content { max-width:1000px; margin:0 auto; padding:16px; box-sizing:border-box; padding-bottom:90px; }
.content.wide { max-width:1400px; }
.card { background:var(--card-background-color,#fff); border-radius:var(--ha-card-border-radius,12px);
  box-shadow:var(--ha-card-box-shadow,none); border:1px solid var(--divider-color,#e0e0e0); padding:16px; margin-bottom:16px; box-sizing:border-box; }
.card.pad0 { padding:0; overflow:hidden; }
h2 { font-size:18px; font-weight:500; margin:8px 0 12px; }
h3 { font-size:15px; font-weight:500; margin:18px 0 8px; }
.row-between { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
button { font:inherit; font-size:14px; border-radius:8px; padding:8px 14px; cursor:pointer;
  border:1px solid var(--divider-color,#ccc); background:transparent; color:var(--primary-text-color); }
button:hover { background:var(--secondary-background-color, rgba(0,0,0,.05)); }
button.primary { background:var(--primary-color); color:var(--text-primary-color,#fff); border-color:var(--primary-color); }
button.danger { color:var(--err); border-color:var(--err); }
button.icon { padding:4px 8px; border:none; }
button.small { padding:4px 10px; font-size:13px; }
button:disabled { opacity:.4; cursor:default; }
label { display:flex; flex-direction:column; font-size:12px; color:var(--secondary-text-color); gap:4px; }
.lbl { font-size:12px; color:var(--secondary-text-color); margin:14px 0 6px; font-weight:500; text-transform:uppercase; letter-spacing:.04em; }
input, select, textarea { font:inherit; font-size:14px; padding:7px 8px; border-radius:6px; box-sizing:border-box;
  border:1px solid var(--divider-color,#ccc); background:var(--card-background-color); color:var(--primary-text-color); }
textarea { font-family:monospace; min-height:54px; width:100%; }
input[type=checkbox], input[type=radio] { width:auto; }
.row { display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; margin-bottom:8px; }
.grow { flex:1; min-width:160px; }
.hint { font-size:13px; color:var(--secondary-text-color); line-height:1.45; }
.empty { text-align:center; color:var(--secondary-text-color); padding:28px 16px; line-height:1.6; }
.btns { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
.badge { font-size:12px; padding:3px 10px; border-radius:12px; background:var(--divider-color,#ddd); white-space:nowrap; }
.dlg-wrap { position:fixed; inset:0; background:rgba(0,0,0,.45); display:flex; align-items:center; justify-content:center; z-index:1000; padding:16px; }
.dlg { background:var(--card-background-color,#fff); color:var(--primary-text-color); border-radius:12px; padding:20px; max-width:460px; width:100%; box-shadow:0 8px 32px rgba(0,0,0,.3); max-height:85vh; overflow:auto; }
.dlg-text { font-size:15px; line-height:1.45; }
.dlg-btns { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; margin-top:18px; }
:host([mobile]) .dlg-btns { flex-direction:column; }
:host([mobile]) .dlg-btns button { width:100%; padding:10px; }
.ok-box { padding:8px 10px; border-radius:8px; font-size:13px; margin:6px 0; background:color-mix(in srgb, #4caf50 15%, transparent); border:1px solid color-mix(in srgb, #4caf50 50%, transparent); }
.form { display:flex; flex-direction:column; gap:8px; max-width:420px; }
.sub-card { padding:10px; border-radius:8px; border:1px solid var(--divider-color); }
.warn-box { padding:8px 10px; border-radius:8px; font-size:13px; background:color-mix(in srgb, var(--warn) 15%, transparent); border:1px solid color-mix(in srgb, var(--warn) 50%, transparent); }
.badge.on { background:var(--ok); color:#fff; } .badge.busy { background:var(--warn); color:#fff; } .badge.err { background:var(--err); color:#fff; }
.err { color:var(--err); font-size:13px; }

/* zones on control tab */
.zone-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:12px; margin-bottom:20px; }
.zone-card { border-left:5px solid var(--zc); margin:0; cursor:default; }
.zone-card.hl { box-shadow:0 0 0 2px var(--zc); }
.zc-head { display:flex; align-items:center; gap:10px; }
.zc-head ha-icon { color:var(--zc); }
.zc-name { flex:1; font-weight:500; font-size:16px; }
.led { width:12px; height:12px; border-radius:50%; background:var(--divider-color,#ccc); flex:none; }
.led[data-mode="on"] { background:var(--ok); box-shadow:0 0 8px var(--ok); }
.led[data-mode="slow"] { background:var(--ok); animation:blink 1.4s steps(1) infinite; }
.led[data-mode="fast"] { background:var(--err); animation:blink .36s steps(1) infinite; }
@keyframes blink { 50% { opacity:.15; } }
.zc-info { font-size:13px; color:var(--secondary-text-color); margin-top:6px; min-height:18px; }

/* diagram */
.dg-scroll { overflow:auto; min-width:0; max-width:100%; max-height:70vh; background:
  radial-gradient(circle, var(--divider-color,#ddd) 1px, transparent 1px) 0 0/20px 20px; }
.canvas { position:relative; transform-origin:0 0; }
.sizer { position:relative; }
.canvas svg.edges { position:absolute; inset:0; overflow:visible; pointer-events:none; }
.edge { fill:none; stroke:var(--secondary-text-color); stroke-width:2; opacity:.55; }
.edge.active { stroke:var(--ok); opacity:1; stroke-dasharray:7 5; animation:flow 0.8s linear infinite; }
.edge.sel { stroke:var(--primary-color); stroke-width:3.5; opacity:1; }
.arrow { fill:var(--secondary-text-color); opacity:.55; } .arrow.active { fill:var(--ok); opacity:1; } .arrow.sel { fill:var(--primary-color); opacity:1; }
.edge-hit { fill:none; stroke:transparent; stroke-width:14; pointer-events:stroke; cursor:pointer; }
.tmp-edge { fill:none; stroke:var(--primary-color); stroke-width:2; stroke-dasharray:4 4; }
@keyframes flow { to { stroke-dashoffset:-12; } }
.node { position:absolute; width:${NODE_W}px; height:${NODE_H}px; box-sizing:border-box; border-radius:12px;
  background:var(--card-background-color,#fff); border:2px solid var(--divider-color,#ccc); display:flex; flex-direction:column;
  align-items:center; justify-content:center; padding:6px; text-align:center; user-select:none; transition:border-color .2s, box-shadow .2s; }
.editable .node { cursor:grab; touch-action:none; }
.node .img { width:56px; height:42px; color:var(--secondary-text-color); }
.node .img ha-icon { --mdc-icon-size:38px; }
.node .nname { font-size:13px; font-weight:500; line-height:1.2; margin-top:4px; max-height:32px; overflow:hidden; }
.node .nsub { font-size:11px; color:var(--secondary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }
.node.st-on { border-color:var(--ok); box-shadow:0 0 10px color-mix(in srgb, var(--ok) 45%, transparent); }
.node.st-on .img { color:var(--ok); }
.node.st-partial { border-color:var(--warn); border-style:dashed; }
.node.offline::after { content:attr(data-offline); position:absolute; bottom:-9px; left:50%; transform:translateX(-50%); white-space:nowrap;
  background:var(--err); color:#fff; font-size:10px; font-weight:600; padding:1px 7px; border-radius:8px; }
.node.st-starting, .node.st-stopping { border-color:var(--warn); animation:pulse 1s ease-in-out infinite; }
.node.st-starting .img, .node.st-stopping .img { color:var(--warn); }
@keyframes pulse { 50% { box-shadow:0 0 16px color-mix(in srgb, var(--warn) 70%, transparent); } }
.node.dim { opacity:.35; }
.node.hl { outline:3px solid var(--hlc); outline-offset:3px; }
.node.sel { outline:3px solid var(--primary-color); outline-offset:3px; }
.node .dots { position:absolute; top:5px; right:6px; display:flex; gap:3px; }
.node .dot { width:9px; height:9px; border-radius:50%; }
.node .rank { position:absolute; top:4px; left:7px; font-size:10px; color:var(--secondary-text-color); }
.port { position:absolute; top:50%; width:16px; height:16px; margin-top:-8px; border-radius:50%; background:var(--card-background-color);
  border:2px solid var(--primary-color); box-sizing:border-box; }
.port-in { left:-9px; pointer-events:none; }
.port-out { right:-9px; cursor:crosshair; touch-action:none; }
.port-out:hover { background:var(--primary-color); }

/* layout */
.flow-layout { display:flex; gap:16px; align-items:flex-start; }
.flow-layout > .grow { min-width:0; }
/* The editor beside the diagram grows with its content – only the page scrolls (no box inside a scrolling page). */
.side { width:380px; flex:none; align-self:flex-start; }
@media (min-width: 1500px) { .side { width:440px; } }
.side-left { width:280px; flex:none; }
@media (max-width: 900px) { .flow-layout { flex-direction:column; align-items:stretch; } .side, .side-left { width:auto; position:static; max-height:none; } }
.side-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; font-size:16px; }
.tools { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:12px; }

.img-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(64px,1fr)); gap:6px; }
.img-opt { padding:4px; display:flex; flex-direction:column; align-items:center; font-size:10px; gap:2px; color:var(--secondary-text-color); }
.img-opt svg { width:40px; height:30px; }
.img-opt.sel { border-color:var(--primary-color); color:var(--primary-color); background:color-mix(in srgb, var(--primary-color) 10%, transparent); }
.chips { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.chip { display:inline-flex; align-items:center; gap:4px; background:var(--secondary-background-color,#eee); border-radius:16px; padding:3px 4px 3px 10px; font-size:13px; }
.chip button { border:none; padding:0 6px; font-size:16px; line-height:1; }
.chips input { flex:1; min-width:180px; }
details { margin-top:8px; } summary { cursor:pointer; font-size:13px; color:var(--secondary-text-color); padding:4px 0; }
.cond { display:flex; gap:6px; align-items:center; margin:6px 0; flex-wrap:wrap; }
.cond input { min-width:0; } .cond input[data-cf="entity_id"] { flex:1 1 100%; }

.list-item { display:flex; align-items:center; gap:10px; padding:10px; border-radius:8px; cursor:pointer; }
.list-item:hover { background:var(--secondary-background-color); }
.list-item.sel { background:color-mix(in srgb, var(--primary-color) 12%, transparent); }
.list-item .sw { width:12px; height:12px; border-radius:50%; flex:none; }
.list-item .t { flex:1; min-width:0; } .list-item .t small { display:block; color:var(--secondary-text-color); font-size:12px; }
.swatches { display:flex; gap:8px; flex-wrap:wrap; }
.swatch { width:28px; height:28px; border-radius:50%; padding:0; border:3px solid transparent; }
.swatch.sel { border-color:var(--primary-text-color); }
.pick-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; }
.pick { flex-direction:row; align-items:center; gap:8px; border:1px solid var(--divider-color); border-radius:8px; padding:6px 8px; color:var(--primary-text-color); font-size:13px; cursor:pointer; }
.pick svg { width:32px; height:24px; flex:none; color:var(--secondary-text-color); }
.pick.on { border-color:var(--primary-color); background:color-mix(in srgb, var(--primary-color) 10%, transparent); }
.pick.auto { border-style:dashed; }
.pick small { display:block; color:var(--secondary-text-color); font-size:11px; }
.preview { font-size:13px; background:var(--secondary-background-color,#f5f5f5); border-radius:8px; padding:10px 14px; line-height:1.7; }
.rule { display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--divider-color); flex-wrap:wrap; }
.rule:last-child { border-bottom:none; } .rule .t { flex:1; min-width:200px; }
.rule input[type=number] { width:80px; }
table.rules { width:100%; border-collapse:collapse; font-size:14px; }
table.rules td, table.rules th { padding:6px 8px; border-bottom:1px solid var(--divider-color); text-align:left; vertical-align:middle; }
table.rules th { font-size:12px; color:var(--secondary-text-color); font-weight:500; }
table.rules input[type=number] { width:76px; }
.seg { display:flex; flex-wrap:wrap; gap:0; border:1px solid var(--divider-color); border-radius:8px; overflow:hidden; margin:8px 0 12px; }
.seg button { border:none; border-radius:0; border-right:1px solid var(--divider-color); flex:1; min-width:110px; }
.seg button:last-child { border-right:none; } .seg button.sel { background:var(--primary-color); color:var(--text-primary-color,#fff); }
.cand { display:flex; align-items:center; gap:8px; padding:8px; border-bottom:1px solid var(--divider-color); font-size:13px; }
.cand .t { flex:1; word-break:break-all; }
.current { padding:10px 12px; border-radius:8px; background:var(--secondary-background-color); font-size:14px; }
.flash { animation:flash 1.2s ease-out; } @keyframes flash { from { background:color-mix(in srgb, var(--ok) 40%, transparent); } }
.dotw { display:inline-block; width:10px; height:10px; border-radius:50%; vertical-align:middle; flex:none; }
.dotw.y, .dotw.o { background:#f9b800; }
.dotw.o { animation:dotblink 1s steps(1) infinite; }
@keyframes dotblink { 50% { opacity:.15; } }
.legend { display:flex; flex-direction:column; gap:4px; }
.legend > div { display:flex; align-items:flex-start; gap:8px; }
.legend .dotw { margin-top:4px; }
.legend .legend-sym { width:10px; flex:none; text-align:center; font-size:12px; line-height:18px; }
.ledsym { display:inline-block; width:10px; height:10px; border-radius:50%; background:#2ecc40; box-shadow:0 0 4px #2ecc40; flex:none; margin-top:4px; }
.ledsym.slow { animation:dotblink 1.4s steps(1) infinite; }
.ledsym.fast { animation:dotblink .36s steps(1) infinite; }
.banner { border-radius:10px; padding:10px 12px; margin:10px 0; font-size:14px; line-height:1.5; }
.banner.o { background:color-mix(in srgb, #ef6c00 14%, transparent); border:1px solid color-mix(in srgb, #ef6c00 45%, transparent); }
.banner.y { background:color-mix(in srgb, #f9b800 14%, transparent); border:1px solid color-mix(in srgb, #f9b800 50%, transparent); }
.steps { border:1px solid var(--divider-color); border-radius:10px; overflow:hidden; }
.step { display:flex; align-items:center; gap:8px; padding:8px 10px; border-bottom:1px solid var(--divider-color); flex-wrap:wrap; }
.step:last-child { border-bottom:none; }
.step .num { width:22px; height:22px; border-radius:50%; background:var(--primary-color); color:var(--text-primary-color,#fff); font-size:12px; display:flex; align-items:center; justify-content:center; flex:none; }
.step svg { width:34px; height:26px; color:var(--secondary-text-color); flex:none; }
.step .t { flex:1; min-width:140px; font-size:14px; }
.step .t small { display:block; color:var(--secondary-text-color); font-size:12px; }
.step .t .w { color:#ef6c00; }
.step input[type=number] { width:72px; }
.step input[type=number]:not(:placeholder-shown) { border-color:#f9b800; }
.sub-nav { display:flex; max-width:340px; margin:0 0 12px; }
/* ---- learn box */
.learnbox { margin:8px 0; }
ha-icon.bi { --mdc-icon-size:18px; vertical-align:-4px; margin-right:6px; }
.learnbox .cand { padding:6px 4px; }
.cand.fresh { animation:flash 2s ease-out; border-radius:8px; }

.learn-on { animation:pulseb 1.4s ease-in-out infinite; }
@keyframes pulseb { 50% { box-shadow:0 0 0 4px color-mix(in srgb, var(--primary-color) 30%, transparent); } }
.zoom { display:flex; gap:4px; margin-left:auto; }
.zoom button { padding:4px 10px; min-width:36px; }
.tab ha-icon { display:none; }
/* ---- mobile layout */
:host([mobile]) .content { padding:12px 10px 150px; }
:host([mobile]) .tabs { position:fixed; left:0; right:0; bottom:0; z-index:15; justify-content:space-around; gap:0; padding:0 0 env(safe-area-inset-bottom);
  background:var(--card-background-color,#fff); border-top:1px solid var(--divider-color); overflow:hidden; }
:host([mobile]) .tab { flex:1; display:flex; flex-direction:column; align-items:center; gap:2px; padding:8px 2px 6px; font-size:11px;
  color:var(--secondary-text-color); opacity:1; border-bottom:none; border-top:3px solid transparent; min-width:0; }
:host([mobile]) .tab ha-icon { display:block; --mdc-icon-size:22px; }
:host([mobile]) .tab.sel { color:var(--primary-color); border-top-color:var(--primary-color); }
:host([mobile]) .tab:hover { background:none; }
:host([mobile]) button { min-height:40px; }
:host([mobile]) button.icon, :host([mobile]) .chip button, :host([mobile]) .swatch { min-height:0; }
:host([mobile]) input, :host([mobile]) select { font-size:16px; padding:9px 10px; }
:host([mobile]) .zone-grid { grid-template-columns:1fr; }
:host([mobile]) .zone-card .btns button { flex:1; }
:host([mobile]) .tools .hint { display:none; }
:host([mobile]) .img-grid { grid-template-columns:repeat(auto-fill,minmax(70px,1fr)); }
:host([mobile]) .dg-scroll { max-height:60vh; }
:host([mobile]) .savebar { bottom:78px; }
:host([mobile][sheet]) .savebar { bottom:14px; }
:host([mobile]) .side-left { width:auto; }
:host([mobile]) .seg button { min-width:0; padding:8px 4px; font-size:13px; }
:host([mobile]) .savebar { flex-wrap:nowrap; padding:8px 10px; gap:8px; width:max-content; }
:host([mobile]) .savebar .msg { font-size:13px; }
:host([mobile]) .tools .zhint { display:block; font-size:12px; }
.sheet { position:fixed; inset:0; z-index:20; background:var(--primary-background-color); display:flex; flex-direction:column; }
.sheet-head { display:flex; align-items:center; gap:8px; height:56px; padding:0 8px; flex:none; box-sizing:border-box;
  background:var(--app-header-background-color, var(--primary-color)); color:var(--app-header-text-color,#fff); font-size:17px; }
.sheet-head button { color:inherit; border:none; font-size:16px; }
.sheet-head b { flex:1; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sheet-body { flex:1; overflow:auto; padding:12px 10px 110px; -webkit-overflow-scrolling:touch; }
.sheet .side-head { display:none; }
.sheet .card { margin-bottom:12px; }
@media (max-width: 760px) {
  table.rules, table.rules tbody, table.rules tr, table.rules td { display:block; width:auto; }
  table.rules tr:first-child { display:none; }
  table.rules tr { border:1px solid var(--divider-color); border-radius:10px; padding:8px 10px; margin-bottom:10px; }
  table.rules td { border:none; padding:4px 0; display:flex; align-items:center; justify-content:space-between; gap:10px; }
  table.rules td[data-label]::before { content:attr(data-label); font-size:12px; color:var(--secondary-text-color); }
}
.savebar { position:fixed; left:50%; transform:translateX(-50%); bottom:16px; z-index:30; display:none; align-items:center; gap:10px;
  background:var(--card-background-color); border:1px solid var(--divider-color); border-radius:12px; padding:10px 14px;
  box-shadow:0 4px 18px rgba(0,0,0,.25); max-width:calc(100vw - 32px); flex-wrap:wrap; }
.savebar.show { display:flex; }
.savebar .msg { font-size:14px; } .savebar .msg.err { color:var(--err); }
`;

/* ==================================================================== panel */
class SequencerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = { nodes: [], edges: [], zones: [], remotes: [] };
    this._draft = null;
    this._dirty = false;
    this._live = { zones_active: [], tracked: {}, transient: {}, ops: {}, remotes: {} };
    this._tab = "control";
    this._sel = { node: null, edge: null, zone: null, remote: null, btn: null };
    this._hl = null;
    this._rkind = null;
    this._learn = null;
    this._devTriggers = null;
    this._stateRefs = {};
    this._zoom = null;
    this._mobile = false;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    const lang = langFromHass(hass);
    if (lang !== LANG) { LANG = lang; if (!first) this._render(); }
    if (this._menu) this._menu.hass = hass;
    if (first) { this._build(); this._connect(); }
    else {
      // HA can hand us a new connection object: move the listener and subscription to it.
      if (this._readyConn && hass.connection && hass.connection !== this._readyConn) {
        this._readyConn.removeEventListener?.("ready", this._onReady); this._onReady = null;
        this._unsubP?.then((u) => u()).catch(() => {}); this._unsubP = null;
        if (this.isConnected) this._connect();
      }
      this._onHassUpdate();
    }
  }
  get hass() { return this._hass; }
  set narrow(v) { this._narrow = v; if (this._menu) this._menu.narrow = v; }
  set panel(p) { this._panel = p; }
  set route(r) { this._route = r; }

  connectedCallback() {
    if (this._onWinResize) window.addEventListener("resize", this._onWinResize);
    this._onVisible ||= () => {
      if (document.visibilityState !== "visible") return;
      if (this._reloadPending && this._autoReload()) return;
      if (this._hass && (!this._loaded || this._loadError)) this._load();
    };
    document.addEventListener("visibilitychange", this._onVisible);
    if (this._reloadPending && this._autoReload()) return;
    if (this._hass && !this._unsubP) this._connect();
  }
  disconnectedCallback() {
    if (this._onWinResize) window.removeEventListener("resize", this._onWinResize);
    if (this._onVisible) document.removeEventListener("visibilitychange", this._onVisible);
    if (this._onReady) { this._readyConn?.removeEventListener?.("ready", this._onReady); this._onReady = null; }
    clearTimeout(this._retryTimer); clearTimeout(this._connTimer); clearInterval(this._zbTimer);
    this._unsubP?.then((u) => u()).catch(() => {});
    this._unsubP = null;
    this._stopLearn();
    clearInterval(this._ticker); this._ticker = null;
  }

  /* ------------------------------------------------------------ plumbing */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${STYLE}</style>
      <div class="toolbar"><span id="menu"></span><div class="title">Sekvensstyrning</div><span class="ver" translate="no"></span><button class="tb-btn" data-act="tab" data-tab="settings" id="settings-btn"><ha-icon icon="mdi:cog-outline"></ha-icon></button></div>
      <div class="tabs" id="tabs"></div>
      <div id="main"></div>
      <div class="savebar" id="savebar"></div>
      <datalist id="entities"></datalist><datalist id="services"></datalist>`;
    this._menu = document.createElement("ha-menu-button");
    this._menu.hass = this._hass; this._menu.narrow = this._narrow;
    root.getElementById("menu").appendChild(this._menu);
    this._main = root.getElementById("main");

    root.addEventListener("click", (e) => this._onClick(e));
    root.addEventListener("input", (e) => this._onInput(e));
    root.addEventListener("change", (e) => this._onChange(e));
    root.addEventListener("pointerdown", (e) => this._onPointerDown(e));
    root.addEventListener("mouseover", (e) => this._onHover(e));
    root.addEventListener("keydown", (e) => this._onKey(e));
    root.addEventListener("value-changed", (e) => this._onPicked(e));
    this._loadPicker();
    this._ro = new ResizeObserver((entries) => {
      const w = entries[0].contentRect.width;
      const m = w > 0 && w < 760;
      requestAnimationFrame(() => {
        if (m !== this._mobile) { this._mobile = m; this.toggleAttribute("mobile", m); this._render(); }
        else this._fitDiagrams();
      });
    });
    this._ro.observe(this);
    // Height-only window changes don't resize the panel itself, so listen to the window too.
    this._onWinResize = () => { cancelAnimationFrame(this._winRaf); this._winRaf = requestAnimationFrame(() => this._fitDiagrams()); };
    window.addEventListener("resize", this._onWinResize);
    this._render();
  }

  _connect() {
    if (this._unsubP || !this._hass) return;
    const conn = this._hass.connection;
    this._unsubP = conn.subscribeMessage((ev) => this._onEvent(ev), { type: "sequencer/subscribe" });
    this._unsubP.catch(() => { this._unsubP = null; this._retryConnect(); });
    // After HA's connection comes back (tab woken up, HA restarted …): fetch everything again.
    if (!this._onReady) {
      this._onReady = () => {
        this._reconnectAt = Date.now(); this._retries = 0;
        this._unsubP?.then((u) => u()).catch(() => {}); this._unsubP = null;
        this._connect();
      };
      conn.addEventListener?.("ready", this._onReady);
      this._readyConn = conn;
    }
    this._load();
  }

  _retryConnect() {
    clearTimeout(this._connTimer);
    this._connTimer = setTimeout(() => { if (this.isConnected && !this._unsubP) this._connect(); }, 3000);
  }

  async _load() {
    if (this._loading) return;
    this._loading = true;
    clearTimeout(this._retryTimer);
    try {
      const res = await this._hass.callWS({ type: "sequencer/config" });
      this._loaded = true; this._loadError = null; this._retries = 0;
      this._config = res.config;
      this._live = res.state;
      this._safe = res.safe_mode || null;
      this._serverVersion = res.version || null;
      if (this._autoReload()) return;
      if (!this._dirty) this._resetDraft();
      this._render();
      await this._loadLangChoice();  // first, so messages below are in the right language
      this._maybeApplyStartPage(res.setup);
      this._loadConflicts();
    } catch (err) {
      // Typically the connection to HA was paused while the browser tab was in the
      // background and is being re-established: try again quietly instead of showing
      // an empty panel.
      this._loadError = errText(err);
      this._retries = (this._retries || 0) + 1;
      // Right after HA restarted, Sequencer is soon there again: ask every 2 s for two minutes (so the
      // page can reload itself to a new version at once), otherwise back off up to 30 s.
      const delay = Date.now() - (this._reconnectAt || 0) < 120000 ? 2000 : Math.min(30000, 1000 * 2 ** Math.min(this._retries - 1, 5));
      this._retryTimer = setTimeout(() => this._load(), delay);
      if (!this._loaded || this._retries > 4) this._render();
    } finally { this._loading = false; }
  }

  /** After an update and HA restart, HA runs a newer Sequencer than this (old) page: reload the page
   *  by itself – like Bildschema – unless there are unsaved changes. Never twice for the same version
   *  (no loops), and not while another page in HA is shown: then when the panel is opened again. */
  _autoReload() {
    const server = this._serverVersion;
    if (!server || newerVersion(server, VERSION) <= 0) return false;
    let done = "";
    try { done = sessionStorage.getItem("sequencer_reloaded") || ""; } catch (e) { /* private mode */ }
    if (this._dirty || done === server) return false;
    if (!this.isConnected || document.visibilityState === "hidden") { this._reloadPending = true; return false; }
    try { sessionStorage.setItem("sequencer_reloaded", server); } catch (e) { /* ignore */ }
    location.reload();
    return true;
  }

  /** Page and HA run different versions: say what to do (only when it did not reload by itself). */
  _versionBanner() {
    const server = this._serverVersion;
    if (!server || server === VERSION) return "";
    return `<div class="content" style="padding-bottom:0"><div class="card warn-card">${newerVersion(server, VERSION) > 0
      ? `<b>${T("Sequencer {0} är installerat.", esc(server))}</b><div class="row" style="margin:6px 0 0;align-items:center"><span class="hint grow">${T("Spara dina ändringar och ladda om sidan för att få den nya versionen.")}</span>
          <button class="primary" data-act="reload-page">${T("Ladda om nu")}</button></div>`
      : `<b>${T("Starta om Home Assistant för att slutföra uppdateringen.")}</b><div class="hint" style="margin-top:6px">${T("Sidan är version {0} men Home Assistant kör fortfarande {1}.", VERSION, esc(server))}</div>`}</div></div>`;
  }

  /** Shown instead of the tabs' content until the settings have been loaded. */
  _loadingView() {
    return `<div class="content"><div class="card empty">
      ${this._loadError ? `<b>${T("Ansluter till Home Assistant igen…")}</b><div class="hint" style="margin-top:6px">${T("Försöker igen automatiskt. ({0})", esc(this._loadError))}</div>
        <div class="btns" style="justify-content:center"><button data-act="reload-now">${T("Försök nu")}</button></div>` : T("Hämtar…")}
    </div></div>`;
  }

  /* -------------------------------------------- start page & sidebar */
  async _userData(key) {
    try { return (await this._hass.callWS({ type: "frontend/get_user_data", key }))?.value || null; } catch (e) { return null; }
  }
  _setUserData(key, value) { return this._hass.callWS({ type: "frontend/set_user_data", key, value }); }

  /** Sidebar panels to hide: everything at the top except Sequencer (settings, developer tools etc. stay). */
  _panelsToHide() {
    const keep = new Set([PANEL_PATH, "config", "developer-tools", "profile", "notifications"]);
    return Object.entries(this._hass.panels || {}).filter(([k, p]) => p.title && !keep.has(k)).map(([k]) => k);
  }

  /** First time the panel is opened after installation (if chosen during setup). Only once per user. */
  async _loadLangChoice() {
    if (this._langLoaded) return;
    this._langLoaded = true;
    const mine = await this._userData("sequencer");
    this._setLang(mine?.lang || null);
  }

  _setLang(choice) {
    LANG_CHOICE = choice === "sv" || choice === "en" ? choice : null;
    const lang = langFromHass(this._hass);
    const changed = lang !== LANG;
    LANG = lang;
    this.setAttribute("lang", LANG);
    if (changed) this._render();
  }

  async _saveLangChoice(choice) {
    this._setLang(choice);
    try {
      const mine = (await this._userData("sequencer")) || {};
      await this._setUserData("sequencer", { ...mine, lang: LANG_CHOICE });
    } catch (e) { this._toast(errText(e), true); }
    this._render();
  }

  async _maybeApplyStartPage(setup) {
    if (this._startChecked || !setup?.start_page) return;
    this._startChecked = true;
    const mine = await this._userData("sequencer");
    if (mine?.applied) return;
    await this._applyStartPage(true, true);
  }

  async _applyStartPage(start, hide) {
    try {
      const core = (await this._userData("core")) || {};
      const sidebar = (await this._userData("sidebar")) || {};
      const mine = (await this._userData("sequencer")) || {};
      const prev = mine.prev || { default_panel: core.default_panel ?? null, hiddenPanels: sidebar.hiddenPanels || [], panelOrder: sidebar.panelOrder || [] };
      if (start) await this._setUserData("core", { ...core, default_panel: PANEL_PATH });
      if (hide) {
        const order = [PANEL_PATH, ...(sidebar.panelOrder || []).filter((p) => p !== PANEL_PATH)];
        await this._setUserData("sidebar", { ...sidebar, hiddenPanels: [...new Set([...(sidebar.hiddenPanels || []), ...this._panelsToHide()])].filter((p) => p !== PANEL_PATH), panelOrder: order });
      }
      await this._setUserData("sequencer", { ...mine, applied: true, prev });
      this._toast(T("Sequencer är nu startsida. Övriga sidor är dolda – du kan ändra det under Inställningar (kugghjulet)."));
      if (this._tab === "settings") this._render();
    } catch (e) { this._toast(T("Kunde inte ändra sidomenyn: {0}", errText(e)), true); }
  }

  async _restoreStartPage() {
    try {
      const mine = (await this._userData("sequencer")) || {};
      const prev = mine.prev || { default_panel: null, hiddenPanels: [], panelOrder: [] };
      const core = (await this._userData("core")) || {};
      const sidebar = (await this._userData("sidebar")) || {};
      const newCore = { ...core, default_panel: prev.default_panel || undefined };
      if (!prev.default_panel) delete newCore.default_panel;
      await this._setUserData("core", newCore);
      await this._setUserData("sidebar", { ...sidebar, hiddenPanels: prev.hiddenPanels || [], panelOrder: prev.panelOrder || [] });
      await this._setUserData("sequencer", { applied: true, prev: null });
      this._toast(T("Sidomenyn är återställd."));
      this._render();
    } catch (e) { this._toast(T("Kunde inte ändra sidomenyn: {0}", errText(e)), true); }
  }

  /* ------------------------------------- automations that interfere */
  async _loadConflicts() {
    try {
      const [res, mine] = await Promise.all([this._hass.callWS({ type: "sequencer/conflicts" }), this._userData("sequencer")]);
      this._conflicts = res.conflicts || [];
      this._recommended = res.recommended || {};
      this._ignoredConflicts = new Set(mine?.ignored_conflicts || []);
    } catch (e) { this._conflicts = []; }
    if (this._tab === "control") this._render();
  }

  _conflictCard() {
    const list = (this._conflicts || []).filter((c) => c.enabled && !this._ignoredConflicts?.has(c.entity_id));
    if (!list.length) return "";
    const rows = list.map((c) => `<div class="step" data-cid="${esc(c.entity_id)}">
        <span class="t"><b>${esc(c.name)}</b> <small style="display:inline">(${c.domain === "script" ? T("skript") : T("automation")})</small>
          <small>${T("styr: {0}", esc(c.targets.join(", ")))}</small></span>
        ${c.edit_id ? `<button class="small" data-act="conflict-open" data-domain="${c.domain}" data-edit="${esc(c.edit_id)}">${T("Öppna")}</button>` : ""}
        <button class="small" data-act="conflict-ignore" title="${T("Visa inte varningen för den här igen")}">${T("Dölj")}</button></div>`).join("");
    return `<div class="card warn-card">
      <h2>⚠ ${T("Risk för konflikt mellan Automation och Sequencer!")}</h2>
      <div class="hint" style="font-size:14px">${T("De här automationerna och skripten slår på, stänger av eller ändrar utrustning som Sequencer styr. Det kan störa sekvenserna – t.ex. att något stängs av mitt i, eller att bevakningen visar fel och slår på det igen. <b>Användning av sådana automationer sker på egen risk.</b>")}</div>
      <div class="steps" style="margin-top:8px">${rows}</div>
      <div class="hint" style="margin-top:8px">${T("Sequencer behöver bara de rekommenderade automationerna (wifi, Led fel och vakthund – se Inställningar); grupper, sekvenser, fjärrkontroller och LED:er sköts här. Automationer som bara reagerar på utrustningen eller startar/stänger av en hel grupp (gruppens switch) är ofarliga och visas inte.")}</div></div>`;
  }

  _recommendedCard() {
    const rec = this._recommended || {};
    const rows = RECOMMENDED.map((r) => {
      const f = rec[r.key];
      const status = !this._recommended ? `<span class="hint">${T("Hämtar…")}</span>`
        : !f ? `<span class="badge" style="background:var(--err);color:#fff">✗ ${T("saknas")}</span>`
        : !f.ok ? `<span class="badge busy">⚠ ${T("äldre version")}</span>`
        : !f.enabled ? `<span class="badge busy">⚠ ${T("avstängd")}</span>`
        : `<span class="badge on">✓ ${T("finns")}</span>`;
      return `<div class="step" data-rec="${r.key}">
        <span class="t"><b>${T(r.title)}</b> ${status}<small>${T(r.text)}${f ? ` · ${esc(f.name)}` : ""}</small></span>
        ${f?.edit_id ? `<button class="small" data-act="conflict-open" data-domain="automation" data-edit="${esc(f.edit_id)}">${T("Öppna")}</button>` : ""}
        <button class="small" data-act="rec-copy">${T("Kopiera YAML")}</button>
        <button class="small" data-act="rec-show">${this._recShow === r.key ? T("Dölj") : T("Visa")}</button></div>
        ${this._recShow === r.key ? `<div class="step" style="display:block"><pre class="report">${esc(r.yaml)}</pre></div>` : ""}`;
    }).join("");
    return `<div class="card"><h2>${T("Rekommenderade automationer")}</h2>
      <div class="hint">${T("De här tre automationerna hör till Sequencer-lådan: wifi-knappen, fel-LED:en och vakthunden. Sequencer varnar aldrig för dem. Saknas eller är någon gammal: kopiera YAML, skapa en ny automation i HA, välj ⋮ → Redigera i YAML och klistra in.")}</div>
      <div class="steps" style="margin-top:8px">${rows}</div></div>`;
  }

  /* --------------------------------------------------------- safe mode */
  _safeBanner() {
    const s = this._safe;
    if (!s) return "";
    // Is there an update for Sequencer (Marketplace / HACS update entity)?
    const updEnt = Object.entries(this._hass.states || {}).find(([id, st]) => id.startsWith("update.") && st?.state === "on"
      && (/sequencer/i.test(id) || /sequencer|sekvens/i.test(st.attributes?.title || st.attributes?.friendly_name || "")));
    const upd = updEnt ? `v${updEnt[1].attributes?.latest_version || "?"}` : "";
    const when = s.since ? new Date(s.since * 1000).toLocaleString(LANG === "sv" ? "sv-SE" : undefined, { dateStyle: "short", timeStyle: "short" }) : "";
    return `<div class="content" style="padding-bottom:0"><div class="card safe-banner">
      <h2>⚠ ${T("Säkert läge – Sequencer har startat utan dina inställningar")}</h2>
      <p>${T("Sequencer kunde inte starta {0} gånger i rad med dina inställningar och har därför startat som efter en nyinstallation ({1}). <b>Dina inställningar är inte borttagna</b> – de är sparade som en säkerhetskopia.", s.attempts || "?", esc(when))}</p>
      <p>${T("<b>Vad betyder det?</b> Sequencer fungerar utan dina inställningar. Troligen har något i dem avslöjat en brist i programmet – eller så har inställningarna blivit skadade. Hade Sequencer inte startat ens nu, hade felet legat i själva programmet.")}</p>
      ${upd ? `<p class="update-note">⬆ ${T("<b>Det finns en uppdatering av Sequencer</b> ({0}). Den kan ha löst problemet – uppdatera och välj sedan <i>Försök igen med mina inställningar</i>.", esc(upd))}</p>`
        : `<p>${T("Kommer det en uppdatering av Sequencer kan den ha löst problemet – uppdatera och välj sedan <i>Försök igen med mina inställningar</i>.")}</p>`}
      ${s.reason ? `<p class="hint">${T("Senaste felet:")} <code>${esc(s.reason)}</code></p>` : ""}
      <div class="btns">
        <button class="primary" data-act="safe-retry">${T("Försök igen med mina inställningar")}</button>
        ${s.backup_id ? `<button data-act="backup-dl" data-id="${esc(s.backup_id)}">⬇ ${T("Ladda ned mina inställningar")}</button>` : ""}
        ${s.report_id ? `<button data-act="report-dl-id" data-id="${esc(s.report_id)}">⬇ ${T("Ladda ned felrapport")}</button>` : ""}
        <button data-act="tab" data-tab="settings">${T("Visa felrapport")}</button>
        <button data-act="safe-keep">${T("Fortsätt utan mina inställningar")}</button>
      </div>
      <div class="hint">${T("Försök igen kan krascha igen – då hamnar du här efter några försök.")}</div>
      <p class="support">✉ ${T("Behöver du hjälp? Kontakta {0} på {1} och bifoga felrapporten och inställningsfilen (ladda ned dem med knapparna ovan).", SUPPORT.name,
        `<a href="mailto:${SUPPORT.email}?subject=${encodeURIComponent(T("Sequencer i säkert läge"))}">${SUPPORT.email}</a>`)}</p>
    </div></div>`;
  }

  /* ------------------------------------------------------------- backups */
  async _loadBackups() {
    try { this._backups = (await this._hass.callWS({ type: "sequencer/backups" })).backups; }
    catch (e) { this._backups = []; }
    this._render();
  }

  _downloadJson(name, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  _settingsFile(cfg, time) {
    const d = new Date((time || Date.now() / 1000) * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    this._downloadJson(`sequencer-installningar-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`,
      { sequencer_config: cfg, version: VERSION, exported: new Date().toISOString() });
  }

  async _importFile(file) {
    try {
      const data = JSON.parse(await file.text());
      if (!(await this._ask(T("Läsa in inställningarna från filen? Dina nuvarande inställningar sparas först som en säkerhetskopia.")))) return;
      const res = await this._hass.callWS({ type: "sequencer/backups/import", config: data });
      this._config = res.config; this._live = res.state; this._resetDraft(); this._dirty = false;
      this._toast(T("Inställningarna är inlästa.")); this._backups = undefined; this._render();
    } catch (e) { this._toast(T("Kunde inte läsa in filen: {0}", errText(e)), true); }
  }

  _backupsCard() {
    if (this._backups === undefined) { this._backups = null; this._loadBackups(); }
    const ts = (t) => new Date(t * 1000).toLocaleString(LANG === "sv" ? "sv-SE" : undefined, { dateStyle: "short", timeStyle: "short" });
    const count = (b) => T("{0} utrustning · {1} grupper · {2} sekvenser · {3} fjärrar", b.nodes, b.zones, b.sequences, b.remotes);
    const rows = (this._backups || []).map((b) => `<div class="step" data-bid="${esc(b.id)}">
        ${this._renaming === b.id
          ? `<span class="t"><input data-backup-name value="${esc(b.note)}" style="width:100%"></span>
             <button class="small primary" data-act="backup-rename-save">${T("Spara")}</button><button class="small" data-act="backup-rename-cancel">${T("Avbryt")}</button>`
          : `<span class="t"><b>${ts(b.time)}</b> · ${esc(b.note)}${b.manual ? ` <span class="badge" title="${T("Gjord för hand – tas inte bort automatiskt")}">📌 ${T("sparas")}</span>` : ""}<small>${count(b)} · v${esc(b.version)}</small></span>
             <button class="small" data-act="backup-rename" title="${T("Byt namn")}">✎</button>`}
        <button class="small" data-act="backup-restore">${T("Återställ")}</button>
        <button class="small" data-act="backup-dl" data-id="${esc(b.id)}" title="${T("Ladda ned")}">⬇</button>
        <button class="icon" data-act="backup-del" title="${T("Ta bort")}">✕</button></div>`).join("");
    return `<div class="card"><h2>${T("Säkerhetskopior av inställningar")}</h2>
      <div class="hint">${T("En kopia sparas automatiskt varje gång du sparar en ändring, innan en återställning och när Sequencer går i säkert läge – de 15 senaste behålls. Kopior du gör själv sparas tills du tar bort dem.")}</div>
      <div class="row" style="margin-top:8px;align-items:flex-end"><label class="grow">${T("Namn på ny säkerhetskopia (valfritt)")}<input data-new-backup-name placeholder="${T("T.ex. Före ombyggnad av koret")}"></label>
        <button class="primary" data-act="backup-create" style="margin-bottom:2px">${T("Skapa säkerhetskopia nu")}</button></div>
      <div class="btns" style="margin-top:8px">
        <button class="small" data-act="settings-dl">⬇ ${T("Ladda ned nuvarande inställningar")}</button>
        <button class="small" data-act="settings-import">${T("Läs in från fil…")}</button>
        <input type="file" accept=".json,application/json" id="settings-file" hidden>
      </div>
      <div class="steps" style="margin-top:8px">${this._backups === null ? `<div class="step"><span class="hint">${T("Hämtar…")}</span></div>` : rows || `<div class="step"><span class="hint">${T("Inga säkerhetskopior ännu.")}</span></div>`}</div></div>`;
  }

  /* ------------------------------------------- Home Assistant backup */
  _haBackupCard() {
    const st = this._hass.states;
    const last = Object.entries(st).find(([id]) => /^sensor\..*last_successful_automatic_backup$/.test(id))?.[1];
    const next = Object.entries(st).find(([id]) => /^sensor\..*next_scheduled_automatic_backup$/.test(id))?.[1];
    const fmt = (s) => s && !["unknown", "unavailable"].includes(s.state)
      ? new Date(s.state).toLocaleString(LANG === "sv" ? "sv-SE" : undefined, { dateStyle: "short", timeStyle: "short" }) : null;
    const busy = this._haBackup === "busy";
    return `<div class="card"><h2>${T("Säkerhetskopia av hela Home Assistant")}</h2>
      <div class="hint">${T("Innehåller alla HA:s inställningar, integrationer från Marketplace (bl.a. Sequencer med dess inställningar) och – på Home Assistant OS – appar och deras data. Bra att ta innan uppdateringar eller större ändringar.")}</div>
      <p>${fmt(last) ? T("Senaste lyckade automatiska säkerhetskopia: {0}", fmt(last)) : T("Ingen automatisk säkerhetskopia hittades.")}${fmt(next) ? ` · ${T("Nästa: {0}", fmt(next))}` : ""}</p>
      <div class="btns">
        <button class="primary" data-act="ha-backup" ${busy ? "disabled" : ""}>${busy ? T("Skapar säkerhetskopia…") : T("Skapa säkerhetskopia nu")}</button>
        <button data-act="ha-backup-open">${T("Återställ / visa alla…")}</button>
      </div>
      ${this._haLocalOnly ? `<div class="warn-box" style="margin-top:8px">${T("Automatiska säkerhetskopior är inte inställda i Home Assistant, så kopian sparas bara lokalt – går enheten sönder försvinner den också. Ställ in dem en gång (plats och kryptering), så sparas kopiorna även på t.ex. en NAS eller i molnet.")}
        <div class="btns" style="margin-top:6px"><button class="small" data-act="ha-backup-settings">${T("Ställ in automatiska säkerhetskopior…")}</button></div></div>` : ""}
      <div class="hint" style="margin-top:6px">${T("Återställning görs i HA:s egen säkerhetskopiesida – där väljer du vad som ska återställas och anger krypteringsnyckeln. HA startar om efteråt.")}</div>
      <div class="hint" style="margin-top:4px">${T("<b>Har du säkerhetskopian som fil?</b> Öppna sidan och tryck på de tre prickarna <b>⋮</b> uppe till höger → <i>Ladda upp säkerhetskopia</i>.")}</div></div>`;
  }

  /** Are HA's automatic backups set up (at least one location chosen)? null = unknown. */
  async _haBackupConfigured() {
    try {
      const info = await this._hass.callWS({ type: "backup/config/info" });
      return (info?.config?.create_backup?.agent_ids || []).length > 0;
    } catch (e) { return null; }
  }

  async _haBackupNow() {
    if (!(await this._ask(T("Skapa en säkerhetskopia av hela Home Assistant nu? Det kan ta några minuter; HA fungerar som vanligt under tiden.")))) return;
    this._haBackup = "busy"; this._render();
    // call_service via the websocket directly, so a failure doesn't also pop up HA's own error message.
    const call = (domain, service, data = {}) => this._hass.callWS({ type: "call_service", domain, service, service_data: data });
    const has = (d, s) => !!this._hass.services?.[d]?.[s];
    const configured = await this._haBackupConfigured();
    let done = false; let local = false; let lastErr = null;
    if (configured !== false && has("backup", "create_automatic")) {
      try { await call("backup", "create_automatic"); done = true; } catch (e) { lastErr = e; }
    }
    if (!done) {
      // Automatic backups not set up: make a plain local backup instead.
      for (const [d, s, data] of [["hassio", "backup_full", { name: `Sequencer ${new Date().toLocaleString("sv-SE")}` }], ["backup", "create", {}]]) {
        if (!has(d, s)) continue;
        try { await call(d, s, data); done = true; local = true; break; } catch (e) { lastErr = e; }
      }
    }
    this._haBackup = null;
    this._haLocalOnly = local;
    if (done) this._toast(local ? T("En lokal säkerhetskopia skapas. Automatiska säkerhetskopior är inte inställda i HA, så den sparas bara på den här enheten.")
                                : T("Säkerhetskopian är startad. Du ser den under Återställ / visa alla när den är klar."));
    else this._toast(T("Kunde inte skapa säkerhetskopian: {0}", errText(lastErr)), true);
    this._render();
  }

  /* ------------------------------------------------------ debug reports */
  async _loadReports() {
    try { this._reports = (await this._hass.callWS({ type: "sequencer/reports" })).reports; }
    catch (e) { this._reports = []; this._toast(errText(e), true); }
    this._render();
  }

  _reportText(r) {
    const ts = (t) => new Date(t * 1000).toLocaleString(LANG === "sv" ? "sv-SE" : undefined);
    const lines = [`Sequencer – ${T("felrapport")}`, `${T("Orsak")}: ${r.reason}`, `${T("Tid")}: ${ts(r.time)}`,
      ...((r.count || 1) > 1 ? [`${T("Har hänt {0} gånger")}: ${(r.times || []).map(ts).join(", ")}`.replace("{0}", r.count)] : []),
      `Sequencer ${r.version} · Home Assistant ${r.ha_version} · ${r.language}`, `${T("Källa")}: ${({ setup: T("start"), exception: T("oväntat fel"), service: T("tjänst/automation"), manual: T("för hand") })[r.source] || r.source}`, ""];
    if (r.traceback) lines.push(`== Traceback ==`, r.traceback, "");
    if (r.state?.setup_text) lines.push(`== ${T("Uppsättning")} ==`, r.state.setup_text, "");
    lines.push(`== ${T("Händelser")} (${r.journal.length}) ==`);
    for (const e of r.journal) lines.push(`${ts(e.t)}  ${(e.kind || "").padEnd(8)} ${e.msg}`);
    lines.push("", `== ${T("Sequencers logg, även debug")} (${r.log.length}) ==`);
    for (const e of r.log) { lines.push(`${ts(e.t)}  ${e.level.padEnd(8)} ${e.logger}: ${e.msg}`); if (e.exc) lines.push(e.exc); }
    const other = r.other_log || [];
    lines.push("", `== ${T("Andra integrationer – varningar och fel som rör uppsättningen")} (${other.length}) ==`);
    for (const e of other) { lines.push(`${ts(e.t)}  ${e.level.padEnd(8)} ${e.logger}: ${e.msg}`); if (e.exc) lines.push(e.exc); }
    if (r.system && Object.keys(r.system).length) {
      lines.push("", `== ${T("System")} ==`);
      for (const [k, v] of Object.entries(r.system)) lines.push(`${k}: ${v}`);
    }
    const { setup_text, ...raw } = r.state || {};
    lines.push("", `== ${T("Status och konfiguration (rådata)")} ==`, JSON.stringify(raw, null, 2));
    return lines.join("\n");
  }

  async _openReport(id) {
    if (this._reportOpen?.id === id) { this._reportOpen = null; this._render(); return; }
    try { this._reportOpen = await this._hass.callWS({ type: "sequencer/reports/get", id }); }
    catch (e) { this._toast(errText(e), true); }
    this._render();
  }

  async _downloadReport(r) {
    const d = new Date(r.time * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    const base = `sequencer-rapport-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    const blob = await makeZip([[`${base}.txt`, this._reportText(r)], [`${base}.json`, JSON.stringify(r, null, 1)]]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${base}.zip`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  _reportsCard() {
    if (this._reports === undefined) { this._reports = null; this._loadReports(); }
    const list = this._reports || [];
    const ts = (t) => new Date(t * 1000).toLocaleString(LANG === "sv" ? "sv-SE" : undefined, { dateStyle: "short", timeStyle: "short" });
    const src = { setup: T("start"), exception: T("oväntat fel"), service: T("tjänst/automation"), manual: T("för hand"), safe: T("säkert läge") };
    const rows = list.map((r) => `<div class="step" data-rid="${esc(r.id)}">
        <span class="t"><b>${esc(r.reason)}</b><small>${ts(r.time)} · ${esc(src[r.source] || r.source)} · v${esc(r.version)}${(r.count || 1) > 1 ? ` · <b>${T("{0} gånger, senast {1}", r.count, ts(r.last_time))}</b>` : ""}</small></span>
        <button class="small ${this._reportOpen?.id === r.id ? "primary" : ""}" data-act="report-open">${this._reportOpen?.id === r.id ? T("Dölj") : T("Visa")}</button>
        <button class="small" data-act="report-dl-row" title="${T("Ladda ned (.zip)")}">⬇ .zip</button>
        <button class="icon" data-act="report-del" title="${T("Ta bort")}">✕</button></div>
      ${this._reportOpen?.id === r.id ? `<div class="step" style="display:block"><div class="btns" style="margin:0 0 6px"><button class="small" data-act="report-dl">${T("Ladda ned (.zip)")}</button><button class="small" data-act="report-copy">${T("Kopiera")}</button></div>
        <pre class="report">${esc(this._reportText(this._reportOpen))}</pre></div>` : ""}`).join("");
    return `<div class="card"><h2>${T("Felrapporter")}</h2>
      <div class="hint">${T("Skapas automatiskt när Sequencer inte kan starta eller får ett oväntat fel, och när en automation anropar tjänsten sequencer.create_report. Händer samma sak igen räknas det på samma rapport i stället för en ny. Allt i en fil: uppsättning, händelser, Sequencers logg (även debug), relevanta varningar och fel från andra integrationer, system och status – lösenord tas bort.")}</div>
      <div class="steps" style="margin-top:8px">${this._reports === null ? `<div class="step"><span class="hint">${T("Hämtar…")}</span></div>` : rows || `<div class="step"><span class="hint">${T("Inga rapporter.")}</span></div>`}</div>
      <div class="btns"><button class="small" data-act="report-new">${T("Skapa rapport nu")}</button>${list.length ? `<span style="flex:1"></span><button class="small danger" data-act="report-del-all">${T("Ta bort alla")}</button>` : ""}</div></div>`;
  }

  /* ------------------------------------------------- Zigbee devices (ZHA) */
  _nav(path) { history.pushState(null, "", path); window.dispatchEvent(new CustomEvent("location-changed")); }

  /** Our own dialog instead of confirm(): real buttons, also in the mobile app.
   *  buttons: [[value, label, class], …]; resolves with the value (cancel/backdrop/Esc → `cancel`). */
  _ask(text, { ok, danger = false, buttons, cancel = false, html = false } = {}) {
    const list = buttons || [[true, ok || T("OK"), danger ? "danger" : "primary"], [false, T("Avbryt"), ""]];
    return new Promise((resolve) => {
      this._dlgClose?.(cancel);
      const wrap = document.createElement("div");
      wrap.className = "dlg-wrap";
      wrap.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><div class="dlg-text">${html ? text : esc(text)}</div>
        <div class="dlg-btns">${list.map(([, l, c], i) => `<button class="${c || ""}" data-dlg="${i}">${esc(l)}</button>`).join("")}</div></div>`;
      const done = (v) => { wrap.remove(); document.removeEventListener("keydown", onKey, true); this._dlgClose = null; resolve(v); };
      // While open, keys belong to the dialog (e.g. Delete must not delete a selected box behind it).
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); done(cancel); } else if (!["Tab", "Enter", " "].includes(e.key)) e.stopPropagation(); };
      wrap.addEventListener("click", (e) => {
        e.stopPropagation();
        const b = e.target.closest("[data-dlg]");
        if (b) done(list[Number(b.dataset.dlg)][0]); else if (e.target === wrap) done(cancel);
      });
      document.addEventListener("keydown", onKey, true);
      this._dlgClose = done;
      this.shadowRoot.appendChild(wrap);
      wrap.querySelector(".dlg-btns button")?.focus();
    });
  }

  _zhaDevices() {
    return Object.values(this._hass.devices || {}).filter((d) => (d.identifiers || []).some((i) => i[0] === "zha"));
  }
  _zhaIeee(dv) { return (dv?.identifiers || []).find((i) => i[0] === "zha")?.[1] || null; }
  _devName(dv) { return dv?.name_by_user || dv?.name || dv?.model || T("Okänd enhet"); }

  /** Controllable, non-config entities of a device – what Sequencer can switch. */
  _deviceEntities(devId) {
    const ok = ["switch", "light", "media_player", "fan", "cover", "climate", "remote"];
    return Object.values(this._hass.entities || {})
      .filter((e) => e.device_id === devId && !e.entity_category && !e.hidden && ok.includes(e.entity_id.split(".")[0]))
      .map((e) => e.entity_id);
  }
  _deviceEntityCount(devId) { return Object.values(this._hass.entities || {}).filter((e) => e.device_id === devId).length; }

  /** ZHA devices that obj refers to – by entity id, device id or IEEE address. */
  _zhaIn(obj) {
    const s = JSON.stringify(obj || {});
    const out = [];
    for (const dv of this._zhaDevices()) {
      const ieee = this._zhaIeee(dv);
      const ents = Object.values(this._hass.entities || {}).filter((e) => e.device_id === dv.id).map((e) => e.entity_id);
      if (s.includes(`"${dv.id}"`) || (ieee && s.includes(`"${ieee}"`)) || ents.some((e) => s.includes(`"${e}"`))) out.push({ id: dv.id, ieee, name: this._devName(dv), ents });
    }
    return out;
  }

  /** The draft without one node/remote – to see whether a device is still used elsewhere. */
  _draftWithout(obj) {
    const d = this._draft;
    return { nodes: d.nodes.filter((x) => x !== obj), zones: d.zones, remotes: (d.remotes || []).filter((x) => x !== obj) };
  }

  /** Deleting equipment or a remote: also take its Zigbee device(s) out of the network, or keep them?
   *  Returns false = cancelled. The device is removed from Zigbee when the change is saved. */
  async _askDeleteWithDevices(obj, label) {
    const rest = this._zhaIn(this._draftWithout(obj));
    const own = this._zhaIn(obj).filter((dv) => !rest.some((x) => x.id === dv.id));
    if (!own.length) return await this._ask(T("Ta bort \"{0}\"?", label), { ok: T("Ta bort"), danger: true });
    const names = own.map((dv) => dv.name).join(", ");
    const v = await this._ask(`${T("Ta bort \"{0}\"?", esc(label))}<br><br>${T("Den använder Zigbee-enheten <b>{0}</b>. Ska den tas bort från Zigbee-nätet också, eller behållas så att du kan använda den till något annat?", esc(names))}`,
      { html: true, cancel: null, buttons: [["both", T("Ta bort båda"), "danger"], ["keep", T("Ta bort, behåll {0}", names), ""], [null, T("Avbryt"), ""]] });
    if (!v) return false;
    if (v === "both") { (this._zbPending ||= []).push(...own); this._toast(T("{0} tas bort från Zigbee-nätet när du sparar.", names)); }
    return true;
  }

  /** After a successful save: take devices the user chose to delete out of the Zigbee network. */
  async _zbRemovePending(list) {
    const done = [];
    for (const dv of list || []) {
      try { await this._hass.callWS({ type: "call_service", domain: "zha", service: "remove", service_data: { ieee: dv.ieee } }); done.push(dv.name); }
      catch (e) { this._toast(T("Kunde inte ta bort {0} från Zigbee: {1}", dv.name, errText(e)), true); }
    }
    if (done.length) {
      this._zbRemoved = done.join(", "); this._zbList = undefined;
      await this._ask(T("<b>{0}</b> är borttagen. Ska den paras igen, här eller i ett annat system? <b>Nollställ den först</b> (fabriksåterställning) – annars tror den att den fortfarande hör till det gamla nätet och vill inte ansluta. Hur det görs står i dess manual, ofta: håll inne knappen 5–10 sekunder tills den blinkar, eller slå av och på strömmen 5–6 gånger.", esc(this._zbRemoved)),
        { html: true, buttons: [[true, T("OK"), "primary"]] });
      this._zbRemoved = null;
    }
  }

  /* Pairing – one shared piece for the equipment, the remote and Settings → Devices.
   * target: "node:<id>" | "remote:<id>" | "settings". The network stays open until the time is up or the user
   * stops; every device that joins gets a clear "paired" box asking what it is for (nothing is linked by
   * itself) and an ✕ that takes it out of the Zigbee network again. */
  async _zbStart(target, replace = []) {
    const secs = 180;
    this._zb = { until: Date.now() + secs * 1000, before: new Set(this._zhaDevices().map((d) => d.id)), found: [], target, replace, done: {} };
    try {
      await this._hass.callWS({ type: "call_service", domain: "zha", service: "permit", service_data: { duration: secs } });
    } catch (e) { this._zb = null; this._toast(T("Kunde inte öppna Zigbee-nätet: {0}", errText(e)), true); this._render(); return; }
    clearInterval(this._zbTimer);
    this._zbTimer = setInterval(() => this._zbTick(), 1000);
    this._render();
  }

  _zbTick() {
    const z = this._zb;
    if (!z || !this.isConnected) { clearInterval(this._zbTimer); return; }
    const fresh = this._zhaDevices().filter((d) => !z.before.has(d.id) && !z.found.includes(d.id)).map((d) => d.id);
    if (fresh.length) { z.found.push(...fresh); this._zbList = undefined; }
    const sig = z.found.map((id) => `${id}:${this._deviceEntityCount(id)}:${this._deviceEntities(id).length}`).join("|");
    const left = Math.max(0, Math.round((z.until - Date.now()) / 1000));
    if (sig !== z.sig || (left === 0) !== z.ended) { z.sig = sig; z.ended = left === 0; this._render(); }
    else { const el = this._main?.querySelector("[data-zb-left]"); if (el) el.textContent = this._zbLeftText(left); }
    const allRead = z.found.every((id) => this._deviceEntityCount(id) || !this._hass.devices?.[id]);
    if (left === 0 && (allRead || Date.now() - z.until > 5 * 60000)) clearInterval(this._zbTimer);
  }

  _zbLeftText(left) { return T("Söker… {0}", `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`); }

  async _zbStop() {
    clearInterval(this._zbTimer);
    if (this._zb && this._zb.until > Date.now()) {
      try { await this._hass.callWS({ type: "call_service", domain: "zha", service: "permit", service_data: { duration: 0 } }); } catch (e) { /* closes by itself anyway */ }
    }
    this._zb = null;
    this._render();
  }

  /** A remote rather than something to switch? (Sequencer's own remote has LED switches, so ask by model first.) */
  _zbIsRemote(dv) {
    if (/seq-remote/i.test(`${dv.model || ""} ${dv.name || ""}`)) return true;
    return !this._deviceEntities(dv.id).length && /remote|switch|button|dimmer|fjärr|knapp|e17\d\d|e2\d\d\d|rodret|styrbar|tradfri on.off/i.test(`${dv.model || ""} ${dv.name || ""}`);
  }

  /** What to do with a newly joined device (button data-do). */
  async _zbDo(devId, what) {
    const z = this._zb; const dv = this._hass.devices?.[devId]; const d = this._draft;
    if (!z || !dv) return;
    const name = this._devName(dv);
    const ents = this._deviceEntities(devId).filter((e) => !this._entityTaken(e, "node", null));
    if (what === "link") {  // connect to the equipment the pairing was started from
      const n = this._node(z.target.split(":")[1]); if (!n || !ents.length) return;
      const olds = (n.entities || []).filter((e) => z.replace.includes(e));
      n.entities = [...(n.entities || []).filter((e) => !z.replace.includes(e)), ...ents.filter((e) => !(n.entities || []).includes(e))];
      if (!n.name) n.name = name;
      if (!n.image || n.image === "generic") n.image = guessImage({ entity_id: `${dv.model || ""} ${(ents[0] || "").split(".")[1] || ""}`, name: n.name, domain: ents[0].split(".")[0] });
      // One old switch → one new: move every other reference too (wait conditions, moments, LEDs …).
      if (olds.length === 1 && ents.length === 1) {
        const re = new RegExp(`"${olds[0].replace(/\./g, "\\.")}"`, "g");
        for (const k of ["nodes", "zones", "remotes"]) d[k] = JSON.parse(JSON.stringify(d[k]).replace(re, JSON.stringify(ents[0])));
      } else if (olds.length) z.checkRefs = olds;
      z.done[devId] = T("Kopplad till {0}. Spara när du är klar.", n.name || T("utrustningen"));
      this._markDirty(); this._render(); return;
    }
    if (what === "node-new") {  // new equipment with the device's switches/lights
      const n = { id: uid(), name, image: guessImage({ entity_id: `${dv.model || ""} ${(ents[0] || "").split(".")[1] || ""}`, name, domain: (ents[0] || "").split(".")[0] }), entities: ents,
        on: { action: "turn_on", _dataText: "" }, off: { action: "turn_off", _dataText: "" }, delay_on: 2, delay_off: 1, rank: "normal", wait_on: null, wait_off: null, ...this._freeSpot() };
      d.nodes.push(n); this._markDirty(); this._zb = null;
      this._tab = "flow"; this._sub = null; this._sel.node = n.id; this._sel.edge = null; this._render(); window.scrollTo(0, 0); return;
    }
    if (what === "remote-use") {  // the remote whose page the pairing was started from
      const r = (d.remotes || []).find((x) => x.id === z.target.split(":")[1]); if (!r) return;
      if (!r.name) r.name = name;
      z.done[devId] = T("Parad. Lägg nu till knappar nedan: klicka på en knapp här och tryck sedan på fjärrkontrollen.");
      this._markDirty(); this._render(); return;
    }
    if (what === "remote-new") {
      const r = { id: uid(), name, enabled: true, target: d.zones[0]?.id || ALL, buttons: [] };
      d.remotes.push(r); this._markDirty(); this._zb = null;
      this._tab = "remotes"; this._sel.remote = r.id; this._sel.btn = null; this._rkind = null; this._devTriggers = null; this._render(); window.scrollTo(0, 0); return;
    }
    if (what === "remove") {
      if (!(await this._ask(T("Ta bort {0} från Zigbee-nätet och Home Assistant?", name), { ok: T("Ta bort"), danger: true }))) return;
      try { await this._hass.callWS({ type: "call_service", domain: "zha", service: "remove", service_data: { ieee: this._zhaIeee(dv) } }); }
      catch (e) { this._toast(T("Kunde inte ta bort enheten: {0}", errText(e)), true); return; }
      z.found = z.found.filter((x) => x !== devId); this._zbList = undefined; this._render();
      await this._ask(T("<b>{0}</b> är borttagen. Ska den paras igen, här eller i ett annat system? <b>Nollställ den först</b> (fabriksåterställning) – annars tror den att den fortfarande hör till det gamla nätet och vill inte ansluta. Hur det görs står i dess manual, ofta: håll inne knappen 5–10 sekunder tills den blinkar, eller slå av och på strömmen 5–6 gånger.", esc(name)),
        { html: true, buttons: [[true, T("OK"), "primary"]] });
    }
  }

  /** One newly joined device: a clear "paired" box with the questions that fit where pairing was started. */
  _zbFoundHtml(devId) {
    const z = this._zb; const dv = this._hass.devices?.[devId];
    if (!dv) return "";
    const name = this._devName(dv);
    const head = `<div class="row-between" style="flex-wrap:nowrap;align-items:flex-start"><div><b>${T("✓ Parad: {0}", esc(name))}</b><div class="hint">${esc([dv.manufacturer, dv.model].filter(Boolean).join(" · "))}</div></div>
      <button class="icon" data-act="zb-do" data-do="remove" data-dev="${esc(devId)}" title="${T("Ta bort från Zigbee")}">✕</button></div>`;
    if (z.done[devId]) return `<div class="ok-box" style="font-size:14px">${head}<div style="margin-top:4px">${esc(z.done[devId])}</div>${z.checkRefs && z.target.startsWith("node:") ? `<div class="hint">${T("Kontrollera villkor och moment som pekade på den gamla enheten ({0}).", esc(z.checkRefs.join(", ")))}</div>` : ""}</div>`;
    if (!this._deviceEntityCount(devId)) return `<div class="ok-box" style="font-size:14px">${head}<div style="margin-top:4px">${T("Home Assistant läser in enheten – vänta några sekunder …")}</div></div>`;
    const [kind, id] = z.target.split(":");
    const ents = this._deviceEntities(devId);
    const remote = this._zbIsRemote(dv);
    const node = kind === "node" ? this._node(id) : null;
    const btn = (what, label, cls = "") => `<button class="small ${cls}" data-act="zb-do" data-do="${what}" data-dev="${esc(devId)}">${label}</button>`;
    const opts = [];
    let q;
    if (kind === "node" && ents.length && !remote) { q = T("Ska den slå på och av {0}?", `<b>${esc(node?.name || T("utrustningen"))}</b>`); opts.push(btn("link", T("Ja, koppla till {0}", esc(node?.name || T("utrustningen"))), "primary")); }
    else if (kind === "remote") { q = remote || !ents.length ? T("Är det fjärrkontrollen för {0}?", `<b>${esc((this._draft.remotes || []).find((x) => x.id === id)?.name || T("den här fjärrkontrollen"))}</b>`) : T("Det här ser ut att vara ett uttag eller en lampa, inte en fjärrkontroll."); if (remote || !ents.length) opts.push(btn("remote-use", T("Ja, använd den här"), "primary")); }
    else q = T("Vad ska den användas till?");
    if (kind === "node" && remote) q = T("Det här ser ut att vara en fjärrkontroll, inte ett uttag eller en lampa.");
    if (kind === "node" && !ents.length && !remote) q = T("Den har inget som Sequencer kan slå på och av.");
    if (ents.length && !remote && kind !== "node") opts.push(btn("node-new", T("Ny utrustning"), kind === "settings" ? "primary" : ""));
    if ((remote || !ents.length) && kind !== "remote") opts.push(btn("remote-new", T("Ny fjärrkontroll"), kind === "settings" && remote ? "primary" : ""));
    return `<div class="ok-box" style="font-size:14px">${head}<div style="margin-top:6px">${q}</div>${opts.length ? `<div class="btns" style="margin-top:6px">${opts.join("")}</div>` : ""}</div>`;
  }

  /** The pair button – or, while pairing from here, the status and the new device(s). */
  _zbPairUI(target, label) {
    if (!this._hass.services?.zha?.permit) return "";
    const z = this._zb?.target === target ? this._zb : null;
    if (!z) return `<div class="btns" style="margin-top:0"><button class="small primary" data-act="zb-pair" data-target="${esc(target)}">${label}</button></div>`;
    const left = Math.max(0, Math.round((z.until - Date.now()) / 1000));
    const found = z.found.map((id) => this._zbFoundHtml(id)).join("");
    const searching = left > 0 ? `<div class="sub-card" style="margin:6px 0"><b data-zb-left>${this._zbLeftText(left)}</b>
        <div class="hint" style="margin-top:4px">${target.startsWith("remote") ? T("Sätt fjärrkontrollen i parningsläge nu (se dess manual – ofta håll inne en knapp tills den blinkar).")
          : T("Sätt enheten i parningsläge nu (se dess manual – ofta håll inne knappen tills den blinkar, eller slå av och på strömmen några gånger).")} ${T("Har den varit parad förut? Nollställ den först.")}</div>
        <div class="btns" style="margin-top:6px"><button class="small" data-act="zb-stop">${T("Sluta söka")}</button></div></div>`
      : !z.found.length ? `<div class="sub-card" style="margin:6px 0"><div class="hint">${T("Ingen ny enhet hittades. Kontrollera att den är i parningsläge och nära, och sök igen. Har den varit parad förut (här eller någon annanstans)? Nollställ den först.")}</div>
        <div class="btns" style="margin-top:6px"><button class="small primary" data-act="zb-again">${T("Sök igen")}</button><button class="small" data-act="zb-stop">${T("Stäng")}</button></div></div>`
      : `<div class="btns" style="margin:6px 0"><button class="small" data-act="zb-again">${T("Para en till")}</button><button class="small" data-act="zb-stop">${T("Klar")}</button></div>`;
    return searching + found;  // the search (or "pair another / done") stays on top, new devices below
  }

  /** "What switches it on and off?" – top of the equipment panel. */
  _nodeDeviceBox(n) {
    const zha = !!this._hass.services?.zha?.permit;
    const own = zha ? this._zhaIn({ entities: n.entities || [] }) : [];
    const busy = this._zb?.target === `node:${n.id}`;
    const zigbee = !zha ? "" : busy || !own.length ? this._zbPairUI(`node:${n.id}`, T("Para nytt uttag eller ny lampa (Zigbee)"))
      : `<div class="btns" style="margin-top:0"><button class="small" data-act="node-replace">${T("Byt enhet")}</button><span class="hint" style="align-self:center">${T("Nu: {0}", esc(own.map((d) => d.name).join(", ")))}</span></div>`;
    return `<div class="lbl">${T("Vad slår på och av den?")}</div>${zigbee}${this._plejdNodeLine()}
      <div class="hint" style="margin-top:4px">${T("Finns den redan i Home Assistant? Välj den under Entiteter eller tryck Lyssna. Dator eller DMX? Välj under Påslag.")}</div>`;
  }

  /** Plejd on the equipment: connect right here the first time (same setup as under Settings). */
  _plejdNodeLine() {
    if (this._plejd === undefined) { this._plejd = null; this._plejdLoad(); }
    const P = this._plejd;
    if (!P) return "";
    if (!P.installed) return `<div class="hint" style="margin-top:6px">${T("Plejd-lampa? Installera integrationen Plejd BLE (hass-plejd) från HACS och starta om Home Assistant – sedan ansluter du den här.")}</div>`;
    if (P.entries.length) return `<div class="hint" style="margin-top:6px">${T("Plejd-lampor väljer du under Entiteter nedan.")}</div>`;
    return `<div style="margin-top:6px">${!P.bt ? `<div class="warn-box">${T("Ingen Bluetooth hittades i Home Assistant. Plejd behöver en Bluetooth-adapter (eller en Bluetooth-proxy) nära lamporna.")}</div>` : ""}
      ${this._cf ? this._cfForm() : `<div class="btns" style="margin-top:0"><button class="small" data-act="cf-start">${T("Anslut Plejd")}</button>${P.flow ? `<span class="hint" style="align-self:center">${T("Home Assistant har hittat ditt Plejd-nät.")}</span>` : ""}</div>`}</div>`;
  }

  async _nodeReplace(n) {
    const own = this._zhaIn({ entities: n.entities || [] });
    if (!own.length) { this._zbStart(`node:${n.id}`); return; }
    const names = own.map((d) => d.name).join(", ");
    // Only another piece of equipment or a remote *using* the device keeps it; conditions that
    // merely watch it (e.g. "wait until Mixer is on") are moved to the new device when it is linked.
    const d = this._draft;
    const rest = this._zhaIn({ nodes: d.nodes.filter((x) => x !== n).map((x) => ({ entities: x.entities || [] })), remotes: d.remotes || [] });
    const shared = own.some((dv) => rest.some((x) => x.id === dv.id));
    const v = await this._ask(`${T("Byt {0} på {1}? Den nya enheten ersätter den gamla när den har parats.", `<b>${esc(names)}</b>`, `<b>${esc(n.name || T("utrustningen"))}</b>`)}${shared ? `<br><br>${T("Den gamla används även på annat håll i Sequencer och behålls därför.")}` : `<br><br>${T("Vad ska hända med den gamla?")}`}`,
      { html: true, cancel: null, buttons: shared ? [["keep", T("Para ny"), "primary"], [null, T("Avbryt"), ""]]
        : [["rm", T("Ta bort den gamla från Zigbee"), "primary"], ["keep", T("Behåll den gamla"), ""], [null, T("Avbryt"), ""]] });
    if (!v) return;
    if (v === "rm") { (this._zbPending ||= []).push(...own); }
    this._zbStart(`node:${n.id}`, own.flatMap((d) => d.ents));
  }

  async _zbLoadList() {
    try {
      const all = await this._hass.callWS({ type: "zha/devices" });
      this._zbList = all.filter((x) => x.device_type !== "Coordinator" && !/zbt|skyconnect|coordinator|sonoff zigbee 3\.0|conbee|zigstar/i.test(`${x.model || ""} ${x.name || ""}`))
        .sort((a, b) => (a.user_given_name || a.name || "").localeCompare(b.user_given_name || b.name || ""));
    } catch (e) { this._zbList = []; this._toast(T("Kunde inte hämta Zigbee-enheterna: {0}", errText(e)), true); }
    this._render();
  }

  /** Where Sequencer uses a device (list in Settings). */
  _zbUsage(x) {
    const d = this._draft; if (!d) return { nodes: [], other: [], ents: [] };
    const hitDev = (obj) => this._zhaIn(obj).some((dv) => dv.ieee === x.ieee);
    const ents = Object.values(this._hass.entities || {}).filter((e) => e.device_id === x.device_reg_id).map((e) => e.entity_id);
    const nodes = d.nodes.filter((n) => hitDev({ entities: n.entities || [] }));
    const other = [...d.zones.filter((z) => hitDev({ ...z, nodes: [], custom: null })).map((z) => z.name), ...(d.remotes || []).filter(hitDev).map((r) => r.name || T("Fjärrkontroll"))];
    return { nodes, other, ents };
  }

  async _zbRemoveClick(ieee) {
    const x = (this._zbList || []).find((d) => d.ieee === ieee); if (!x) return;
    const name = x.user_given_name || x.name;
    const u = this._zbUsage(x);
    const used = [...u.nodes.map((n) => n.name), ...u.other];
    let v;
    if (used.length) {
      v = await this._ask(`${T("{0} används i Sequencer av: {1}.", `<b>${esc(name)}</b>`, esc(used.join(", ")))}<br><br>${u.nodes.length
        ? T("Ska du byta till en annan enhet på {0} (t.ex. om den här gått sönder), eller bara ta bort den?", `<b>${esc(u.nodes[0].name)}</b>`) : T("Det slutar fungera där om du tar bort enheten.")}`,
        { html: true, cancel: null, buttons: [...(u.nodes.length ? [["replace", T("Byt enhet på {0}…", u.nodes[0].name), "primary"]] : []), ["remove", T("Ta bort enheten"), "danger"], [null, T("Avbryt"), ""]] });
    } else v = (await this._ask(T("Ta bort {0} från Zigbee-nätet och Home Assistant?", name), { ok: T("Ta bort"), danger: true })) ? "remove" : null;
    if (!v) return;
    if (v === "replace") {
      const n = u.nodes[0];
      this._tab = "flow"; this._sub = null; this._sel.node = n.id; this._sel.edge = null;
      this._render(); window.scrollTo(0, 0);
      this._nodeReplace(n);
      return;
    }
    try { await this._hass.callWS({ type: "call_service", domain: "zha", service: "remove", service_data: { ieee: x.ieee } }); }
    catch (e) { this._toast(T("Kunde inte ta bort enheten: {0}", errText(e)), true); return; }
    this._zbList = (this._zbList || []).filter((d) => d.ieee !== x.ieee);
    setTimeout(() => { this._zbList = undefined; if (this._tab === "settings") this._render(); }, 3000);
    if (u.nodes.length) {
      for (const n of u.nodes) n.entities = (n.entities || []).filter((e) => !u.ents.includes(e));
      this._markDirty();
      this._toast(T("{0} finns kvar i Sequencer utan enhet – spara när du är klar.", u.nodes.map((n) => n.name).join(", ")));
    }
    this._render();
    await this._ask(T("<b>{0}</b> är borttagen. Ska den paras igen, här eller i ett annat system? <b>Nollställ den först</b> (fabriksåterställning) – annars tror den att den fortfarande hör till det gamla nätet och vill inte ansluta. Hur det görs står i dess manual, ofta: håll inne knappen 5–10 sekunder tills den blinkar, eller slå av och på strömmen 5–6 gånger.", esc(name)),
      { html: true, buttons: [[true, T("OK"), "primary"]] });
  }

  async _zbRenameSave() {
    const r = this._zbRename; const x = (this._zbList || []).find((d) => d.ieee === r?.ieee);
    if (!x) { this._zbRename = null; this._render(); return; }
    const name = String(r.value || "").trim();
    const nb = name && name !== x.name ? name : null;
    try {
      await this._hass.callWS({ type: "config/device_registry/update", device_id: x.device_reg_id, name_by_user: nb });
      x.user_given_name = nb;
      this._zbRename = null;
    } catch (e) { this._toast(T("Kunde inte byta namn: {0}", errText(e)), true); }
    this._render();
  }

  _zbListSection() {
    if (this._zbList === undefined) { this._zbList = null; this._zbLoadList(); }
    const rows = (this._zbList || []).map((x) => {
      const u = this._zbUsage(x);
      const used = [...u.nodes.map((n) => n.name), ...u.other];
      const name = x.user_given_name || x.name;
      if (this._zbRename?.ieee === x.ieee) return `<div class="step" data-zbieee="${esc(x.ieee)}"><span class="t"><input data-zbname value="${esc(this._zbRename.value)}" style="width:100%" placeholder="${esc(x.name || "")}"></span>
        <button class="small primary" data-act="zb-rename-save">${T("Spara")}</button><button class="small" data-act="zb-rename-cancel">${T("Avbryt")}</button></div>`;
      return `<div class="step" data-zbieee="${esc(x.ieee)}" data-dev="${esc(x.device_reg_id || "")}"><span class="t"><b>${esc(name)}</b><small>${esc([x.manufacturer, x.model].filter(Boolean).join(" · "))}${x.available === false ? ` · <b>${T("offline")}</b>` : ""}${used.length ? ` · ${T("i Sequencer: {0}", esc(used.join(", ")))}` : ""}</small></span>
        ${x.device_reg_id ? `<button class="small" data-act="zb-rename" title="${T("Byt namn")}">✎</button><button class="small" data-act="dev-open">${T("Öppna")}</button>` : ""}
        <button class="icon" data-act="zb-rm" title="${T("Ta bort")}">✕</button></div>`;
    }).join("");
    return `<div class="steps" style="margin-top:6px">${this._zbList === null ? `<div class="step"><span class="hint">${T("Hämtar…")}</span></div>` : rows || `<div class="step"><span class="hint">${T("Inga parade enheter.")}</span></div>`}</div>`;
  }

  _zigbeeSection() {
    if (!this._hass.services?.zha?.permit) {
      return `<h3>Zigbee</h3><div class="hint">${T("Zigbee (ZHA) är inte inställt. Koppla in en Zigbee-adapter (t.ex. Home Assistant Connect ZBT-2) och lägg till integrationen Zigbee Home Automation.")}</div>
        <div class="btns" style="margin-top:6px"><button class="small" data-act="zb-setup">${T("Lägg till Zigbee-integrationen…")}</button></div>
        <div class="hint" style="margin-top:4px">${T("Använder du Zigbee2MQTT parar du enheter på dess egen sida.")}</div>`;
    }
    return `<div class="row-between"><h3 style="margin:0">${T("Parade Zigbee-enheter")}</h3><button class="small" data-act="zb-all">${T("Alla Zigbee-enheter…")}</button></div>
      <div class="hint" style="margin:4px 0 8px">${T("Nya uttag och lampor kan du också para direkt på utrustningen, och fjärrkontroller på fjärrkontrollens sida. ✎ byter namn, ✕ tar bort enheten ur Zigbee-nätet och Home Assistant i ett steg. Zigbee-adaptern (t.ex. ZBT-2) visas inte.")}</div>
      ${this._zbPairUI("settings", T("Para ny Zigbee-enhet"))}
      ${this._zbListSection()}`;
  }

  /* Plejd: install check + its setup (login, choose site) run right here. */
  async _plejdLoad() {
    const P = { installed: false, entries: [], flow: null, bt: true };
    try { await this._hass.callWS({ type: "manifest/get", integration: "plejd" }); P.installed = true; } catch (e) { /* not installed (or HA not restarted yet) */ }
    if (P.installed) {
      try { P.entries = await this._hass.callWS({ type: "config_entries/get", domain: "plejd" }); } catch (e) { /* older HA */ }
      try { P.flow = (await this._hass.callWS({ type: "config_entries/flow/progress" })).find((f) => f.handler === "plejd") || null; } catch (e) { /* */ }
      try { P.bt = (await this._hass.callWS({ type: "config_entries/get", domain: "bluetooth" })).length > 0; } catch (e) { /* unknown – let the setup tell */ }
    }
    this._plejd = P; this._render();
  }

  _cfShow(res) {
    if (res.type === "form") this._cf = { id: res.flow_id, step: res.step_id, schema: res.data_schema || [], errors: res.errors || {}, values: this._cf?.values || {}, busy: false };
    else {
      this._cf = null;
      if (res.type === "create_entry") this._toast(T("Plejd är anslutet: {0}. Lamporna dyker upp som enheter om en liten stund.", res.title || ""));
      else if (res.type === "abort") this._toast(this._cfReason(res.reason), !["already_configured", "single_instance_allowed", "reauth_successful"].includes(res.reason));
      this._plejd = undefined;
    }
    this._render();
  }

  _cfReason(r) {
    return ({ bluetooth_not_available: T("Home Assistant hittar ingen Bluetooth-adapter som kan ansluta. Kontrollera Bluetooth under Enheter och tjänster (en Bluetooth-proxy fungerar också)."),
      no_cloud_connection: T("Kunde inte nå Plejds server. Kontrollera internetanslutningen och försök igen."),
      already_configured: T("Plejd är redan inställt."), single_instance_allowed: T("Plejd är redan inställt.") })[r] || T("Inställningen avbröts: {0}", r);
  }

  async _cfStart() {
    this._cf = { busy: true, values: {} }; this._render();
    try {
      const f = this._plejd?.flow;
      this._cfShow(f ? await this._hass.callApi("GET", `config/config_entries/flow/${f.flow_id}`)
                     : await this._hass.callApi("POST", "config/config_entries/flow", { handler: "plejd", show_advanced_options: false }));
    } catch (e) { this._cf = null; this._toast(errText(e), true); this._render(); }
  }

  async _cfSubmit() {
    const cf = this._cf; if (!cf?.id) return;
    const data = {};
    for (const f of cf.schema) {
      const v = cf.values[f.name] ?? (f.options ? this._cfOptions(f)[0]?.[0] : "");
      if (f.required && (v === "" || v == null)) { this._toast(T("Fyll i alla fält."), true); return; }
      data[f.name] = v;
    }
    cf.busy = true; this._render();
    try { this._cfShow(await this._hass.callApi("POST", `config/config_entries/flow/${cf.id}`, data)); }
    catch (e) { cf.busy = false; this._toast(errText(e), true); this._render(); }
  }

  async _cfCancel() {
    const cf = this._cf; this._cf = null;
    if (cf?.id && !this._plejd?.flow) { try { await this._hass.callApi("DELETE", `config/config_entries/flow/${cf.id}`); } catch (e) { /* */ } }
    this._render();
  }

  _cfOptions(f) { return Array.isArray(f.options) ? f.options.map((o) => (Array.isArray(o) ? o : [o.value ?? o, o.label ?? o])) : Object.entries(f.options || {}); }

  _cfForm() {
    const cf = this._cf;
    if (!cf.id) return `<div class="hint" style="margin-top:6px">${T("Hämtar…")}</div>`;
    const label = { username: T("E-post (samma som i Plejd-appen)"), password: T("Lösenord"), site: T("Anläggning") };
    const errs = { faulty_credentials: T("Fel e-post eller lösenord.") };
    const fields = cf.schema.map((f) => {
      const v = cf.values[f.name] ?? "";
      const l = label[f.name] || pretty(f.name);
      if (f.options) return `<label>${esc(l)}<select data-pf="${esc(f.name)}">${this._cfOptions(f).map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
      const type = f.name === "password" ? "password" : f.name === "username" ? "email" : "text";
      return `<label>${esc(l)}<input data-pf="${esc(f.name)}" type="${type}" value="${esc(v)}" autocomplete="${f.name === "password" ? "current-password" : "username"}"></label>`;
    }).join("");
    const err = Object.values(cf.errors || {}).map((e) => errs[e] || e).join(" ");
    const intro = cf.step === "picksite" ? T("Välj vilken Plejd-anläggning Home Assistant ska styra.") : cf.step === "user" ? T("Logga in med samma konto som i Plejd-appen. Inloggningen används bara för att hämta anläggningens nycklar – lamporna styrs sedan direkt via Bluetooth.") : "";
    return `<div class="sub-card" style="margin-top:8px">${intro ? `<div class="hint">${intro}</div>` : ""}
      ${err ? `<div class="warn-box" style="margin-top:6px">${esc(err)}</div>` : ""}
      <div class="form" style="margin-top:6px">${fields}</div>
      <div class="btns" style="margin-top:6px"><button class="small primary" data-act="cf-submit" ${cf.busy ? "disabled" : ""}>${cf.busy ? T("Ansluter…") : cf.step === "picksite" ? T("Klar") : T("Nästa")}</button>
        <button class="small" data-act="cf-cancel">${T("Avbryt")}</button></div></div>`;
  }

  _plejdSection() {
    if (this._plejd === undefined) { this._plejd = null; this._plejdLoad(); }
    const P = this._plejd;
    let body;
    if (!P) body = `<div class="hint">${T("Hämtar…")}</div>`;
    else if (!P.installed) body = `<div class="hint">${T("Plejd styrs via Bluetooth och behöver integrationen Plejd BLE (hass-plejd). Installera den från HACS och starta om Home Assistant – sedan gör du resten här.")}</div>
      <div class="btns" style="margin-top:6px"><button class="small" data-act="plejd-hacs">${T("Öppna HACS…")}</button><button class="small" data-act="plejd-reload">${T("Kontrollera igen")}</button></div>`;
    else if (P.entries.length) body = `<p>${T("Ansluten: {0}", P.entries.map((e) => esc(e.title)).join(", "))}${P.entries.some((e) => e.state !== "loaded") ? ` · <b>${T("fungerar inte just nu")}</b>` : ""}</p>
      <div class="btns"><button class="small" data-act="plejd-open">${T("Visa Plejd-enheter…")}</button></div>`;
    else body = `${!P.bt ? `<div class="warn-box">${T("Ingen Bluetooth hittades i Home Assistant. Plejd behöver en Bluetooth-adapter (eller en Bluetooth-proxy) nära lamporna.")}</div>` : ""}
      ${P.flow ? `<div class="hint">${T("Home Assistant har hittat ditt Plejd-nät.")}</div>` : ""}
      ${this._cf ? this._cfForm() : `<div class="btns" style="margin-top:6px"><button class="small primary" data-act="cf-start">${T("Anslut Plejd")}</button></div>`}`;
    return `<h3 style="margin-top:16px">Plejd</h3>${body}`;
  }

  _devicesCard() {
    return `<div class="card"><h2>${T("Enheter")}</h2>${this._zigbeeSection()}${this._plejdSection()}
      <div class="hint" style="margin-top:16px">${T("Annat, t.ex. wifi-uttag eller nätverksprylar:")} <button class="small" data-act="dev-add-other">${T("Lägg till integration…")}</button></div></div>`;
  }

  /* ---------------------------------------------------- wifi access point */
  static HS_PW_KEYS = ["wpa_passphrase", "password", "passphrase", "wpa_password", "wifi_password"];

  async _hsLoad() {
    const api = (endpoint, method = "get", data) => this._hass.callWS({ type: "supervisor/api", endpoint, method, ...(data ? { data } : {}) });
    try {
      const list = (await api("/addons")).addons || [];
      const cands = list.filter((a) => /access.?point|hotspot|hostapd/i.test(`${a.slug} ${a.name}`));
      let found = null;
      for (const a of cands) {
        const info = await api(`/addons/${a.slug}/info`);
        const o = info.options || {};
        const pw = SequencerPanel.HS_PW_KEYS.find((k) => k in o);
        if ("ssid" in o && pw) { found = { slug: a.slug, name: info.name || a.name, state: info.state, options: o, pwKey: pw }; break; }
      }
      this._hs = found ? { ...found, ssid: found.options.ssid || "", pw: found.options[found.pwKey] || "" } : { none: true };
    } catch (e) {
      this._hs = { error: e?.code === "unknown_command" || /supervisor|hassio|not found/i.test(errText(e)) ? "noos" : errText(e) };
    }
    this._render();
  }

  async _hsSave() {
    const h = this._hs;
    // The app writes both values straight into hostapd.conf without checking them: a bad value
    // means the access point silently fails to start. hostapd wants plain ASCII, ≤32 bytes / 8–63.
    const ssid = String(h.ssid ?? "").trim(); const pw = String(h.pw ?? "");
    const ascii = /^[\x20-\x7e]*$/;
    if (ssid.length < 2 || ssid.length > 32) { this._toast(T("Nätverksnamnet ska vara 2–32 tecken."), true); return; }
    if (!ascii.test(ssid)) { this._toast(T("Nätverksnamnet får bara innehålla a–z, A–Z, siffror, mellanslag och vanliga tecken – inte å, ä, ö eller emoji."), true); return; }
    if (pw.length < 8 || pw.length > 63) { this._toast(T("Lösenordet ska vara 8–63 tecken."), true); return; }
    if (!ascii.test(pw)) { this._toast(T("Lösenordet får bara innehålla a–z, A–Z, siffror, mellanslag och vanliga tecken – inte å, ä, ö eller emoji."), true); return; }
    const running = h.state === "started";
    if (running && !(await this._ask(T("Accesspunkten startas om med de nya uppgifterna. Den som är ansluten via den (kanske du själv) kopplas bort och får ansluta igen med det nya lösenordet. Fortsätta?")))) return;
    const api = (endpoint, method, data) => this._hass.callWS({ type: "supervisor/api", endpoint, method, ...(data ? { data } : {}), timeout: 60 });
    h.busy = true; this._render();
    try {
      await api(`/addons/${h.slug}/options`, "post", { options: { ...h.options, ssid, [h.pwKey]: pw } });
      if (running) await api(`/addons/${h.slug}/restart`, "post");
      this._toast(running ? T("Sparat. Accesspunkten har startats om – anslut med det nya lösenordet.") : T("Sparat. Gäller nästa gång accesspunkten startas."));
      this._hs = undefined;
    } catch (e) {
      h.busy = false;
      this._toast(e?.code === 3 ? T("Anslutningen bröts – troligen för att accesspunkten startades om. Anslut igen med det nya lösenordet.") : T("Kunde inte spara: {0}", errText(e)), e?.code !== 3);
    }
    this._render();
  }

  _hotspotCard() {
    if (this._hs === undefined) { this._hs = null; this._hsLoad(); }
    const h = this._hs;
    let body;
    if (!h) body = `<div class="hint">${T("Hämtar…")}</div>`;
    else if (h.error === "noos") body = `<div class="hint">${T("Kräver Home Assistant OS (appar/tillägg).")}</div>`;
    else if (h.error) body = `<div class="hint">${T("Kunde inte läsa accesspunktens inställningar: {0}", esc(h.error))}</div>`;
    else if (h.none) body = `<div class="hint">${T("Ingen wifi-accesspunkt-app hittades i Home Assistant.")}</div>`;
    else body = `<div class="hint">${T("Wifi-nätet som Home Assistant sänder ut. App: {0} · {1}", esc(h.name), h.state === "started" ? T("igång") : T("inte igång"))}</div>
      <div class="sub-card" style="margin-top:6px;font-size:13px">${T("<b>Slå på och av:</b> ett kort tryck på den lilla vita knappen i hålet ovanför enheten – den nås med något vasst, t.ex. ett gem. När accesspunkten är på blinkar den nedersta röda lampan – två blink i taget.")}</div>
      <div class="form" style="margin-top:6px">
        <label>${T("Nätverksnamn")}<input data-hs="ssid" value="${esc(h.ssid)}" maxlength="32" autocomplete="off"></label>
        <label>${T("Lösenord")}<span class="row" style="gap:6px"><input class="grow" data-hs="pw" type="${this._hsShowPw ? "text" : "password"}" value="${esc(h.pw)}" maxlength="63" autocomplete="new-password">
          <button class="small" data-act="hs-show">${this._hsShowPw ? T("Dölj") : T("Visa")}</button></span></label>
      </div>
      <div class="hint" style="margin-top:4px">${T("Lösenordet: 8–63 tecken. Använd bara a–z, A–Z, siffror och vanliga tecken (inte å, ä, ö) i både namn och lösenord – annars startar accesspunkten inte.")}${h.state === "started" ? ` ${T("Är accesspunkten igång startas den om när du sparar – anslutna enheter kopplas bort en stund.")}` : ""}</div>
      <div class="btns" style="margin-top:6px"><button class="primary" data-act="hs-save" ${h.busy ? "disabled" : ""}>${h.busy ? T("Sparar…") : T("Spara")}</button></div>`;
    return `<div class="card"><h2>${T("Wifi-accesspunkt")}</h2>${body}</div>`;
  }

  _settingsTab() {
    if (!this._startInfo) {
      this._startInfo = "loading";
      Promise.all([this._userData("core"), this._userData("sidebar")]).then(([core, sidebar]) => {
        this._startInfo = { start: core?.default_panel === PANEL_PATH, hidden: (sidebar?.hiddenPanels || []).length };
        this._render();
      });
    }
    const info = this._startInfo === "loading" ? null : this._startInfo;
    const status = !info ? T("Hämtar…") : `${info.start ? T("Sequencer är din startsida.") : T("Sequencer är inte din startsida.")} ${(info.hidden === 1 ? T("1 sida är dold i sidomenyn.") : T("{0} sidor är dolda i sidomenyn.", info.hidden))}`;
    const lc = LANG_CHOICE || "auto";
    const langCard = `<div class="card"><h2>${T("Språk")} <span class="hint" style="font-weight:400">· Language</span></h2>
      <div class="seg" style="margin-top:0">${[["auto", T("Som Home Assistant")], ["sv", "Svenska"], ["en", "English"]].map(([k, l]) =>
        `<button class="${lc === k ? "sel" : ""}" data-act="set-lang" data-lang="${k}">${l}</button>`).join("")}</div>
      <div class="hint" style="margin-top:8px">${T("Gäller panelen för din användare. Felmeddelanden från Home Assistant följer HA:s språk.")}</div></div>`;
    if (this._recommended === undefined) { this._recommended = null; this._loadConflicts().then(() => this._render()); }
    return `<div class="content"><div class="row-between" style="margin-bottom:8px"><h2 style="margin:0">${T("Inställningar")}</h2>
        <button data-act="settings-close">✕ ${T("Stäng")}</button></div>
      ${langCard}<div class="card"><h2>${T("Startsida och sidomeny")}</h2>
      <div class="hint">${T("Gäller din användare och följer med till alla dina enheter. Inställningar och Utvecklarverktyg döljs aldrig.")}</div>
      <p>${status}</p>
      <div class="btns">
        <button class="primary" data-act="start-apply">${T("Gör Sequencer till startsida och dölj övriga sidor")}</button>
        <button data-act="start-only">${T("Bara startsida")}</button>
        <button data-act="start-restore">${T("Återställ som innan")}</button>
      </div>
      <div class="hint" style="margin-top:12px">${T("Enskilda sidor kan du också visa eller dölja själv: håll inne rubriken högst upp i sidomenyn.")}</div></div>
      ${this._devicesCard()}${this._hotspotCard()}${this._recommendedCard()}${this._backupsCard()}${this._haBackupCard()}${this._reportsCard()}</div>`;
  }

  _onEvent(ev) {
    if (ev.type === "state") {
      const prev = this._live.remotes || {};
      this._live = ev.state;
      this._applyLive(prev);
    } else if (ev.type === "config") {
      if (this._saving) return;
      if (!this._dirty) this._load();
      else { this._external = true; this._renderSaveBar(); }
    }
  }

  _onHassUpdate() {
    const cfgs = [this._config, this._draft].filter(Boolean);
    let changed = false;
    for (const cfg of cfgs) for (const n of cfg.nodes) for (const e of n.entities || []) {
      const st = this._hass.states[e];
      if (this._stateRefs[e] !== st) { this._stateRefs[e] = st; changed = true; }
    }
    if (changed) this._applyLive();
    if (this._usePicker && this._main && Date.now() - (this._pickerHassT || 0) > 2000) {
      this._pickerHassT = Date.now();
      this._main.querySelectorAll("ha-entity-picker[data-ep]").forEach((el) => (el.hass = this._hass));
    }
  }

  _resetDraft() {
    const d = clone(this._config);
    for (const n of d.nodes) for (const k of ["on", "off"]) {
      n[k] = n[k] || {};
      n[k]._dataText = n[k].data && Object.keys(n[k].data).length ? JSON.stringify(n[k].data, null, 2) : "";
    }
    for (const z of d.zones) { if (!z.leds) z.leds = z.led ? [z.led] : []; delete z.led; }
    for (const r of d.remotes) {
      if (!r.buttons) r.buttons = r.trigger ? [{ id: `${r.id}_b`, kind: r.kind, trigger: r.trigger, event_type: r.event_type, action: r.action || "toggle" }] : [];
      for (const b of r.buttons) b._dataText = b.trigger?.event_data ? JSON.stringify(b.trigger.event_data, null, 2) : "";
    }
    const prepMoment = (st) => { if (isMoment(st) && st.spec) st.spec._dataText = st.spec.data && Object.keys(st.spec.data).length ? JSON.stringify(st.spec.data, null, 2) : ""; };
    for (const z of d.zones) {
      for (const w of ["start", "stop"]) { (z.custom?.[w] || []).forEach(prepMoment); (z.extras?.[w] || []).forEach((e) => prepMoment(e.step)); }
    }
    this._draft = d;
    this._dirty = false;
    this._zbPending = [];  // chosen device removals only happen when the change is saved
    this._external = false;
    this._saveError = null;
  }

  _markDirty() { this._dirty = true; this._saveError = null; this._renderSaveBar(); }

  _toast(msgSv, isErr) {
    const msg = T(msgSv);
    if (isErr) this._saveError = msg;
    else {
      this._toastMsg = msg;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this._toastMsg = null; this._renderSaveBar(); }, 3000);
    }
    this._renderSaveBar();
  }

  _fillDatalists() {
    const root = this.shadowRoot; const st = this._hass.states;
    root.getElementById("entities").innerHTML = Object.keys(st).sort()
      .map((id) => `<option value="${esc(id)}">${esc(st[id].attributes.friendly_name || "")}</option>`).join("");
    const svcs = [];
    for (const [d, s] of Object.entries(this._hass.services || {})) for (const k of Object.keys(s)) svcs.push(`${d}.${k}`);
    root.getElementById("services").innerHTML = svcs.sort().map((s) => `<option value="${esc(s)}"></option>`).join("");
  }

  _friendly(id) { return this._hass.states[id]?.attributes.friendly_name || id; }
  _cfg(src) { return src === "draft" ? this._draft : this._config; }

  /* ------------------------------------------------------------- render */
  _render() {
    if (!this._main) return;
    // Replacing innerHTML blurs the focused input, which can fire "change" and re-enter here.
    if (this._inRender) { this._renderAgain = true; return; }
    this._inRender = true;
    try { this._doRender(); } finally { this._inRender = false; }
    if (this._renderAgain) { this._renderAgain = false; queueMicrotask(() => this._render()); }
  }

  _doRender() {
    const title = this.shadowRoot.querySelector(".toolbar .title");
    if (title) title.textContent = T("Sekvensstyrning");
    const ver = this.shadowRoot.querySelector(".toolbar .ver");
    if (ver) ver.textContent = `v${VERSION}`;
    const sb = this.shadowRoot.getElementById("settings-btn");
    if (sb) { sb.title = T("Inställningar"); sb.classList.toggle("sel", this._tab === "settings"); }
    const tabs = [["control", T("Styrning"), T("Styrning"), "mdi:play-circle-outline"], ["flow", T("Utrustning & regler"), T("Utrustning"), "mdi:sitemap-outline"],
      ["zones", T("Grupper"), T("Grupper"), "mdi:speaker-multiple"], ["seqs", T("Sekvenser"), T("Sekvenser"), "mdi:playlist-play"], ["remotes", T("Fjärrkontroller"), T("Fjärrar"), "mdi:remote"],
      ["intro", T("Kom igång"), T("Hjälp"), "mdi:help-circle-outline"]];
    this.shadowRoot.getElementById("tabs").innerHTML = tabs
      .map(([k, l, short, icon]) => `<button class="tab ${this._tab === k ? "sel" : ""}" data-act="tab" data-tab="${k}"><ha-icon icon="${icon}"></ha-icon><span>${this._mobile ? short : l}</span></button>`).join("");

    // keep scroll + focus across re-renders
    const scrolls = [...this._main.querySelectorAll(".dg-scroll")].map((el) => [el.dataset.dg, el.scrollLeft, el.scrollTop]);
    const focus = this._focusKey();
    const winY = window.scrollY;

    if (this._tab !== "control" && !this._draft) this._resetDraft();
    if (this._tab !== "control") this._fillDatalistsOnce();
    const html = { control: () => this._controlTab(), flow: () => (this._sub === "rules" ? this._rulesTab() : this._flowTab()), zones: () => this._zonesTab(), seqs: () => this._seqsTab(), remotes: () => this._remotesTab(), intro: () => this._introTab(), settings: () => this._settingsTab() }[this._tab]();
    this._main.innerHTML = this._loaded ? this._versionBanner() + this._safeBanner() + html : this._loadingView();
    this.toggleAttribute("sheet", !!this._main.querySelector(".sheet"));

    this._main.querySelectorAll(".canvas").forEach((c) => this._drawEdges(c));
    this._fitDiagrams();
    this._initPickers();
    for (const [dg, l, t] of scrolls) { const el = this._main.querySelector(`.dg-scroll[data-dg="${dg}"]`); if (el) { el.scrollLeft = l; el.scrollTop = t; } }
    if (focus) { const el = this._main.querySelector(focus); if (el) { el.focus(); if (el.setSelectionRange && el.type === "text") { const n = el.value.length; el.setSelectionRange(n, n); } } }
    window.scrollTo(0, winY);
    this._applyLive();
    this._renderSaveBar();
  }

  _fillDatalistsOnce() {
    if (this._listsFilled && Date.now() - this._listsFilled < 30000) return;
    this._listsFilled = Date.now();
    this._fillDatalists();
  }

  _focusKey() {
    const el = this.shadowRoot.activeElement;
    if (!el || !this._main.contains(el) || el.tagName === "HA-ENTITY-PICKER") return null;
    const attrs = (e) => [...e.attributes].filter((a) => a.name.startsWith("data-")).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join("");
    const own = attrs(el);
    if (!own) return null;
    const ctx = el.parentElement?.closest("[data-ci]");
    return (ctx ? `${attrs(ctx)} ` : "") + el.tagName.toLowerCase() + own;
  }

  _renderSaveBar() {
    const bar = this.shadowRoot.getElementById("savebar");
    if (!bar) return;
    const msg = this._saveError || this._toastMsg ||
      (this._external ? T("Konfigurationen ändrades någon annanstans. Spara skriver över den.") : this._dirty ? T("Du har osparade ändringar") : "");
    bar.classList.toggle("show", !!msg);
    if (!msg) return;
    bar.innerHTML = `<span class="msg ${this._saveError ? "err" : ""}">${esc(msg)}</span>
      ${this._dirty ? `<button data-act="revert">${T("Ångra")}</button><button class="primary" data-act="save">${T("Spara")}</button>` : this._saveError ? `<button data-act="close-bar">OK</button>` : ""}`;
  }

  /* --------------------------------------------------------- live status */
  _nodeState(n) {
    const tr = this._live.transient?.[n.id];
    if (tr) return tr;
    if (entityBased(n)) {
      const sts = n.entities.map((e) => this._hass.states[e]?.state);
      const on = sts.filter((s) => s && !OFF.includes(s)).length;
      return on === 0 ? "off" : on === sts.length ? "on" : "partial";
    }
    return this._live.tracked?.[n.id] ? "on" : "off";
  }

  _applyLive(prevRemotes) {
    if (!this._main || !this._hass) return;
    const states = {};
    this._main.querySelectorAll(".canvas").forEach((canvas) => {
      const cfg = this._cfg(canvas.dataset.src);
      const map = Object.fromEntries(cfg.nodes.map((n) => [n.id, n]));
      canvas.querySelectorAll(".node").forEach((el) => {
        const n = map[el.dataset.id]; if (!n) return;
        const st = this._nodeState(n); states[n.id] = st;
        for (const s of ["on", "off", "partial", "starting", "stopping"]) el.classList.toggle(`st-${s}`, st === s);
        const off = (n.entities || []).filter((e) => ["unavailable", "unknown"].includes(this._hass.states[e]?.state ?? "unavailable"));
        el.classList.toggle("offline", off.length > 0);
        el.dataset.offline = T("offline");
        if (off.length) el.title = T("Offline: {0}", off.map((e) => this._friendly(e)).join(", ")); else el.removeAttribute("title");
      });
      canvas.querySelectorAll("[data-from]").forEach((el) => {
        el.classList.toggle("active", states[el.dataset.from] === "on" && ["on", "starting"].includes(states[el.dataset.to]));
      });
    });

    const active = new Set(this._live.zones_active || []);
    const ops = this._live.ops || {};
    this._main.querySelectorAll("[data-zbadge]").forEach((el) => {
      const id = el.dataset.zbadge; const op = ops[id]?.op;
      const bad = !op && active.has(id) && (((this._live.ops || {})[id]?.errors || []).length || ((this._live.health || {})[id] || []).length);
      el.className = `badge ${op ? "busy" : bad ? "err" : active.has(id) ? "on" : ""}`;
      el.textContent = op === "starting" ? T("Startar…") : op === "stopping" ? T("Stänger av…") : bad ? T("Fel") : active.has(id) ? T("På") : T("Av");
    });
    this._main.querySelectorAll("[data-zled]").forEach((el) => { el.dataset.mode = (this._live.leds || {})[el.dataset.zled] || "off"; });
    this._main.querySelectorAll("[data-zinfo]").forEach((el) => {
      const id = el.dataset.zinfo;
      el.innerHTML = this._opInfo(id, (active.has(id) ? T("Igång · ") : "") + (el.dataset.default || ""));
    });

    const now = Date.now() / 1000;
    this._main.querySelectorAll("[data-rstat]").forEach((el) => {
      const s = (this._live.remotes || {})[el.dataset.rstat] || {};
      el.innerHTML = s.error ? `<span class="err">⚠ ${esc(s.error)}</span>` : s.last ? T("Senast tryckt {0}", new Date(s.last * 1000).toLocaleTimeString(LANG === "sv" ? "sv-SE" : undefined, { hour: "2-digit", minute: "2-digit" })) : "";
      if (prevRemotes && s.last && s.last !== prevRemotes[el.dataset.rstat]?.last && now - s.last < 3) {
        const item = el.closest(".list-item, .card"); item?.classList.remove("flash"); void item?.offsetWidth; item?.classList.add("flash");
      }
    });
    this._ensureTicker();
  }

  _opInfo(key, fallback) {
    const op = (this._live.ops || {})[key];
    const health = (this._live.health || {})[key] || [];
    if (!op) return esc(fallback) + (health.length ? `<div class="err">⚠ ${health.map(esc).join("<br>⚠ ")}</div>` : "");
    let html = "";
    if (op.op) {
      html += `${op.op === "starting" ? T("Startar") : T("Stänger av")}${op.node ? `: <b translate="no">${esc(op.node)}</b>` : "…"}`;
      if (op.waiting) html += ` · ${T("väntar på {0}", esc(op.waiting))}`;
      if (op.wait_until) html += ` · <span data-until="${op.wait_until}"></span> s`;
    } else html = esc(fallback);
    const all = [...(op.errors || []), ...health.filter((h) => !(op.errors || []).includes(h))];
    if (all.length) html += `<div class="err">⚠ ${all.map(esc).join("<br>⚠ ")}</div>`;
    return html;
  }

  _ensureTicker() {
    const tick = () => {
      const els = this._main.querySelectorAll("[data-until]");
      if (!els.length && !this._learn) { clearInterval(this._ticker); this._ticker = null; return; }
      const now = Date.now() / 1000;
      els.forEach((el) => (el.textContent = fmtSec(Math.max(0, Math.ceil((Number(el.dataset.until) - now) * 10) / 10))));
      if (this._learn) {
        const left = Math.max(0, Math.ceil(this._learn.until - now));
        const b = this._main.querySelector("[data-learn-left]"); if (b) b.textContent = left;
        this._main.querySelectorAll("[data-ago]").forEach((el) => (el.textContent = this._ago(Number(el.dataset.ago))));
        if (left <= 0) { this._stopLearn(); this._render(); }
      }
    };
    if (!this._ticker && (this._main.querySelector("[data-until]") || this._learn)) this._ticker = setInterval(tick, 200);
    tick();
  }

  /* ------------------------------------------------------------ diagram */
  _diagram(src, { editable = false, highlight = null, dimOthers = false } = {}) {
    const cfg = this._cfg(src);
    if (!cfg.nodes.length) {
      return `<div class="empty">${T("Ingen utrustning ännu.")}<br>${editable ? T("Klicka på <b>+ Lägg till utrustning</b> för att börja.") : T("Lägg till utrustning under fliken <b>Utrustning & regler</b>.")}</div>`;
    }
    const w = Math.max(...cfg.nodes.map((n) => n.x)) + NODE_W + (editable ? 260 : 60);
    const h = Math.max(...cfg.nodes.map((n) => n.y)) + NODE_H + (editable ? 160 : 40);
    const zoneDots = {};
    cfg.zones.forEach((z, i) => {
      const col = z.color || ZONE_COLORS[i % ZONE_COLORS.length];
      for (const nid of zoneNeeds(cfg, z.id)) (zoneDots[nid] ||= []).push(col);
    });
    const hlSet = highlight ? zoneHighlight(cfg, highlight) : null;
    const hlZone = highlight ? cfg.zones.find((z) => z.id === highlight) : null;
    const hlColor = hlZone ? hlZone.color || ZONE_COLORS[cfg.zones.indexOf(hlZone) % ZONE_COLORS.length] : "";
    const nodes = cfg.nodes.map((n) => {
      const img = IMAGES[n.image] || IMAGES.generic;
      const one = (n.entities || []).length === 1 ? (this._friendly(n.entities[0]) === n.name ? n.entities[0] : this._friendly(n.entities[0])) : "";
      const sub = (n.entities || []).length ? (one || T("{0} entiteter", n.entities.length))
        : n.on?.action === "service" ? n.on.service
        : n.on?.action === "dmx" ? `DMX ${n.on.protocol === "sacn" ? "sACN" : "Art-Net"} U${n.on.universe ?? 0}${n.on.host ? " · " + n.on.host : ""}`
        : n.on?.action === "wol" ? "Wake on LAN" : T("endast i schemat");
      const cls = ["node", this._sel.node === n.id && editable ? "sel" : "", hlSet?.has(n.id) ? "hl" : "", dimOthers && hlSet && !hlSet.has(n.id) ? "dim" : ""].join(" ");
      return `<div class="${cls}" data-id="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;--hlc:${hlColor}">
        ${n.rank && n.rank !== "normal" ? `<span class="rank">${n.rank === "first" ? T("① först") : T("sist ⑨")}</span>` : ""}
        <div class="dots">${(zoneDots[n.id] || []).map((c) => `<span class="dot" style="background:${c}"></span>`).join("")}</div>
        <div class="img">${img[1]}</div>
        <div class="nname" translate="no">${esc(n.name || T(img[0]))}</div>
        <div class="nsub">${esc(sub)}</div>
        ${editable ? `<div class="port port-in"></div><div class="port port-out" title="${T("Dra till en annan enhet för att koppla")}"></div>` : ""}
      </div>`;
    }).join("");
    const dg = `${src}-${editable ? "e" : "v"}-${this._tab}`;
    return `${editable ? this._zoomBar() : ""}<div class="dg-scroll ${editable ? "zoomable" : "fit"}" data-dg="${dg}"><div class="sizer"><div class="canvas ${editable ? "editable" : ""}" data-src="${src}" data-w="${w}" data-h="${h}" style="width:${w}px;height:${h}px">
      <svg class="edges" width="${w}" height="${h}"></svg>${nodes}</div></div></div>`;
  }

  _zoomBar() {
    return `<div class="tools" style="margin:8px 8px 0"><span class="hint zhint">${this._mobile ? T("Dra i en enhet för att flytta den. Tryck på den för att ändra inställningar och kopplingar.") : ""}</span>
      <div class="zoom"><button data-act="zoom" data-z="out" title="${T("Zooma ut")}">−</button><button data-act="zoom" data-z="fit" title="${T("Anpassa")}">⤢</button><button data-act="zoom" data-z="in" title="${T("Zooma in")}">+</button></div></div>`;
  }

  _fitDiagrams() {
    if (!this._main) return;
    this._main.querySelectorAll(".dg-scroll.fit, .dg-scroll.zoomable").forEach((sc) => {
      const c = sc.querySelector(".canvas"); const sizer = sc.querySelector(".sizer");
      if (!c || !sizer) return;
      const w = Number(c.dataset.w), h = Number(c.dataset.h);
      const avail = sc.clientWidth || w;
      const fit = Math.max(0.4, Math.min(1, avail / w));
      const editable = sc.classList.contains("zoomable");
      const k = editable ? (this._zoom ?? (this._mobile ? fit : 1)) : fit;
      // The editor always gets room to work in (at least ~55 % of the window high and the full
      // width), not just the area the equipment happens to occupy.
      const cw = editable ? Math.max(w, avail / k) : w;
      const ch = editable ? Math.max(h, (window.innerHeight * (this._mobile ? 0.5 : 0.55)) / k) : h;
      c.dataset.k = k;
      c.style.transform = k !== 1 ? `scale(${k})` : "";
      c.style.width = `${cw}px`; c.style.height = `${ch}px`;
      const svg = c.querySelector("svg.edges"); if (svg) { svg.setAttribute("width", cw); svg.setAttribute("height", ch); }
      sizer.style.width = `${cw * k}px`; sizer.style.height = `${ch * k}px`;
    });
  }

  _drawEdges(canvas, tmp) {
    const cfg = this._cfg(canvas.dataset.src);
    const svg = canvas.querySelector("svg.edges");
    if (!svg) return;
    const map = Object.fromEntries(cfg.nodes.map((n) => [n.id, n]));
    const editable = canvas.classList.contains("editable");
    let out = "";
    for (const e of cfg.edges) {
      const a = map[e.from], b = map[e.to];
      if (!a || !b) continue;
      const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x - 2, y2 = b.y + NODE_H / 2;
      const dx = Math.max(40, Math.abs(x2 - x1) / 2);
      const d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2 - 8},${y2}`;
      const sel = editable && this._sel.edge && this._sel.edge.from === e.from && this._sel.edge.to === e.to ? "sel" : "";
      const attrs = `data-from="${esc(e.from)}" data-to="${esc(e.to)}"`;
      out += `<path class="edge ${sel}" d="${d}" ${attrs}/>`;
      out += `<polygon class="arrow ${sel}" points="${x2},${y2} ${x2 - 10},${y2 - 6} ${x2 - 10},${y2 + 6}" ${attrs}/>`;
      if (editable) out += `<path class="edge-hit" d="${d}" data-ehit="1" data-efrom="${esc(e.from)}" data-eto="${esc(e.to)}"/>`;
    }
    if (tmp) out += `<path class="tmp-edge" d="M${tmp.x1},${tmp.y1} L${tmp.x2},${tmp.y2}"/>`;
    svg.innerHTML = out;
  }

  _sideWrap(title, inner, closeAct) {
    if (!this._mobile) return `<div class="card side">${inner}</div>`;
    return `<div class="sheet"><div class="sheet-head"><button data-act="${closeAct}">‹ ${T("Tillbaka")}</button><b>${esc(title)}</b></div>
      <div class="sheet-body"><div class="card">${inner}</div></div></div>`;
  }

  /* --------------------------------------------------------- tab: intro ("Kom igång") */
  /** withDiagram: on Styrning before any group exists, the equipment drawn so far is shown below. */
  _introTab(withDiagram = false) {
    const cfg = this._config;
    return `<div class="content"><div class="card"><h2>${T("Kom igång")}</h2><div class="hint" style="font-size:14px">
        <p>${T("<b>1. Utrustning</b> – lägg till din utrustning (mixer, DSP, slutsteg, hörslinga …) och dra pilar mellan dem. En pil betyder att något <i>startas före</i> nästa sak och <i>stängs av efter</i>. Har du ett nytt Zigbee-uttag eller en ny lampa? Öppna utrustningen och tryck <i>Para nytt uttag eller ny lampa</i> – den kopplas till utrustningen direkt.")}</p>
        <p>${T("<b>2. Regler</b> (under Utrustning) – finjustera ordning, prioritet (\"alltid först\"), fördröjningar och villkor som \"vänta tills slutsteget rapporterar på\".")}</p>
        <p>${T("<b>3. Grupper</b> – skapa t.ex. en grupp per lokal – stora salen, sidosalen, aulan, läktaren, barnrummet, källarvåningen … – och välj vilken utrustning den behöver. Delad utrustning (t.ex. en gemensam mixer) startas när första gruppen startar och stängs av först när sista gruppen stängs av.")}</p>
        <p>${T("<b>4. Sekvenser</b> – varje grupp får en sekvens automatiskt. Justera den för hand om du vill, eller gör egna sekvenser utan grupper.")}</p>
        <p>${T("<b>5. Fjärrkontroller</b> – koppla knappar direkt till grupper och sekvenser. En fjärrkontroll kan ha flera knappar, t.ex. en för på och en för av.")}</p></div>
        <div class="btns"><button class="primary" data-act="tab" data-tab="flow">${T("Öppna flödesschemat")}</button></div></div>
        ${withDiagram && cfg.nodes.length ? `<div class="card pad0">${this._diagram("config")}</div>` : ""}</div>`;
  }

  /* --------------------------------------------------------- tab: control */
  _controlTab() {
    const cfg = this._config;
    if (!cfg.zones.length) return this._introTab(true);
    const cards = cfg.zones.map((z, i) => {
      const col = z.color || ZONE_COLORS[i % ZONE_COLORS.length];
      const n = zoneNeeds(cfg, z.id).size;
      return `<div class="card zone-card ${this._hl === z.id ? "hl" : ""}" data-zone="${esc(z.id)}" style="--zc:${col}">
        <div class="zc-head"><ha-icon icon="${esc(z.icon || (z.standalone ? "mdi:playlist-play" : "mdi:speaker-multiple"))}"></ha-icon><span class="zc-name" translate="no">${esc(z.name)}</span>${z.leds?.length ? `<span class="led" data-zled="${esc(z.id)}" title="Status-LED"></span>` : ""}<span class="badge" data-zbadge="${esc(z.id)}"></span></div>
        <div class="zc-info" data-zinfo="${esc(z.id)}" data-default="${T("{0} enheter", n)}"></div>
        <div class="btns"><button class="primary" data-act="zone" data-id="${esc(z.id)}" data-action="start">▶ ${T("Starta")}</button>
          <button data-act="zone" data-id="${esc(z.id)}" data-action="stop">■ ${T("Stäng av")}</button></div></div>`;
    }).join("");
    return `<div class="content wide">${this._conflictCard()}
      <div class="zone-grid">${cards}</div>
      <div class="row-between"><h2>${T("Anläggningen just nu")}</h2>
        <div style="display:flex;gap:10px;align-items:center"><span class="hint" data-zinfo="${ALL}" data-default=""></span>
        <button class="danger" data-act="zone" data-id="${ALL}" data-action="stop">⏻ ${T("Stäng av allt")}</button></div></div>
      <div class="card pad0">${this._diagram("config", { highlight: this._hl, dimOthers: true })}</div>
      <div class="hint">${T("Håll muspekaren över en grupp för att se vilken utrustning den använder. Färgprickarna visar vilka grupper som delar på en enhet.")}</div>
    </div>`;
  }

  /* ------------------------------------------------------------ tab: flow */
  _subNav() {
    const sub = this._sub || "schema";
    return `<div class="seg sub-nav"><button class="${sub === "schema" ? "sel" : ""}" data-act="sub" data-sub="schema">${T("Schema")}</button><button class="${sub === "rules" ? "sel" : ""}" data-act="sub" data-sub="rules">${T("Regler")}</button></div>`;
  }

  _flowTab() {
    const node = this._draft.nodes.find((n) => n.id === this._sel.node);
    return `<div class="content wide">${this._subNav()}
      <div class="tools">
        <button class="primary" data-act="add-node">${T("+ Lägg till utrustning")}</button>
        <button data-act="learn-toggle" data-target="new" class="${this._learn?.target === "new" ? "primary learn-on" : ""}">${this._learn?.target === "new" ? T("Lyssnar… {0} s", "<span data-learn-left></span>") : `${ICON_PRESS}${T("Lägg till med knapptryck")}`}</button>
        ${this._sel.edge ? `<button class="danger" data-act="del-edge">${T("Ta bort vald koppling")}</button>` : ""}
        <span class="hint">${T("Dra en enhet för att flytta den. Dra från den högra punkten till en annan enhet för att koppla ihop dem. Pilen betyder <b>startas före</b> och <b>stängs av efter</b>. Klicka på en pil för att markera den.")}</span>
      </div>
      ${this._learn?.target === "new" ? `<div class="card">${this._learnList("Tryck på knappen på uttaget eller enheten du vill lägga till. Allt som ändrar läge visas här.", "Lägg till")}</div>` : ""}
      <div class="flow-layout">
        <div class="card pad0 grow">${this._diagram("draft", { editable: true })}</div>
        ${node ? this._sideWrap(node.name || T("Utrustning"), this._nodeEditor(node), "close-node") : ""}
      </div></div>`;
  }

  _nodeEditor(n) {
    const cfg = this._draft;
    const zonesUsing = cfg.zones.filter((z) => zoneNeeds(cfg, z.id).has(n.id));
    const actSel = (path, opts, cur) => `<select data-nf="${path}">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${T(l)}</option>`).join("")}</select>`;
    const spec = (k) => {
      const s = n[k] || {};
      const def = k === "on" ? "turn_on" : "turn_off";
      const cur = s.action || def;
      const opts = k === "on"
        ? [["turn_on", "Slå på entiteterna"], ["light", "Tänd / dimma ljus"], ["wol", "Wake on LAN (starta dator)"], ["dmx", "DMX (Art-Net / sACN)"], ["service", "Anropa tjänst…"], ["none", "Ingen åtgärd"]]
        : [["turn_off", "Stäng av entiteterna"], ["light_off", "Släck / dimma ner ljus"], ["rpc_shutdown", "Stäng av Windows-dator (RPC)"], ["dmx_off", "DMX – släck samma kanaler"], ["dmx", "DMX – egna värden"], ["service", "Anropa tjänst…"], ["none", "Ingen åtgärd"]];
      return `<div class="row"><label class="grow">${actSel(`${k}.action`, opts, cur)}</label>
        ${cur === "service" ? `<label class="grow"><input data-nf="${k}.service" list="services" value="${esc(s.service || "")}" placeholder="${T("t.ex. media_player.select_source")}"></label>` : ""}</div>
        ${this._actionFields(n, k, cur, s)}
        ${/* The JSON field confuses more than it helps: only for "Call service" (which needs it), or where it is already used. */
          ["turn_on", "turn_off", "service", "light"].includes(cur) && (cur === "service" || s._dataText) ? `<details ${s._dataText || cur === "service" ? "open" : ""}><summary>${T("Extra data (JSON)")}</summary>
          <textarea data-nf="${k}._dataText" placeholder='{"source": "TV"}'>${esc(s._dataText || "")}</textarea></details>` : ""}`;
    };
    return `<div class="side-head"><b>${T("Utrustning")}</b><button class="icon" data-act="close-node" title="${T("Stäng")}">✕</button></div>
      <label>${T("Namn")}<input data-nf="name" value="${esc(n.name)}" placeholder="${T("T.ex. Slutsteg kyrksal")}"></label>
      <div class="lbl">${T("Bild")}</div>
      <div class="img-grid">${Object.entries(IMAGES).map(([k, [l, svg]]) => `<button class="img-opt ${n.image === k ? "sel" : ""}" data-act="set-image" data-img="${k}" title="${T(l)}">${svg}<span>${T(l)}</span></button>`).join("")}</div>
      ${this._nodeDeviceBox(n)}
      <div class="lbl">${T("Entiteter som styrs")}</div>
      ${(n.entities || []).map((e) => [e, this._entityTaken(e, "node", n)]).filter(([, w]) => w).map(([e, w]) => `<div class="warn-box" style="margin-bottom:6px">${T("{0} används också av {1}. En entitet kan bara styras från ett ställe – ta bort den här eller där.", esc(this._friendly(e)), esc(w))}</div>`).join("")}
      ${this._chips(n.entities, "node")}
      ${this._learnBox("node", `${ICON_PRESS}${T("Lyssna – tryck på knappen på enheten")}`, "Lägg till")}
      <div class="lbl">${T("Påslag")}</div>${spec("on")}
      <div class="row" style="margin-top:8px"><label>${T("Vänta efter påslag (s)")}<input type="number" min="0" step="0.5" data-nf="delay_on" value="${esc(n.delay_on || 0)}"></label>
        ${entityBased(n) ? `<label>${T("Kontrollera att den startat inom (s)")}<input type="number" min="0" step="1" data-nf="verify_on" value="${esc(n.verify_on ?? "")}" placeholder="${(n.on || {}).action === "wol" ? 180 : 10}"></label>` : ""}</div>
      ${entityBased(n) ? `<div class="hint">${T("Sekvensen fortsätter direkt. Har den inte startat när tiden gått blir det ett fel (snabbt blinkande LED). Tomt = standard, 0 = ingen kontroll.")}</div>` : ""}
      ${this._waitEditor(n, "wait_on", "Vänta innan påslag tills…")}
      <div class="lbl">${T("Avstängning")}</div>${spec("off")}
      <div class="row" style="margin-top:8px"><label>${T("Vänta efter avstängning (s)")}<input type="number" min="0" step="0.5" data-nf="delay_off" value="${esc(n.delay_off || 0)}"></label></div>
      ${this._waitEditor(n, "wait_off", "Vänta innan avstängning tills…")}
      <div class="lbl">${T("Kopplingar")}</div>
      ${this._linkEditor(n)}
      <div class="lbl">${T("Prioritet")}</div>
      ${actSel("rank", [["first", "Alltid först – startas först, stängs av sist"], ["normal", "Normal – följer pilarna"], ["last", "Alltid sist – startas sist, stängs av först"]], n.rank || "normal")}
      <div class="lbl">${T("Används av")}</div>
      <div class="chips">${zonesUsing.length ? zonesUsing.map((z) => `<span class="chip" style="padding-right:10px"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:${z.color}"></span>${esc(z.name)}</span>`).join("") : `<span class="hint">${T("Ingen grupp ännu")}</span>`}</div>
      <div class="lbl">${T("Testa")}</div>
      <div class="btns" style="margin-top:0"><button class="small" data-act="test-node" data-on="1">${T("Slå på nu")}</button><button class="small" data-act="test-node" data-on="0">${T("Stäng av nu")}</button></div>
      <div class="btns"><button class="danger small" data-act="del-node">${T("Ta bort utrustning")}</button></div>`;
  }

  _actionFields(n, k, cur, s, attr = "data-nf") {
    const num = (f, label, v, attrs = "") => `<label>${T(label)}<input type="number" ${attr}="${k}.${f}" value="${esc(v ?? "")}" ${attrs} style="width:100px"></label>`;
    const txt = (f, label, v, ph = "", type = "text") => `<label class="grow">${T(label)}<input type="${type}" ${attr}="${k}.${f}" value="${esc(v ?? "")}" placeholder="${esc(T(ph))}" autocomplete="off"></label>`;
    const chk = (f, label, v) => `<label style="flex-direction:row;align-items:center;gap:6px;font-size:13px;color:var(--primary-text-color)"><input type="checkbox" ${attr}="${k}.${f}" ${v ? "checked" : ""}>${T(label)}</label>`;
    const presets = (f, list) => `<div class="chips" style="margin:2px 0 6px">${list.map(([v, l]) => `<button class="small ${Number(s[f] ?? 0) === v ? "primary" : ""}" data-act="preset" data-pattr="${attr}" data-path="${k}.${f}" data-v="${v}">${T(l)}</button>`).join("")}</div>`;
    const fadeList = [[0, "Direkt"], [1, "Snabbt 1 s"], [3, "Mjukt 3 s"], [10, "Långsamt 10 s"], [30, "30 s"]];
    if (cur === "light") {
      const lights = (n.entities || []).filter((e) => e.startsWith("light."));
      return `${lights.length ? "" : `<div class="err" style="margin-bottom:6px">${T("Lägg till minst en light-entitet ovan.")}</div>`}
        <label>${T("Ljusstyrka:")} <b data-show="${k}.brightness">${esc(s.brightness ?? 100)} %</b><input type="range" min="0" max="100" step="1" ${attr}="${k}.brightness" value="${esc(s.brightness ?? 100)}"></label>
        <div class="lbl" style="margin:8px 0 2px">${T("Övergång")}</div>${presets("transition", fadeList)}
        <div class="row">${num("transition", "Sekunder", s.transition ?? 0, 'min="0" step="0.5"')}</div>
        <div class="row"><label>${T("Färg")}<select ${attr}="${k}.color_mode">${[["none", "Behåll"], ["rgb", "Välj färg"], ["temp", "Färgtemperatur"]].map(([v, l]) => `<option value="${v}" ${(s.color_mode || "none") === v ? "selected" : ""}>${T(l)}</option>`).join("")}</select></label>
          ${s.color_mode === "rgb" ? `<label>${T("Färg")}<input type="color" ${attr}="${k}.rgb" value="${esc(s.rgb || "#ffffff")}" style="width:64px;height:38px;padding:2px"></label>` : ""}
          ${s.color_mode === "temp" ? `<label class="grow">${T("Temperatur:")} <b data-show="${k}.kelvin">${esc(s.kelvin || 3000)} K</b><input type="range" min="2000" max="6500" step="100" ${attr}="${k}.kelvin" value="${esc(s.kelvin || 3000)}"></label>` : ""}</div>
        ${chk("wait", "Vänta tills övergången är klar innan nästa steg", s.wait)}`;
    }
    if (cur === "light_off") {
      return `<div class="lbl" style="margin:8px 0 2px">${T("Övergång")}</div>${presets("transition", fadeList)}
        <div class="row">${num("transition", "Sekunder", s.transition ?? 0, 'min="0" step="0.5"')}</div>${chk("wait", "Vänta tills övergången är klar", s.wait)}`;
    }
    if (cur === "wol") {
      return `<div class="row">${txt("mac", "MAC-adress", s.mac, "AA:BB:CC:DD:EE:FF")}</div>
        <div class="row">${txt("broadcast", "Broadcast-adress (valfritt)", s.broadcast, "255.255.255.255")}${num("port", "Port", s.port ?? 9, 'min="1" max="65535"')}</div>
        <div class="hint">${T("Tips: lägg till en ping-sensor (binary_sensor) för datorn som entitet ovan. Då visas om den är igång, och du kan använda \"vänta tills\" för nästa steg.")}</div>`;
    }
    if (cur === "rpc_shutdown") {
      return `<div class="row">${txt("host", "Dator (IP eller namn)", s.host, "192.168.1.50")}</div>
        <div class="row">${txt("username", "Användare", s.username, "admin")}${txt("password", "Lösenord", s.password, "", "password")}</div>
        <div class="row">${txt("domain", "Domän (valfritt)", s.domain, "")}${num("timeout", "Fördröjning (s)", s.timeout ?? 0, 'min="0" max="600"')}</div>
        ${chk("force", "Tvinga stängning av öppna program", s.force !== false)} ${chk("reboot", "Starta om i stället för att stänga av", s.reboot)}
        <details><summary>${T("Så förbereder du Windows-datorn")}</summary><div class="hint" style="line-height:1.6">
          ${T("1. Kontot ska vara administratör på datorn.")}<br>
          ${T("2. Tillåt <i>Fil- och skrivardelning</i> i Windows-brandväggen (port 445).")}<br>
          ${T("3. För ett <b>lokalt</b> konto (inte domän/Microsoft-konto): kör som admin")}<br><code>reg add HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System /v LocalAccountTokenFilterPolicy /t REG_DWORD /d 1 /f</code><br>
          ${T("Samma krav som för <code>shutdown /s /m \\\\dator</code>. Första gången installeras ett hjälpbibliotek i HA (kan ta en minut). Lösenordet sparas i HA:s lagring.")}</div></details>`;
    }
    if (cur === "dmx") {
      return `<div class="row"><label>${T("Protokoll")}<select ${attr}="${k}.protocol">${[["artnet", "Art-Net"], ["sacn", "sACN (E1.31)"]].map(([v, l]) => `<option value="${v}" ${(s.protocol || "artnet") === v ? "selected" : ""}>${T(l)}</option>`).join("")}</select></label>
          ${num("universe", "Universum", s.universe ?? (s.protocol === "sacn" ? 1 : 0), 'min="0" max="63999"')}</div>
        <div class="row">${txt("host", "IP till DMX-noden (tomt = broadcast/multicast)", s.host, s.protocol === "sacn" ? "multicast" : "255.255.255.255")}</div>
        <label>${T("Kanaler och värden")}<textarea ${attr}="${k}.channels" placeholder="1=255, 2-4=50%, 10=128" style="font-family:monospace">${esc(s.channels || "")}</textarea></label>
        <div class="hint">${T("Värde 0–255 eller procent. Intervall med bindestreck, t.ex. <code>1-12=100%</code>.")}</div>
        <div class="lbl" style="margin:8px 0 2px">Fade</div>${presets("fade", fadeList)}
        <div class="row">${num("fade", "Sekunder", s.fade ?? 0, 'min="0" step="0.5"')}</div>${chk("wait", "Vänta tills faden är klar", s.wait)}`;
    }
    if (cur === "dmx_off") {
      return `<div class="hint">${T("Släcker kanalerna som påslaget tänder.")}</div><div class="lbl" style="margin:8px 0 2px">Fade</div>${presets("fade", fadeList)}
        <div class="row">${num("fade", "Sekunder", s.fade ?? 0, 'min="0" step="0.5"')}</div>${chk("wait", "Vänta tills faden är klar", s.wait)}`;
    }
    return "";
  }

  _linkEditor(n) {
    const cfg = this._draft;
    const nm = (id) => esc(cfg.nodes.find((x) => x.id === id)?.name || "?");
    const outs = cfg.edges.filter((e) => e.from === n.id).map((e) => e.to);
    const ins = cfg.edges.filter((e) => e.to === n.id).map((e) => e.from);
    const opts = (dir, have) => cfg.nodes.filter((x) => x.id !== n.id && !have.includes(x.id) && !(dir === "out" ? wouldCycle(cfg, n.id, x.id) : wouldCycle(cfg, x.id, n.id)))
      .map((x) => `<option value="${esc(x.id)}">${esc(x.name || "?")}</option>`).join("");
    const chips = (list, dir) => list.map((id) => `<span class="chip">${nm(id)}<button data-act="unlink" data-dir="${dir}" data-other="${esc(id)}" title="${T("Ta bort koppling")}">×</button></span>`).join("");
    return `<div class="hint">${T("Startas <b>efter</b> (och stängs av före):")}</div>
      <div class="chips" style="margin:4px 0 10px">${chips(ins, "in")}<select data-link="in"><option value="">${T("+ Lägg till…")}</option>${opts("in", ins)}</select></div>
      <div class="hint">${T("Startas <b>före</b> (och stängs av efter):")}</div>
      <div class="chips" style="margin-top:4px">${chips(outs, "out")}<select data-link="out"><option value="">${T("+ Lägg till…")}</option>${opts("out", outs)}</select></div>`;
  }

  _learnBox(target, startLabel, useLabelSv) {
    const useLabel = T(useLabelSv);
    const on = this._learn?.target === target;
    return `<div class="learnbox"><button class="small ${on ? "primary learn-on" : ""}" data-act="learn-toggle" data-target="${target}">
      ${on ? T("Lyssnar… {0} s · Sluta", "<span data-learn-left></span>") : startLabel}</button>
      ${on ? this._learnList("Tryck på knappen nu. Allt som ändrar läge visas här.", useLabel) : ""}</div>`;
  }

  _learnList(hintSv, useLabelSv) {
    const hint = T(hintSv), useLabel = T(useLabelSv);
    const cands = this._learn?.cands || [];
    return `<div class="hint" style="margin:6px 0">${hint}</div>
      ${cands.map((c, i) => `<div class="cand ${i === 0 && Date.now() - (c._t || 0) < 2500 ? "fresh" : ""}"><span class="t">${this._candLabel(c)}</span>
        ${c._n > 1 ? `<span class="badge" title="${T("antal gånger")}">×${c._n}</span>` : ""}
        <span class="hint" style="white-space:nowrap" data-ago="${c._t || ""}">${this._ago(c._t)}</span>
        <button class="small ${i === 0 ? "primary" : ""}" data-act="use-learn" data-i="${i}">${useLabel}</button></div>`).join("")}`;
  }

  _ago(t) {
    const s = Math.max(0, Math.round((Date.now() - (t || Date.now())) / 1000));
    return s < 3 ? T("nyss") : T("{0} s sedan", s);
  }

  /** HA's own entity picker (icon, name, area, device) – falls back to a plain search box. */
  _entityField(attrs, value, { domains = null, placeholder: phSv = "Välj entitet…", grow = true } = {}) {
    const placeholder = phSv ? T(phSv) : "";
    if (this._usePicker) {
      return `<ha-entity-picker data-ep="1" ${attrs} data-value="${esc(value || "")}" ${domains ? `data-domains="${esc(domains.join(","))}"` : ""}
        data-label="${esc(placeholder)}" style="display:block;${grow ? "flex:1;min-width:220px;" : ""}"></ha-entity-picker>`;
    }
    return `<input ${attrs} list="entities" value="${esc(value || "")}" placeholder="${esc(placeholder)}" ${grow ? 'style="flex:1;min-width:180px"' : ""}>`;
  }

  async _loadPicker() {
    if (!customElements.get("ha-entity-picker")) {
      try {
        // Loading the entities-card editor makes HA define ha-entity-picker.
        const helpers = await window.loadCardHelpers?.();
        if (helpers) {
          const card = await helpers.createCardElement({ type: "entities", entities: [] });
          await card?.constructor?.getConfigElement?.();
        }
      } catch (e) { /* fall back below */ }
      await Promise.race([customElements.whenDefined("ha-entity-picker"), new Promise((r) => setTimeout(r, 6000))]);
    }
    const ok = !!customElements.get("ha-entity-picker");
    if (ok !== this._usePicker) { this._usePicker = ok; this._render(); }
  }

  _initPickers() {
    this._main.querySelectorAll("ha-entity-picker[data-ep]").forEach((el) => {
      if (el._seqInit) { el.hass = this._hass; return; }
      el._seqInit = true;
      el.hass = this._hass;
      el.value = el.dataset.value || "";
      el.label = el.dataset.label || "";
      el.allowCustomEntity = true;
      if (el.dataset.domains) el.includeDomains = el.dataset.domains.split(",");
    });
  }

  _onPicked(ev) {
    const el = ev.target?.closest?.("ha-entity-picker[data-ep]");
    if (!el || ev.detail?.value === undefined) return;
    const v = ev.detail.value || "";
    if (el._seqLast === v && Date.now() - (el._seqLastT || 0) < 300) return; // de-duplicate nested events
    el._seqLast = v; el._seqLastT = Date.now();
    el.value = v;
    this._onInput({ target: el });
    this._onChange({ target: el });
  }

  _iconButton(z) {
    const icon = z.icon || (z.standalone ? "mdi:playlist-play" : "mdi:speaker-multiple");
    return `<label>${T("Ikon")}<button class="icon-btn ${this._iconOpen ? "sel" : ""}" data-act="icon-open" title="${T("Välj ikon")}"><ha-icon icon="${esc(icon)}"></ha-icon><span>▾</span></button></label>`;
  }

  _iconChooser(z) {
    if (!this._iconOpen) return "";
    const q = (this._iconQuery || "").trim().toLowerCase();
    const list = GROUP_ICONS.filter(([i, words]) => !q || i.includes(q) || words.includes(q));
    return `<div class="icon-chooser">
      <input data-iconsearch value="${esc(this._iconQuery || "")}" placeholder="${T("Sök, t.ex. kyrka, ljud, scen …")}">
      <div class="icon-grid">${list.map(([i]) => `<button class="${z.icon === i ? "sel" : ""}" data-act="icon-set" data-icon="${esc(i)}" title="${esc(i.slice(4))}"><ha-icon icon="${esc(i)}"></ha-icon></button>`).join("") || `<span class="hint">${T("Inga träffar bland förslagen.")}</span>`}</div>
      <details ${z.icon && !GROUP_ICONS.some(([i]) => i === z.icon) ? "open" : ""}><summary>${T("Annan ikon (mdi-namn)")}</summary>
        <input data-zf="icon" value="${esc(z.icon || "")}" placeholder="mdi:…"><div class="hint">${T("Alla ikoner finns på pictogrammers.com/library/mdi.")}</div></details>
      <div class="btns"><button class="small" data-act="icon-set" data-icon="">${T("Standardikon")}</button><span style="flex:1"></span><button class="small primary" data-act="icon-open">${T("Klar")}</button></div>
    </div>`;
  }

  /** Warn when a status LED is also controlled elsewhere: an automation/script or another group. */
  _ledConflicts(z) {
    this._related ||= {};
    const msgs = [];
    for (const e of z.leds || []) {
      const others = this._draft.zones.filter((o) => o.id !== z.id && (o.leds || []).includes(e)).map((o) => o.name);
      if (others.length) msgs.push(T("{0} delas med {1}", esc(this._friendly(e)), `<b>${esc(others.join(", "))}</b>`));
      const rel = this._related[e];
      if (rel === undefined) {
        this._related[e] = null;
        this._hass.callWS({ type: "search/related", item_type: "entity", item_id: e })
          .then((res) => { this._related[e] = [...(res?.automation || []), ...(res?.script || [])]; this._render(); })
          .catch(() => { this._related[e] = []; });
      } else if (rel && rel.length) {
        msgs.push(T("{0} styrs också av {1}", esc(this._friendly(e)), rel.map((a) => `<b>${esc(this._friendly(a))}</b>`).join(", ")));
      }
    }
    return msgs.map((m) => `<div class="warn-box" style="margin:6px 0">⚠ ${m}</div>`).join("");
  }

  /** Status LEDs: only the Pi's GPIO LEDs (Led 1–4 …) and the LEDs on Sequencer's Zigbee remote. */
  _ledPicker(z) {
    if (this._ledCands === undefined) {
      this._ledCands = null;
      this._hass.callWS({ type: "sequencer/led_candidates" }).then((r) => { this._ledCands = r.leds || []; this._render(); })
        .catch(() => { this._ledCands = []; this._render(); });
    }
    const chosen = new Set(z.leds || []);
    const cands = this._ledCands || [];
    const candIds = new Set(cands.map((c) => c.entity_id));
    const group = (kind, title) => {
      const list = cands.filter((c) => c.kind === kind);
      if (!list.length) return "";
      return `<div class="lbl" style="margin-top:6px">${title}</div><div class="led-picks">${list.map((c) => { const tk = !chosen.has(c.entity_id) && this._entityTaken(c.entity_id, "led", z);
        return `<label class="led-pick ${chosen.has(c.entity_id) ? "on" : ""}" ${tk ? `style="opacity:.5" title="${esc(T("Används av {0}", tk))}"` : ""}>
        <input type="checkbox" data-zledpick="${esc(c.entity_id)}" ${chosen.has(c.entity_id) ? "checked" : ""} ${tk ? "disabled" : ""}><span class="ledsym"></span>${esc(c.name)}</label>`; }).join("")}</div>`;
    };
    const others = [...chosen].filter((e) => !candIds.has(e));
    return `${this._ledCands === null ? `<div class="hint">${T("Hämtar…")}</div>` : cands.length
        ? group("gpio", T("Led:s på huvudenhet")) + group("remote", T("LED:er på Sequencer-fjärrkontrollen"))
        : `<div class="hint">${T("Inga status-LED:er hittades. Sequencer visar GPIO-LED:er som heter \"Led 1\", \"Led 2\" … och LED:erna på Sequencers Zigbee-fjärrkontroll.")}</div>`}
      ${others.length ? `<div class="lbl" style="margin-top:6px">${T("Andra valda")}</div><div class="chips">${others.map((e) => `<span class="chip">${esc(this._friendly(e))}<button data-act="del-entity" data-ctx="zledother" title="${esc(e)}">×</button></span>`).join("")}</div>` : ""}
      <details style="margin-top:6px" ${this._ledAll ? "open" : ""}><summary class="hint" data-act="led-all">${T("Annan entitet (avancerat)")}</summary>
        <div class="row"><label class="grow">${this._entityField('class="entity-input" data-ctx="zled"', "", { domains: ["light", "switch", "number"], placeholder: "Välj entitet…" })}</label></div></details>`;
  }

  /** An ordinary lamp as status indicator for the group. */
  _statusLightUI(z) {
    const sl = z.status_light || null;
    const st = sl ? this._hass.states[sl.entity_id] : null;
    const modes = st?.attributes?.supported_color_modes || [];
    const color = modes.some((m) => ["rgb", "rgbw", "rgbww", "hs", "xy"].includes(m));
    const hex = (rgb) => "#" + (rgb || [255, 255, 255]).map((v) => Number(v).toString(16).padStart(2, "0")).join("");
    const colorRow = (key, label, def) => `<label class="color-pick">${label}<input type="color" data-zslc="${key}" value="${hex(sl?.[key] || def)}"></label>`;
    const slTaken = sl?.entity_id && this._entityTaken(sl.entity_id, "lamp", z);
    return `<div class="lbl" style="margin-top:14px">${T("Statuslampa (valfritt)")}</div>
      ${slTaken ? `<div class="warn-box" style="margin:4px 0">${T("{0} används också av {1}. En entitet kan bara styras från ett ställe – ta bort den här eller där.", esc(this._friendly(sl.entity_id)), esc(slTaken))}</div>` : ""}
      <div class="hint">${T("En styrbar lampa, t.ex. en skrivbordslampa, som tänds sist när gruppen har startat och släcks sist när den stängts av. Har den färg visar den också vad som händer.")}</div>
      <div class="row"><label class="grow">${this._entityField('data-zsl="1"', sl?.entity_id || "", { domains: ["light", "switch"], placeholder: "" })}</label></div>
      ${sl && color ? `<div class="row" style="gap:16px;flex-wrap:wrap">
          ${colorRow("busy", T("Startar/stänger av"), [255, 140, 0])}${colorRow("ok", T("På"), [0, 200, 0])}${colorRow("fail", T("Misslyckades"), [255, 0, 0])}
          <label>${T("Visa grönt i (s)")}<input type="number" min="0" step="1" data-zslt value="${esc(sl.timeout ?? 0)}" style="width:90px"></label>
          <button class="small" data-act="sl-default" style="align-self:flex-end">${T("Standardfärger")}</button></div>
        <div class="hint">${T("Efter tiden byter lampan till vanligt vitt ljus (0 = behåll färgen). Rött ligger kvar tills gruppen körs igen.")}</div>`
      : sl ? `<div class="hint">${T("Lampan har ingen färg: den tänds när gruppen har startat och släcks när den stängts av.")}</div>` : ""}`;
  }

  _ledLegend() {
    const row = (sym, text) => `<div>${sym}<span>${text}</span></div>`;
    return `<div class="hint legend" style="margin-top:8px">
      ${row('<span class="ledsym slow"></span>', T("blinkar långsamt – sekvensen körs"))}
      ${row('<span class="ledsym"></span>', T("lyser – gruppen är igång"))}
      ${row('<span class="ledsym fast"></span>', T("blinkar snabbt – fel, tills gruppen körs igen"))}
      ${row('<span class="legend-sym">⚠</span>', T("delad LED: lyser så länge någon av grupperna är igång, fel prioriteras"))}
    </div>`;
  }

  _ledAfterStop(z) {
    const cur = z.led_after_stop === "same" ? "confirm" : z.led_after_stop || "direct";
    const opts = [["direct", T("Släck direkt")], ["confirm", T("Lys en kort stund som bekräftelse, sedan släck")]];
    return `<label class="grow">${T("Efter lyckad avstängning")}<select data-zf="led_after_stop">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${cur === "confirm" ? `<label>${T("Bekräftelse (s)")}<input type="number" min="1" max="600" step="1" data-zf="led_confirm_seconds" value="${esc(z.led_confirm_seconds ?? 10)}" style="width:90px"></label>` : ""}`;
  }

  _chips(list, ctx, domains = null, placeholder = "Lägg till entitet…") {
    return `<div class="chips">${(list || []).map((e, i) => `<span class="chip">${esc(this._friendly(e))}
      <button data-act="del-entity" data-ctx="${ctx}" data-i="${i}" title="${esc(e)}">×</button></span>`).join("")}
      ${this._entityField(`class="entity-input" data-ctx="${ctx}"`, "", { domains, placeholder })}</div>`;
  }

  _waitEditor(n, key, titleSv) {
    const title = T(titleSv);
    const w = n[key];
    const conds = w?.conditions || [];
    const summary = conds.length ? ` (${T("{0} villkor", conds.length)})` : "";
    return `<details ${conds.length ? "open" : ""}><summary>${title}${summary}</summary>
      ${conds.map((c, i) => `<div class="cond" data-wpath="${key}" data-ci="${i}">
        ${this._entityField('data-cf="entity_id"', c.entity_id, { placeholder: "Entitet" })}
        <input data-cf="attribute" value="${esc(c.attribute || "")}" placeholder="${T("attribut")}" style="width:84px">
        <span>=</span><input data-cf="state" value="${esc(c.state || "")}" placeholder="on" style="width:84px">
        <button class="icon" data-act="del-cond" title="${T("Ta bort")}">✕</button></div>`).join("")}
      <button class="small" data-act="add-cond" data-wpath="${key}">${T("+ Villkor")}</button>
      ${this._learnBox(`cond:${key}`, `${ICON_WATCH}${T("Bevaka status")}`, "Använd")}
      ${conds.length ? `<div class="row" style="margin-top:8px">
        <label>${T("Krav")}<select data-wf="mode" data-wpath="${key}"><option value="all" ${w.mode !== "any" ? "selected" : ""}>${T("Alla (X och Y)")}</option><option value="any" ${w.mode === "any" ? "selected" : ""}>${T("Något (X eller Y)")}</option></select></label>
        <label>Max (s)<input type="number" min="1" data-wf="timeout" data-wpath="${key}" value="${esc(w.timeout ?? 60)}" style="width:76px"></label>
        <label>${T("Om tiden går ut")}<select data-wf="on_timeout" data-wpath="${key}"><option value="continue" ${w.on_timeout !== "abort" ? "selected" : ""}>${T("Fortsätt ändå")}</option><option value="abort" ${w.on_timeout === "abort" ? "selected" : ""}>${T("Avbryt sekvensen")}</option></select></label></div>
        <div class="hint">${T("Flera värden separeras med komma, t.ex. <code>on,playing</code>. Tomt värde = vad som helst utom otillgänglig. Attribut är valfritt.")}</div>` : ""}
    </details>`;
  }

  /* ----------------------------------------------------------- tab: rules */
  _rulesTab() {
    const cfg = this._draft;
    const name = (id) => esc(cfg.nodes.find((n) => n.id === id)?.name || "?");
    const opts = (sel) => cfg.nodes.map((n) => `<option value="${esc(n.id)}" ${sel === n.id ? "selected" : ""}>${esc(n.name || "?")}</option>`).join("");
    if (!cfg.nodes.length) return `<div class="content">${this._subNav()}<div class="card empty">${T("Lägg till utrustning i <b>Schema</b> först.")}</div></div>`;
    const waitText = (w) => w?.conditions?.length
      ? w.conditions.map((c) => `${esc(this._friendly(c.entity_id))}${c.attribute ? "." + esc(c.attribute) : ""} = ${esc(c.state || T("något"))}`).join(w.mode === "any" ? ` <b>${T("eller")}</b> ` : ` <b>${T("och")}</b> `) + ` <small>(max ${fmtSec(w.timeout ?? 60)} s)</small>`
      : `<span class="hint">–</span>`;
    const ord = order(cfg);
    return `<div class="content">${this._subNav()}
      <div class="card"><h2>${T("Ordning")}</h2>
        <div class="hint">${T("\"A startas före B\" betyder också att A stängs av <i>efter</i> B. Reglerna är samma sak som pilarna i flödesschemat.")}</div>
        ${cfg.edges.map((e, i) => `<div class="rule"><span class="t">${T("<b>{0}</b> startas före <b>{1}</b> och stängs av efter", name(e.from), name(e.to))}</span>
          <button class="small danger" data-act="del-rule" data-i="${i}">${T("Ta bort")}</button></div>`).join("") || `<div class="hint" style="margin:10px 0">${T("Inga regler ännu.")}</div>`}
        <div class="row" style="margin-top:12px">
          <label class="grow">${T("Utrustning")}<select id="rule-a">${opts(cfg.nodes[0]?.id)}</select></label>
          <span style="padding-bottom:9px">${T("startas alltid före")}</span>
          <label class="grow">${T("Utrustning")}<select id="rule-b">${opts(cfg.nodes[1]?.id)}</select></label>
          <button class="primary" data-act="add-rule">${T("Lägg till regel")}</button>
        </div>
      </div>
      <div class="card"><h2>${T("Prioritet, fördröjningar och villkor")}</h2>
        <div class="hint">${T("\"Alltid först\" passar t.ex. en mixer eller strömfördelare: den startas före allt annat och stängs av sist. \"Alltid sist\" passar slutsteg.")}</div>
        <div style="overflow-x:auto"><table class="rules"><tr><th>${T("Utrustning")}</th><th>${T("Prioritet")}</th><th>${T("Vänta efter på (s)")}</th><th>${T("Vänta efter av (s)")}</th><th>${T("Väntar innan påslag på")}</th><th></th></tr>
        ${cfg.nodes.map((n) => `<tr data-rowid="${esc(n.id)}"><td><b>${esc(n.name || "?")}</b></td>
          <td data-label="${T("Prioritet")}"><select data-rr="rank">${["first", "normal", "last"].map((r) => `<option value="${r}" ${(n.rank || "normal") === r ? "selected" : ""}>${T(RANK_LABEL[r])}</option>`).join("")}</select></td>
          <td data-label="${T("Vänta efter på (s)")}"><input type="number" min="0" step="0.5" data-rr="delay_on" value="${esc(n.delay_on || 0)}"></td>
          <td data-label="${T("Vänta efter av (s)")}"><input type="number" min="0" step="0.5" data-rr="delay_off" value="${esc(n.delay_off || 0)}"></td>
          <td data-label="${T("Väntar på")}">${waitText(n.wait_on)}</td>
          <td><button class="small" data-act="edit-node" data-id="${esc(n.id)}">${T("Villkor…")}</button></td></tr>`).join("")}
        </table></div>
      </div>
      <div class="card"><h2>${T("Resultat")}</h2>
        <div class="preview"><b>${T("Startordning (allt):")}</b> ${ord.map((id) => name(id)).join(" → ")}<br>
        <b>${T("Avstängning (allt):")}</b> ${[...ord].reverse().map((id) => name(id)).join(" → ")}</div>
        <div class="hint" style="margin-top:8px">${T("En grupp kör bara den del av ordningen som den behöver. Se fliken Sekvenser.")}</div>
      </div></div>`;
  }

  /* ----------------------------------------------------------- tab: zones */
  _zonesTab() {
    const cfg = this._draft;
    const z = cfg.zones.find((x) => x.id === this._sel.zone && !x.standalone);
    const list = cfg.zones.filter((x) => !x.standalone).map((x, i) => `<div class="list-item ${x.id === this._sel.zone ? "sel" : ""}" data-act-item="zone" data-id="${esc(x.id)}">
      <span class="sw" style="background:${x.color || ZONE_COLORS[i % 8]}"></span><span class="t">${esc(x.name)}<small>${T("{0} enheter", zoneNeeds(cfg, x.id).size)}${x.custom ? T(" · sekvens anpassad") : ""}</small></span>
      ${x.custom ? `<span class="dotw ${seqOutdated(cfg, x) ? "o" : "y"}"></span>` : ""}</div>`).join("");
    const listCard = `<div class="card side-left"><h2>${T("Grupper")}</h2>${list || `<div class="hint">${T("Inga grupper ännu.")}</div>`}
        <div class="btns"><button class="primary" data-act="add-zone">${T("+ Ny grupp")}</button></div></div>`;
    if (this._mobile) {
      return `<div class="content">${listCard}<div class="card pad0">${this._diagram("draft")}</div>
        ${z ? `<div class="sheet"><div class="sheet-head"><button data-act="close-zone">‹ ${T("Tillbaka")}</button><b>${esc(z.name)}</b></div>
          <div class="sheet-body">${this._zoneEditor(z)}<div class="card pad0">${this._diagram("draft", { highlight: z.id, dimOthers: true })}</div></div></div>` : ""}</div>`;
    }
    return `<div class="content wide"><div class="flow-layout">
      ${listCard}
      <div class="grow">${z ? this._zoneEditor(z) : `<div class="card empty">${T("En grupp är t.ex. en sal, aulan eller läktaren. Välj vilken utrustning den behöver. Det som krävs före (enligt flödesschemat) tas med automatiskt, och utrustning som delas med en annan grupp som är igång stängs inte av.")}</div>`}
        <div class="card pad0">${this._diagram("draft", { highlight: z?.id, dimOthers: !!z })}</div></div>
    </div></div>`;
  }

  _zoneEditor(z) {
    const cfg = this._draft;
    const all = closure(cfg, [z.id]);
    const others = cfg.zones.filter((o) => o.id !== z.id);
    const sharedWith = (nid) => others.filter((o) => zoneNeeds(cfg, o.id).has(nid)).map((o) => o.name);
    const nodes = Object.fromEntries(cfg.nodes.map((n) => [n.id, n]));
    const seq = zoneSteps(cfg, z, "start").map((s) => s.node).filter((id) => nodes[id]);
    const startTxt = seq.map((id) => esc(nodes[id].name || "?")).join(" → ");
    return `<div class="card">
      <div class="row"><label class="grow">${T("Namn")}<input data-zf="name" value="${esc(z.name)}" placeholder="${T("T.ex. Stora salen")}"></label>
        ${this._iconButton(z)}</div>
      ${this._iconChooser(z)}
      <div class="lbl">${T("Färg")}</div>
      <div class="swatches">${ZONE_COLORS.map((c) => `<button class="swatch ${z.color === c ? "sel" : ""}" style="background:${c}" data-act="zone-color" data-color="${c}"></button>`).join("")}</div>
      <div class="lbl">${T("Utrustning som gruppen behöver")}</div>
      <div class="hint" style="margin-bottom:8px">${T("Välj det som är unikt för gruppen, t.ex. salens slutsteg. Det som måste vara igång före tas med automatiskt (streckad ram).")}</div>
      <div class="pick-grid">${cfg.nodes.map((n) => {
        const on = z.nodes.includes(n.id); const auto = !on && all.has(n.id); const sh = sharedWith(n.id);
        return `<label class="pick ${on ? "on" : ""} ${auto ? "auto" : ""}"><input type="checkbox" data-zn="${esc(n.id)}" ${on ? "checked" : ""}>
          ${(IMAGES[n.image] || IMAGES.generic)[1]}<span>${esc(n.name || "?")}${auto ? `<small>${T("automatiskt")}</small>` : ""}${sh.length ? `<small>${T("delas med {0}", esc(sh.join(", ")))}</small>` : ""}</span></label>`;
      }).join("")}</div>
      <div class="lbl">${T("Status-LED (valfritt)")}</div>
      ${this._ledPicker(z)}
      ${this._ledConflicts(z)}
      <div class="row">${this._ledAfterStop(z)}</div>
      ${this._ledLegend()}
      ${this._statusLightUI(z)}
      <div class="lbl">${T("Sekvens")}</div>
      <div class="preview">${z.custom ? `<span class="dotw ${seqOutdated(cfg, z) ? "o" : "y"}"></span> <b>${T("Anpassad för hand")}</b>${seqOutdated(cfg, z) ? T(" – gruppen eller reglerna har ändrats efter att du ändrade sekvensen") : ""}` : T("<b>Automatisk</b> – byggs av reglerna")}<br>
        ${seq.length ? `${T("Start:")} ${startTxt}` : T("Välj utrustning ovan.")}
        <div class="btns" style="margin-top:8px"><button class="small" data-act="goto-seq" data-id="${esc(z.id)}">${T("Visa och ändra sekvensen →")}</button></div></div>
      <div class="hint" style="margin-top:6px">${T("Utrustning som redan är igång (t.ex. för en annan grupp) hoppas över vid start.")}</div>
      <div class="btns"><button class="danger small" data-act="del-zone">${T("Ta bort grupp")}</button></div>
    </div>`;
  }

  /* ------------------------------------------------------ tab: sequences */
  _seqsTab() {
    const cfg = this._draft;
    const z = cfg.zones.find((x) => x.id === this._sel.seq);
    const item = (x, i) => {
      const dot = x.custom && !x.standalone ? `<span class="dotw ${seqOutdated(cfg, x) ? "o" : "y"}" title="${seqOutdated(cfg, x) ? T("Gruppen har ändrats") : T("Anpassad för hand")}"></span>` : "";
      const sub = x.standalone ? T("Egen sekvens") : x.custom ? T("Grupp · anpassad") : T("Grupp · automatisk");
      return `<div class="list-item ${x.id === this._sel.seq ? "sel" : ""}" data-act-item="seq" data-id="${esc(x.id)}">
        <span class="sw" style="background:${x.color || ZONE_COLORS[i % 8]}"></span><span class="t">${esc(x.name)}<small>${sub} · ${T("{0} steg", zoneSteps(cfg, x, "start").length)}</small></span>${dot}</div>`;
    };
    const groups = cfg.zones.map((x, i) => [x, i]).filter(([x]) => !x.standalone);
    const own = cfg.zones.map((x, i) => [x, i]).filter(([x]) => x.standalone);
    const listCard = `<div class="card side-left"><h2>${T("Sekvenser")}</h2>
      ${groups.length ? `<div class="lbl" style="margin-top:0">${T("Från grupper")}</div>${groups.map(([x, i]) => item(x, i)).join("")}` : ""}
      ${own.length ? `<div class="lbl">${T("Egna")}</div>${own.map(([x, i]) => item(x, i)).join("")}` : ""}
      ${!cfg.zones.length ? `<div class="hint">${T("Skapa grupper så får de sekvenser automatiskt, eller gör en egen sekvens för hand.")}</div>` : ""}
      <div class="btns"><button class="primary" data-act="add-seq">${T("+ Ny egen sekvens")}</button></div>
      <div class="hint legend" style="margin-top:10px"><div><span class="dotw y"></span><span>${T("sekvensen är ändrad för hand")}</span></div>
        <div><span class="dotw o"></span><span>${T("ändrad för hand, men gruppen eller reglerna har ändrats efteråt – kontrollera sekvensen")}</span></div></div></div>`;
    const editor = z ? this._seqEditor(z) : `<div class="card empty">${T("Varje grupp får en sekvens automatiskt utifrån reglerna. Du kan justera den för hand – då markeras den med en gul prick. Du kan också skapa egna sekvenser helt utan grupper.")}</div>`;
    if (this._mobile) {
      return `<div class="content">${listCard}${z ? `<div class="sheet"><div class="sheet-head"><button data-act="close-seq">‹ ${T("Tillbaka")}</button><b>${esc(z.name)}</b></div>
        <div class="sheet-body">${editor}</div></div>` : ""}</div>`;
    }
    return `<div class="content wide"><div class="flow-layout">${listCard}<div class="grow">${editor}</div></div></div>`;
  }

  _seqEditor(z) {
    const cfg = this._draft;
    const nodes = Object.fromEntries(cfg.nodes.map((n) => [n.id, n]));
    let head = "";
    if (z.standalone) {
      head = `<div class="row"><label class="grow">${T("Namn")}<input data-zf="name" value="${esc(z.name)}" placeholder="${T("T.ex. Gudstjänst")}"></label>
          ${this._iconButton(z)}</div>
        ${this._iconChooser(z)}
        <div class="swatches" style="margin-bottom:6px">${ZONE_COLORS.map((c) => `<button class="swatch ${z.color === c ? "sel" : ""}" style="background:${c}" data-act="zone-color" data-color="${c}"></button>`).join("")}</div>
        <details><summary>${T("Status-LED")}</summary>${this._ledPicker(z)}
          ${this._ledConflicts(z)}
          <div class="row">${this._ledAfterStop(z)}</div>${this._ledLegend()}${this._statusLightUI(z)}</details>`;
    } else {
      head = `<div class="row-between"><h2 style="margin:0">${esc(z.name)}</h2><button class="small" data-act="goto-zone" data-id="${esc(z.id)}">${T("Gruppens utrustning →")}</button></div>`;
      if (!z.custom) head += `<div class="banner" style="background:var(--secondary-background-color)">${T("<b>Automatisk.</b> Byggs av reglerna och gruppens utrustning och uppdateras av sig själv. Ändrar du något nedan blir den anpassad.")}</div>`;
      else if (seqOutdated(cfg, z)) {
        const auto = autoStart(cfg, z.id); const have = new Set(z.custom.start.filter((s) => !isMoment(s)).map((s) => s.node));
        const missing = auto.filter((n) => !have.has(n)); const extra = [...have].filter((n) => !auto.includes(n));
        head += `<div class="banner o"><span class="dotw o"></span> ${T("<b>Gruppen eller reglerna har ändrats</b> sedan du anpassade sekvensen.")}
          ${missing.length ? `<br>${T("Saknas: {0}", missing.map((n) => esc(nodes[n]?.name || "?")).join(", "))}` : ""}
          ${extra.length ? `<br>${T("Ingår inte längre automatiskt: {0}", extra.map((n) => esc(nodes[n]?.name || "?")).join(", "))}` : ""}
          ${!missing.length && !extra.length ? `<br>${T("Den automatiska ordningen har ändrats.")}` : ""}
          <div class="btns" style="margin-top:6px">${missing.length ? `<button class="small primary" data-act="seq-addmissing">${T("Lägg till saknade på föreslagen plats")}</button>` : ""}
          <button class="small" data-act="seq-ignore">${T("Behåll min version")}</button><button class="small" data-act="seq-reset">${T("Återställ till automatisk")}</button></div></div>`;
      } else head += `<div class="banner y"><span class="dotw y"></span> ${T("<b>Anpassad för hand.</b> Uppdateras inte längre automatiskt.")} <button class="small" data-act="seq-reset" style="margin-left:6px">${T("Återställ till automatisk")}</button></div>`;
    }
    const section = (which, titleSv, hintSv) => {
      const title = T(titleSv), hint = T(hintSv);
      const steps = zoneSteps(cfg, z, which);
      const warns = ruleWarnings(cfg, steps, which);
      const others = cfg.zones.filter((o) => o.id !== z.id);
      const rows = steps.map((st, i) => {
        const last = i === steps.length - 1;
        if (isMoment(st)) return this._momentRow(z, st, which, i, last, steps);
        const n = nodes[st.node]; if (!n) return "";
        const def = which === "start" ? n.delay_on : n.delay_off;
        const wait = which === "start" ? n.wait_on : n.wait_off;
        const shared = which === "stop" ? others.filter((o) => zoneNeeds(cfg, o.id).has(n.id)).map((o) => o.name) : [];
        return `<div class="step" data-which="${which}" data-i="${i}"><span class="num">${i + 1}</span>${(IMAGES[n.image] || IMAGES.generic)[1]}
          <span class="t">${esc(n.name || "?")}
            ${wait?.conditions?.length ? `<small>⏳ ${T("väntar på villkor först")}</small>` : ""}
            ${(warns[n.id] || []).map((w) => `<small class="w">⚠ ${T("{0} – körs ändå i din ordning", esc(w))}</small>`).join("")}
            ${shared.length ? `<small>${T("Delas med {0}", esc(shared.join(", ")))} – ${st.force ? T("<b>stängs alltid av</b>") : T("hoppas över om den är igång")}</small>` : ""}</span>
          ${last ? "" : `<label style="flex-direction:row;align-items:center;gap:4px">${T("vänta")}<input type="number" min="0" step="0.5" data-sd="1" value="${st.delay ?? ""}" placeholder="${fmtSec(def || 0)}">s</label>`}
          ${which === "stop" && shared.length ? `<label style="flex-direction:row;align-items:center;gap:4px;font-size:12px"><input type="checkbox" data-sforce="1" ${st.force ? "checked" : ""}>${T("stäng alltid av")}</label>` : ""}
          <button class="icon" data-act="seq-up" ${i === 0 ? "disabled" : ""} title="${T("Flytta upp")}">▲</button>
          <button class="icon" data-act="seq-down" ${last ? "disabled" : ""} title="${T("Flytta ned")}">▼</button>
          <button class="icon" data-act="seq-del" title="${T("Ta bort steg")}">✕</button></div>`;
      }).join("");
      const have = new Set(steps.map((s) => s.node));
      const avail = cfg.nodes.filter((n) => !have.has(n.id));
      return `<h3>${title}</h3><div class="hint" style="margin-bottom:6px">${hint}</div>
        <div class="steps">${rows || `<div class="step"><span class="hint">${T("Inga steg.")}</span></div>`}</div>
        <div class="row" style="margin-top:8px">
          ${avail.length ? `<select data-seqadd="${which}"><option value="">${T("+ Lägg till utrustning…")}</option>${avail.map((n) => `<option value="${esc(n.id)}">${esc(n.name || "?")}</option>`).join("")}</select>` : ""}
          <select data-momadd="${which}"><option value="">${T("+ Lägg till moment…")}</option>${MOMENT_TYPES.map(([v, l]) => `<option value="${v}">${T(l)}</option>`).join("")}</select></div>`;
    };
    return `<div class="card">${head}
      <div class="hint">${T("Moment (färg, paus, DMX-scen …) följer inga regler och ger aldrig varningar. I en automatisk sekvens låser de den inte heller – den fortsätter följa reglerna.")}</div>
      ${section("start", "Start", "Det som redan är igång (t.ex. från en annan sal) hoppas över, och sekvensen fortsätter direkt. Tomt väntefält = utrustningens standard.")}
      ${section("stop", "Avstängning", "Utrustning som en annan grupp eller sekvens fortfarande använder hoppas över – om du inte kryssar i ”stäng alltid av”.")}
      ${z.standalone ? `<div class="btns" style="margin-top:16px"><button class="danger small" data-act="del-seq">${T("Ta bort sekvensen")}</button></div>` : ""}</div>`;
  }

  _momentRow(z, st, which, i, last, steps) {
    const type = momentType(st);
    const open = this._openStep === st.id;
    const auto = !z.custom;
    let summary = "";
    if (type === "pause") summary = `${fmtSec(st.delay ?? 0)} s`;
    else if (type === "wait") { const c = st.wait.conditions[0] || {}; summary = `${this._friendly(c.entity_id || "?")} = ${c.state || T("något")} (max ${fmtSec(st.wait.timeout ?? 60)} s)`; }
    else if (type === "light") summary = `${(st.entities || []).map((e) => this._friendly(e)).join(", ") || T("ingen lampa vald")} · ${st.spec.brightness ?? 100} %${st.spec.color_mode === "rgb" ? ` · <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${esc(st.spec.rgb)}"></span>` : st.spec.color_mode === "temp" ? ` · ${st.spec.kelvin} K` : ""}`;
    else if (type === "dmx") summary = `${esc(st.spec.channels || T("inga kanaler"))}`;
    else if (type === "service") summary = esc(st.spec.service || T("ingen tjänst vald"));
    else summary = (st.entities || []).map((e) => esc(this._friendly(e))).join(", ") || T("ingen entitet vald");
    const row = `<div class="step" data-which="${which}" data-i="${i}" data-mid="${esc(st.id)}" style="background:color-mix(in srgb, var(--primary-color) 5%, transparent)">
      <span class="num" style="background:var(--secondary-text-color)">${i + 1}</span><span style="font-size:20px;width:34px;text-align:center">${MOMENT_ICON[type] || "•"}</span>
      <span class="t"><span translate="no">${esc(st.name || T("Moment"))}</span><small>${T("Moment")} · ${summary}</small></span>
      ${type !== "pause" && !last ? `<label style="flex-direction:row;align-items:center;gap:4px">${T("vänta")}<input type="number" min="0" step="0.5" data-sd="1" value="${st.delay ?? ""}" placeholder="0">s</label>` : ""}
      ${type === "pause" ? `<label style="flex-direction:row;align-items:center;gap:4px">${T("längd")}<input type="number" min="0" step="0.5" data-sd="1" value="${st.delay ?? 0}">s</label>` : ""}
      <button class="small" data-act="mom-edit">${open ? T("Klar") : T("Ändra")}</button>
      ${auto ? "" : `<button class="icon" data-act="seq-up" ${i === 0 ? "disabled" : ""}>▲</button><button class="icon" data-act="seq-down" ${last ? "disabled" : ""}>▼</button>`}
      <button class="icon" data-act="seq-del" title="${T("Ta bort moment")}">✕</button></div>`;
    if (!open) return row;
    let body = `<label>${T("Namn")}<input data-mf="name" value="${esc(st.name || "")}"></label>`;
    if (auto) {
      const base = steps.filter((x) => !isMoment(x));
      const entry = (z.extras?.[which] || []).find((e) => e.step === st || e.step.id === st.id);
      body += `<label style="margin-top:8px">${T("Placering")}<select data-mf="__after"><option value="">${T("Först")}</option>${base.map((b) => `<option value="${esc(b.node)}" ${entry?.after === b.node ? "selected" : ""}>${T("Efter {0}", esc(this._draft.nodes.find((n) => n.id === b.node)?.name || "?"))}</option>`).join("")}</select></label>`;
    }
    if (type === "wait") {
      const c = st.wait.conditions[0];
      body += `<div class="row" style="margin-top:8px"><label class="grow">${T("Entitet")}${this._entityField('data-mf="wait.conditions.0.entity_id"', c.entity_id)}</label>
        <label>${T("Attribut")}<input data-mf="wait.conditions.0.attribute" value="${esc(c.attribute || "")}" style="width:100px"></label>
        <label>${T("= värde")}<input data-mf="wait.conditions.0.state" value="${esc(c.state || "")}" style="width:100px"></label>
        <label>Max (s)<input type="number" min="1" data-mf="wait.timeout" value="${esc(st.wait.timeout ?? 60)}" style="width:80px"></label></div>`;
    } else if (type !== "pause") {
      if (type !== "dmx" && type !== "service") body += `<div class="lbl">${T("Entiteter")}</div>${this._chips(st.entities, "step", type === "light" ? ["light"] : null)}`;
      if (type === "service") body += `<label style="margin-top:8px">${T("Tjänst")}<input data-mf="spec.service" list="services" value="${esc(st.spec.service || "")}" placeholder="${T("t.ex. scene.turn_on")}"></label>
        <label style="margin-top:8px">${T("Data (JSON)")}<textarea data-mf="spec._dataText">${esc(st.spec._dataText || "")}</textarea></label>`;
      body += this._actionFields(st, "spec", st.spec.action, st.spec, "data-mf");
    }
    return row + `<div class="step" style="display:block;padding:10px 14px 14px 52px">${body}</div>`;
  }

  _openStepObj() {
    const z = this._curZone(); if (!z || !this._openStep) return null;
    for (const which of ["start", "stop"]) {
      const list = z.custom ? z.custom[which] : (z.extras?.[which] || []).map((e) => e.step);
      const st = list.find((x) => x.id === this._openStep); if (st) return st;
    }
    return null;
  }

  _newMoment(type) {
    const st = { kind: "action", id: uid(), name: "", entities: [], spec: { action: "none" }, wait: null, delay: null };
    if (type === "light") Object.assign(st, { name: T("Ljus"), spec: { action: "light", brightness: 100, transition: 2, color_mode: "rgb", rgb: "#ffffff" } });
    if (type === "turn_on") Object.assign(st, { name: T("Slå på"), spec: { action: "turn_on" } });
    if (type === "turn_off") Object.assign(st, { name: T("Stäng av"), spec: { action: "turn_off" } });
    if (type === "pause") Object.assign(st, { name: T("Paus"), delay: 5 });
    if (type === "wait") Object.assign(st, { name: T("Vänta tills…"), wait: { mode: "all", timeout: 60, on_timeout: "continue", conditions: [{ entity_id: "", attribute: "", state: "on" }] } });
    if (type === "dmx") Object.assign(st, { name: T("DMX-scen"), spec: { action: "dmx", protocol: "artnet", universe: 0, host: "", channels: "", fade: 2 } });
    if (type === "service") Object.assign(st, { name: T("Tjänst"), spec: { action: "service", service: "", _dataText: "" } });
    return st;
  }

  _ensureCustom(z) {
    if (z.custom) return;
    const a = autoStart(this._draft, z.id);
    const mk = (ids, which) => mergeExtras(ids.map((n) => ({ node: n, delay: null, force: false })), z.extras?.[which] || []);
    z.custom = { start: mk(a, "start"), stop: mk([...a].reverse(), "stop"), base_start: a, base_stop: [...a].reverse() };
    z.extras = null;
  }

  _momWhich(z, id) { return (z.extras?.start || []).some((e) => e.step.id === id) ? "start" : "stop"; }

  _curZone() {
    const id = this._tab === "seqs" ? this._sel.seq : this._sel.zone;
    return this._draft.zones.find((x) => x.id === id);
  }

  /* --------------------------------------------------------- tab: remotes */
  _remotesTab() {
    const cfg = this._draft;
    const r = cfg.remotes.find((x) => x.id === this._sel.remote);
    const zname = (id) => id === ALL ? T("Alla grupper") : esc(cfg.zones.find((z) => z.id === id)?.name || "?");
    const title = (x) => x.name || (x.buttons?.[0]?.trigger ? this._triggerText(x.buttons[0]) : T("Namnlös fjärrkontroll"));
    const list = cfg.remotes.map((x) => `<div class="list-item ${x.id === this._sel.remote ? "sel" : ""}" data-act-item="remote" data-id="${esc(x.id)}">
      <span class="t">${esc(title(x))}${x.enabled === false ? ` <small style='display:inline'>(${T("av")})</small>` : ""}
      <small>→ ${zname(x.target)} · ${((x.buttons || []).length === 1 ? T("1 knapp") : T("{0} knappar", (x.buttons || []).length))}</small><small data-rstat="${esc(x.id)}"></small></span></div>`).join("");
    // Never greyed out: things can be set up in any order (a remote without groups controls "All groups").
    const addBtn = `<button class="primary" data-act="add-remote">${T("+ Ny fjärrkontroll")}</button>`;
    const noZone = "";
    if (this._mobile) {
      return `<div class="content"><div class="card"><h2>${T("Fjärrkontroller")}</h2>${list || `<div class="hint">${T("Inga fjärrkontroller ännu. En fjärrkontroll styr en grupp eller sekvens och kan ha flera knappar, t.ex. en för på och en för av.")}</div>`}
        <div class="btns">${addBtn}</div>${noZone}</div>
        ${r ? `<div class="sheet"><div class="sheet-head"><button data-act="close-remote">‹ ${T("Tillbaka")}</button><b>${esc(title(r))}</b></div>
          <div class="sheet-body">${this._remoteEditor(r)}</div></div>` : ""}</div>`;
    }
    return `<div class="content wide"><div class="flow-layout">
      <div class="card side-left"><h2>${T("Fjärrkontroller")}</h2>${list || `<div class="hint">${T("Inga fjärrkontroller ännu.")}</div>`}
        <div class="btns">${addBtn}</div>${noZone}</div>
      <div class="grow">${r ? this._remoteEditor(r) : `<div class="card empty">${T("En fjärrkontroll styr en grupp eller sekvens och kan ha flera knappar – t.ex. en knapp som startar och en som stänger av. Lägg till knappar genom att trycka på dem.")}</div>`}</div>
    </div></div>`;
  }

  _curRemote() { return this._draft.remotes.find((x) => x.id === this._sel.remote); }
  _curBtn() { return this._curRemote()?.buttons?.find((b) => b.id === this._sel.btn); }

  _remoteEditor(r) {
    const cfg = this._draft;
    const learnAction = this._learn?.target?.startsWith("rbtn:") ? this._learn.target.slice(5) : null;
    const actOpts = (cur) => ["start", "stop", "toggle"].map((a) => `<option value="${a}" ${cur === a ? "selected" : ""}>${T(ZONE_ACTION_LABEL[a])}</option>`).join("");
    const rows = (r.buttons || []).map((b) => `<div class="step" data-bid="${esc(b.id)}">
        <select data-baction>${actOpts(b.action)}</select>
        <span class="t">${b.trigger ? esc(this._triggerText(b)) : `<span class="hint">${T("Ingen knapp vald än")}</span>`}
          <small data-rstat="${esc(b.id)}"></small>${(() => { const w = this._pressTaken(b); return w ? `<small style="color:var(--error-color,#db4437)">⚠ ${T("Samma tryck används också på {0}.", esc(w))}</small>` : ""; })()}</span>
        <button class="small ${this._sel.btn === b.id ? "primary" : ""}" data-act="btn-edit" title="${T("Byt knapp eller avancerade inställningar")}">${this._sel.btn === b.id ? T("Klar") : T("Ändra")}</button>
        <button class="icon" data-act="btn-del" title="${T("Ta bort knapp")}">✕</button></div>
      ${this._sel.btn === b.id ? `<div class="step" style="display:block;padding:12px 14px">${this._buttonEditor(b)}</div>` : ""}`).join("");
    const addRow = ["start", "stop", "toggle"].map((a) => `<button class="${learnAction === a ? "primary learn-on" : ""}" data-act="btn-add" data-action="${a}">
      ${ICON_PRESS}${learnAction === a ? T("Lyssnar… {0} s", "<span data-learn-left></span>") : T("+ Knapp för {0}", T(ZONE_ACTION_LABEL[a]).toLowerCase())}</button>`).join("");
    return `<div class="card">
      <div class="row"><label class="grow">${T("Namn")}<input data-rf="name" value="${esc(r.name || "")}" placeholder="${T("T.ex. Fjärr läktaren")}"></label>
        <label style="flex-direction:row;align-items:center;gap:6px;padding-bottom:8px"><input type="checkbox" data-rf="enabled" ${r.enabled !== false ? "checked" : ""}> ${T("Aktiv")}</label></div>
      ${cfg.zones.length ? "" : `<div class="hint" style="margin-bottom:6px">${T("Det finns inga grupper än – fjärrkontrollen styr alla grupper tills du väljer en här.")}</div>`}
      <div class="row"><label class="grow">${T("Styr")}<select data-rf="target">${cfg.zones.map((z) => `<option value="${esc(z.id)}" ${r.target === z.id ? "selected" : ""}>${z.standalone ? T("Sekvens: ") : ""}${esc(z.name)}</option>`).join("")}<option value="${ALL}" ${r.target === ALL ? "selected" : ""}>${T("Alla grupper")}</option></select></label></div>
      ${this._hass.services?.zha?.permit ? `<div class="lbl">${T("Ny Zigbee-fjärrkontroll som inte är parad än?")}</div>${this._zbPairUI(`remote:${r.id}`, T("Para fjärrkontroll"))}` : ""}
      <div class="lbl">${T("Knappar")}</div>
      <div class="steps">${rows || `<div class="step"><span class="hint">${T("Inga knappar än – lägg till nedan.")}</span></div>`}</div>
      <div class="btns">${addRow}</div>
      ${learnAction ? this._learnList("Tryck på knappen på fjärrkontrollen. Det senaste trycket hamnar överst.", "Använd") : `<div class="hint" style="margin-top:6px">${T("Klicka på en av knapparna ovan och tryck sedan på fjärrkontrollen. Du kan lägga till flera knappar som gör samma sak.")}</div>`}
      <div class="btns" style="margin-top:20px"><button class="small" data-act="btn-add-manual">${T("+ Lägg till manuellt (avancerat)")}</button>
        <span style="flex:1"></span><button class="danger small" data-act="del-remote">${T("Ta bort fjärrkontrollen")}</button></div>
      <div class="hint" style="margin-top:8px">${T("Ändringar börjar gälla när du sparar.")}</div></div>`;
  }

  /** Change button / advanced settings for one button. */
  _buttonEditor(b) {
    const kind = this._rkind || "learn";
    const t = b.trigger;
    const kinds = [["learn", `${ICON_PRESS}${T("Lyssna")}`], ["device", T("Enhet")], ["entity", T("Entitet")], ["event", T("Avancerat")]];
    let body = "";
    if (kind === "learn") {
      const on = this._learn?.target === "rbtnedit";
      body = `<button class="primary ${on ? "learn-on" : ""}" data-act="learn-toggle" data-target="rbtnedit">${on ? T("Lyssnar… {0} s – klicka för att sluta", "<span data-learn-left></span>") : t ? T("Byt knapp – lyssna igen") : T("Börja lyssna")}</button>
        ${on ? this._learnList("Tryck på knappen på fjärrkontrollen. Det senaste trycket hamnar överst.", "Använd") : ""}`;
    } else if (kind === "device") {
      const devs = Object.values(this._hass.devices || {}).filter((d) => !d.disabled_by)
        .map((d) => ({ id: d.id, name: d.name_by_user || d.name || d.id, area: this._hass.areas?.[d.area_id]?.name }))
        .sort((a, b2) => a.name.localeCompare(b2.name, LANG));
      const devId = t?.platform === "device" || t?.trigger === "device" ? t.device_id : this._pendingDevice;
      const trigs = this._devTriggers;
      const curIdx = trigs ? trigs.findIndex((x) => devId === t?.device_id && ["type", "subtype", "domain", "entity_id"].every((k) => (x[k] ?? null) === (t?.[k] ?? null))) : -1;
      body = `<label>${T("Enhet")}<select data-rdev><option value="">${T("Välj enhet…")}</option>${devs.map((d) => `<option value="${esc(d.id)}" ${d.id === devId ? "selected" : ""}>${esc(d.name)}${d.area ? ` (${esc(d.area)})` : ""}</option>`).join("")}</select></label>
        ${devId ? (trigs ? (trigs.length ? `<label style="margin-top:8px">${T("Knapp / händelse")}<select data-rtrig><option value="">${T("Välj…")}</option>${trigs.map((x, i) => `<option value="${i}" ${i === curIdx ? "selected" : ""}>${esc(this._devTrigLabel(x))}</option>`).join("")}</select></label>`
          : `<div class="hint" style="margin-top:8px">${T("Enheten har inga knapphändelser. Prova Lyssna eller Entitet.")}</div>`) : `<div class="hint" style="margin-top:8px">${T("Hämtar…")}</div>`) : ""}`;
      if (devId && !trigs) this._loadDevTriggers(devId);
    } else if (kind === "entity") {
      const eid = t?.platform === "state" ? [].concat(t.entity_id)[0] : "";
      const st = this._hass.states[eid];
      const isEvent = eid.startsWith("event.");
      body = `<label>${T("Entitet")}${this._entityField("data-rent", eid, { placeholder: "Välj knapp, event eller action-sensor" })}</label>
        ${eid && isEvent ? `<label style="margin-top:8px">${T("Händelsetyp")}<select data-revt><option value="">${T("Alla")}</option>${(st?.attributes.event_types || []).map((x) => `<option value="${esc(x)}" ${b.event_type === x ? "selected" : ""}>${esc(cmdName(x))}</option>`).join("")}</select></label>`
          : eid ? `<label style="margin-top:8px">${T("När läget blir (tomt = varje ändring)")}<input data-rto value="${esc(t?.to ?? "")}" placeholder="${T("t.ex. on, single, 1_single")}"></label>` : ""}`;
    } else {
      body = `<label>${T("Händelsetyp")}<input data-revname value="${esc(t?.platform === "event" ? t.event_type : "")}" placeholder="${T("t.ex. zha_event, deconz_event, hue_event")}"></label>
        <label style="margin-top:8px">${T("Händelsedata som ska matcha (JSON)")}<textarea data-revdata placeholder='{"device_ieee": "…", "command": "on"}'>${esc(b._dataText || "")}</textarea></label>`;
    }
    return `<div class="seg" style="margin-top:0">${kinds.map(([k, l]) => `<button class="${kind === k ? "sel" : ""}" data-act="rkind" data-kind="${k}">${l}</button>`).join("")}</div>${body}`;
  }

  _devTrigLabel(x) {
    const ent = x.entity_id && this._hass.states[x.entity_id] ? this._friendly(x.entity_id) + ": " : "";
    return `${ent}${pretty(x.type)}${x.subtype ? " – " + pretty(x.subtype) : ""}`;
  }

  _triggerText(r) {
    const t = r.trigger || {};
    const p = t.platform || t.trigger;
    if (p === "device") {
      const d = this._hass.devices?.[t.device_id];
      return `${d ? d.name_by_user || d.name : T("Enhet")}: ${this._devTrigLabel(t)}`;
    }
    if (p === "state") {
      const id = [].concat(t.entity_id)[0];
      return `${this._friendly(id)}${r.event_type ? ` – ${cmdName(r.event_type)}` : t.to != null ? ` – ${cmdName(t.to)}` : T(" (varje ändring)")}`;
    }
    if (p === "event") {
      const { who, what } = this._eventInfo({ event_type: t.event_type, event_data: t.event_data || {} });
      return what ? `${who} – ${what}` : who;
    }
    return JSON.stringify(t);
  }

  _deviceFor(d) {
    const devs = this._hass.devices || {};
    if (d.device_id && devs[d.device_id]) return devs[d.device_id];
    const key = d.device_ieee || d.ieee || d.unique_id?.split(":").slice(0, 8).join(":");
    if (!key) return null;
    return Object.values(devs).find((x) => (x.connections || []).some((c) => c[1] === key) || (x.identifiers || []).some((i) => i[1] === key)) || null;
  }

  /** Human description of a learned event: { who, what } */
  _eventInfo(c) {
    const d = c.event_data || {};
    const dev = this._deviceFor(d);
    const who = dev ? dev.name_by_user || dev.name : d.device_ieee || d.id || d.device || d.node_id || d.device_id || "";
    const args = (v) => (Array.isArray(v) && v.length ? `(${v.join(", ")})` : "");
    let parts = [];
    if (c.event_type === "zha_event") {
      parts = [cmdName(d.command), CMD_NAMES[d.command] ? "" : args(d.args), d.endpoint_id > 1 ? T("knapp {0}", d.endpoint_id) : ""];
    } else if (c.event_type === "deconz_event" && Number.isFinite(Number(d.event))) {
      const code = Number(d.event); const btn = Math.floor(code / 1000); const act = DECONZ_ACTIONS[code % 1000];
      parts = [btn ? T("knapp {0}", btn) : "", act ? T(act) : String(code)];
    } else if (c.event_type === "hue_event") {
      parts = [d.subtype ? T("knapp {0}", d.subtype) : "", cmdName(d.type)];
    } else if (c.event_type?.startsWith("zwave_js")) {
      parts = [d.label || d.property_name || d.property, d.property_key_name || d.property_key, d.value ?? d.event_label];
    } else {
      parts = ["command", "action", "click_type", "button", "button_number", "subtype", "type", "event", "value"].filter((k) => d[k] !== undefined && typeof d[k] !== "object").map((k) => cmdName(d[k]));
    }
    return { who: who || T("Okänd enhet"), what: parts.filter((x) => x !== "" && x != null).map(String).join(" · ") };
  }

  _candLabel(c) {
    if (c.kind === "entity") return `<b>${esc(c.name)}</b><br><small>${esc(c.from)} → ${esc(c.to)}</small>`;
    if (c.kind === "event_entity") return `<b>${esc(c.name)}</b> · <b style="color:var(--primary-color)">${esc(cmdName(c.event_type) || T("händelse"))}</b>`;
    if (c.kind === "button") return `<b>${esc(c.name)}</b> ${T("tryckt")}`;
    if (c.kind === "state") return `<b>${esc(c.name)}</b> · <b style="color:var(--primary-color)">${esc(cmdName(c.to))}</b>`;
    const { who, what } = this._eventInfo(c);
    return `<b>${esc(who)}</b>${what ? ` · <b style="color:var(--primary-color)">${esc(what)}</b>` : ""}`;
  }

  async _loadDevTriggers(devId) {
    if (this._devTrigLoading === devId) return;
    this._devTrigLoading = devId;
    try {
      const res = await this._hass.callWS({ type: "device_automation/trigger/list", device_id: devId });
      this._devTriggers = res.map((x) => { const y = { ...x }; delete y.metadata; return y; });
    } catch (e) { this._devTriggers = []; }
    this._devTrigLoading = null;
    this._render();
  }

  /* ------------------------------------------------------------- learning */
  _startLearn(target) {
    this._stopLearn();
    const mode = target.startsWith("rbtn") ? "remote" : "entity";
    this._learn = { target, cands: [], keys: new Set(), until: Date.now() / 1000 + 60 };
    this._learn.unsubP = this._hass.connection.subscribeMessage((c) => {
      if (!this._learn) return;
      const key = c.kind === "entity" ? `${c.entity_id}`
        : c.kind === "event" ? `${c.event_type}|${JSON.stringify(pickKeys(c.event_data || {}, EVENT_KEYS[c.event_type]))}` : JSON.stringify(c);
      const i = this._learn.cands.findIndex((x) => x._key === key);
      const prev = i >= 0 ? this._learn.cands.splice(i, 1)[0] : null;
      this._learn.cands.unshift({ ...c, _key: key, _n: (prev?._n || 0) + 1, _t: Date.now() });
      this._learn.cands = this._learn.cands.slice(0, 25);
      this._render();
    }, { type: "sequencer/learn", mode });
    this._learn.unsubP.catch((e) => { this._toast(errText(e), true); this._learn = null; });
  }
  _stopLearn() {
    if (!this._learn) return;
    this._learn.unsubP?.then((u) => u()).catch(() => {});
    this._learn = null;
  }

  _useLearned(c) {
    const target = this._learn?.target;
    const d = this._draft;
    if (!c || !target) return;
    if (target.startsWith("rbtn:")) {
      const r = this._curRemote();
      const b = { id: uid(), action: target.slice(5) };
      if (!this._useCandidate(c, b, r)) { this._render(); return; }
      r.buttons.push(b);
    } else if (target === "rbtnedit") {
      if (!this._useCandidate(c, this._curBtn(), this._curRemote())) { this._render(); return; }
    } else if (target === "new") {
      const exists = d.nodes.find((n) => (n.entities || []).includes(c.entity_id));
      if (exists) { this._sel.node = exists.id; this._toast(T("{0} finns redan i schemat.", c.name)); }
      else {
        const n = { id: uid(), name: c.name, image: guessImage(c), entities: [c.entity_id], on: { action: "turn_on", _dataText: "" }, off: { action: "turn_off", _dataText: "" },
          delay_on: 2, delay_off: 1, rank: "normal", wait_on: null, wait_off: null, ...this._freeSpot() };
        d.nodes.push(n); this._sel.node = n.id;
      }
      this._stopLearn();
    } else if (target === "node") {
      const n = this._node(this._sel.node);
      const taken = this._entityTaken(c.entity_id, "node", n);
      if (taken) { this._stopLearn(); this._takenToast(c.entity_id, taken); this._render(); return; }
      if (!n.entities.includes(c.entity_id)) n.entities.push(c.entity_id);
      if (!n.name) n.name = c.name;
      if (!n.image || n.image === "generic") n.image = guessImage(c);
      this._stopLearn();
    } else if (target.startsWith("cond:")) {
      const k = target.slice(5); const n = this._node(this._sel.node);
      n[k] ||= { mode: "all", timeout: 60, on_timeout: "continue", conditions: [] };
      n[k].conditions.push({ entity_id: c.entity_id, attribute: "", state: c.to });
      this._stopLearn();
    }
    this._markDirty(); this._render();
  }

  /** Fill button b from a learned candidate; give the remote r a name if it has none. */
  _useCandidate(c, b, r) {
    const prev = { kind: b.kind, trigger: b.trigger, event_type: b.event_type, _dataText: b._dataText };
    if (c.kind === "event_entity") { b.kind = "entity"; b.trigger = { platform: "state", entity_id: [c.entity_id], to: null }; b.event_type = c.event_type || null; }
    else if (c.kind === "button") { b.kind = "entity"; b.trigger = { platform: "state", entity_id: [c.entity_id], to: null }; b.event_type = null; }
    else if (c.kind === "state") { b.kind = "entity"; b.trigger = { platform: "state", entity_id: [c.entity_id], to: c.to }; b.event_type = null; }
    else {
      const data = pickKeys(c.event_data || {}, EVENT_KEYS[c.event_type]);
      b.kind = "event"; b.trigger = { platform: "event", event_type: c.event_type, event_data: data }; b.event_type = null; b._dataText = JSON.stringify(data, null, 2);
    }
    const taken = this._pressTaken(b);
    if (taken) { Object.assign(b, prev); this._stopLearn(); this._pressToast(taken); return false; }
    if (r && !r.name) r.name = c.kind === "event" ? this._eventInfo(c).who : c.name || "";
    this._stopLearn();
    return true;
  }

  /* --------------------------------------------------------------- events */
  _node(id) { return this._draft.nodes.find((n) => n.id === id); }

  async _onClick(ev) {
    const t = ev.target;
    const item = t.closest("[data-act-item]");
    if (item) {
      const kind = item.dataset.actItem;
      if (kind === "zone") { this._sel.zone = item.dataset.id; this._iconOpen = false; }
      if (kind === "seq") this._sel.seq = item.dataset.id;
      if (kind === "remote") { this._sel.remote = item.dataset.id; this._sel.btn = null; this._rkind = null; this._devTriggers = null; this._pendingDevice = null; this._stopLearn(); }
      this._render(); return;
    }

    // diagram clicks (editable)
    const canvas = t.closest(".canvas.editable");
    if (canvas && !t.closest("button")) {
      if (this._suppressClick) { this._suppressClick = false; return; }
      const hit = t.closest("[data-ehit]");
      const nodeEl = t.closest(".node");
      if (hit) { this._sel.edge = { from: hit.dataset.efrom, to: hit.dataset.eto }; this._sel.node = null; }
      else if (nodeEl) { if (this._sel.node !== nodeEl.dataset.id && this._learn?.target !== "new") this._stopLearn(); this._sel.node = nodeEl.dataset.id; this._sel.edge = null; }
      else { this._sel.node = null; this._sel.edge = null; }
      this._render(); return;
    }

    const btn = t.closest("button");
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    const d = this._draft;
    switch (act) {
      case "safe-retry":
        if (!(await this._ask(T("Starta om Sequencer med dina egna inställningar? Om felet finns kvar hamnar du i säkert läge igen efter några försök.")))) return;
        this._hass.callWS({ type: "sequencer/safe_mode/retry" }).then(() => { this._toast(T("Sequencer startas om…")); setTimeout(() => location.reload(), 4000); })
          .catch((e) => this._toast(errText(e), true));
        return;
      case "safe-keep":
        if (!(await this._ask(T("Fortsätta utan dina gamla inställningar? De finns kvar under Säkerhetskopior och kan återställas senare.")))) return;
        this._hass.callWS({ type: "sequencer/safe_mode/keep" }).then(() => { this._safe = null; this._toast(T("Sequencer startas om…")); setTimeout(() => location.reload(), 4000); })
          .catch((e) => this._toast(errText(e), true));
        return;
      case "backup-dl": {
        const id = btn.dataset.id;
        const b = (this._backups || []).find((x) => x.id === id);
        this._hass.callWS({ type: "sequencer/backups/get", backup_id: id }).then((r) => this._settingsFile(r.config, b?.time))
          .catch((e) => this._toast(errText(e), true));
        return;
      }
      case "backup-restore": {
        const id = btn.closest("[data-bid]").dataset.bid;
        if (this._dirty && !(await this._ask(T("Du har osparade ändringar som försvinner. Fortsätta?")))) return;
        if (!(await this._ask(T("Återställa den här säkerhetskopian? Dina nuvarande inställningar sparas först som en ny säkerhetskopia.")))) return;
        this._hass.callWS({ type: "sequencer/backups/restore", backup_id: id }).then((res) => {
          this._config = res.config; this._live = res.state; this._resetDraft(); this._dirty = false;
          this._toast(T("Säkerhetskopian är återställd.")); this._backups = undefined; this._render();
        }).catch((e) => this._toast(errText(e), true));
        return;
      }
      case "backup-create": {
        const note = this.shadowRoot.querySelector("[data-new-backup-name]")?.value || "";
        if (this._dirty) this._toast(T("Obs: osparade ändringar kommer inte med – spara först om de ska ingå."));
        this._hass.callWS({ type: "sequencer/backups/create", note }).then(() => { this._toast(T("Säkerhetskopian är skapad.")); this._loadBackups(); })
          .catch((e) => this._toast(errText(e), true));
        return;
      }
      case "backup-rename": this._renaming = btn.closest("[data-bid]").dataset.bid; this._render();
        setTimeout(() => this.shadowRoot.querySelector("[data-backup-name]")?.focus(), 0); return;
      case "backup-rename-cancel": this._renaming = null; this._render(); return;
      case "backup-rename-save": {
        const id = btn.closest("[data-bid]").dataset.bid;
        const note = this.shadowRoot.querySelector("[data-backup-name]")?.value || "";
        this._hass.callWS({ type: "sequencer/backups/rename", backup_id: id, note }).then(() => { this._renaming = null; this._loadBackups(); })
          .catch((e) => this._toast(errText(e), true));
        return;
      }
      case "backup-del": {
        const id = btn.closest("[data-bid]").dataset.bid;
        this._hass.callWS({ type: "sequencer/backups/delete", backup_id: id }).then(() => this._loadBackups());
        return;
      }
      case "settings-dl": this._settingsFile(this._config); return;
      case "settings-import": { const inp = this.shadowRoot.getElementById("settings-file"); inp.value = ""; inp.click(); return; }
      case "report-open": this._openReport(btn.closest("[data-rid]").dataset.rid); return;
      case "report-dl": if (this._reportOpen) this._downloadReport(this._reportOpen); return;
      case "reload-now": this._retries = 0; this._load(); return;
      case "report-dl-id":
        this._hass.callWS({ type: "sequencer/reports/get", id: btn.dataset.id })
          .then((r) => this._downloadReport(r)).catch((e) => this._toast(errText(e), true));
        return;
      case "report-dl-row":
        this._hass.callWS({ type: "sequencer/reports/get", id: btn.closest("[data-rid]").dataset.rid })
          .then((r) => this._downloadReport(r)).catch((e) => this._toast(errText(e), true));
        return;
      case "report-copy": if (this._reportOpen) navigator.clipboard?.writeText(this._reportText(this._reportOpen)).then(() => this._toast(T("Kopierat"))); return;
      case "report-del": {
        const id = btn.closest("[data-rid]").dataset.rid;
        this._hass.callWS({ type: "sequencer/reports/delete", report_id: id }).then(() => { if (this._reportOpen?.id === id) this._reportOpen = null; this._loadReports(); });
        return;
      }
      case "report-del-all":
        this._hass.callWS({ type: "sequencer/reports/delete", report_id: null }).then(() => { this._reportOpen = null; this._loadReports(); });
        return;
      case "report-new":
        this._hass.callWS({ type: "sequencer/reports/create" }).then(() => this._loadReports()).catch((e) => this._toast(errText(e), true));
        return;
      case "reload-page": location.reload(); return;
      case "set-lang": this._saveLangChoice(btn.dataset.lang === "auto" ? null : btn.dataset.lang); return;
      case "ha-backup": this._haBackupNow(); return;
      case "led-all": this._ledAll = !btn.parentElement.open; return;  // <details> toggles itself; remember it across re-renders
      case "zb-stop": this._zbStop(); return;
      case "zb-again": { const z = this._zb; if (z) this._zbStart(z.target, z.replace); return; }
      case "zb-pair": this._zbStart(btn.dataset.target); return;
      case "zb-do": this._zbDo(btn.dataset.dev, btn.dataset.do); return;
      case "node-replace": { const n = this._node(this._sel.node); if (n) this._nodeReplace(n); return; }
      case "zb-rm": this._zbRemoveClick(btn.closest("[data-zbieee]").dataset.zbieee); return;
      case "zb-rename": { const ieee = btn.closest("[data-zbieee]").dataset.zbieee; const x = (this._zbList || []).find((d) => d.ieee === ieee); if (!x) return; this._zbRename = { ieee, value: x.user_given_name || x.name || "" }; this._render(); this._main.querySelector("[data-zbname]")?.focus(); return; }
      case "zb-rename-save": this._zbRenameSave(); return;
      case "zb-rename-cancel": this._zbRename = null; this._render(); return;
      case "zb-setup": this._nav("/_my_redirect/config_flow_start?domain=zha"); return;
      case "zb-all": this._nav("/config/devices/dashboard?domain=zha"); return;
      case "dev-open": this._nav(`/config/devices/device/${btn.closest("[data-dev]").dataset.dev}`); return;
      case "dev-add-other": this._nav("/config/integrations/dashboard"); return;
      case "plejd-hacs": this._nav("/hacs/dashboard"); return;
      case "plejd-reload": this._plejd = undefined; this._render(); return;
      case "plejd-open": this._nav("/config/integrations/integration/plejd"); return;
      case "cf-start": this._cfStart(); return;
      case "cf-submit": this._cfSubmit(); return;
      case "cf-cancel": this._cfCancel(); return;
      case "hs-show": this._hsShowPw = !this._hsShowPw; this._render(); return;
      case "hs-save": this._hsSave(); return;
      case "ha-backup-settings":
        history.pushState(null, "", "/config/backup/settings");
        window.dispatchEvent(new CustomEvent("location-changed"));
        return;
      case "ha-backup-open":
        history.pushState(null, "", "/config/backup/backups");
        window.dispatchEvent(new CustomEvent("location-changed"));
        return;
      case "conflict-open":
        history.pushState(null, "", `/config/${btn.dataset.domain}/edit/${encodeURIComponent(btn.dataset.edit)}`);
        window.dispatchEvent(new CustomEvent("location-changed"));
        return;
      case "rec-copy": {
        const r = RECOMMENDED.find((x) => x.key === btn.closest("[data-rec]").dataset.rec);
        navigator.clipboard?.writeText(r.yaml).then(() => this._toast(T("YAML kopierad – klistra in i en ny automation (⋮ → Redigera i YAML)."))).catch(() => { this._recShow = r.key; this._render(); });
        return;
      }
      case "rec-show": { const k = btn.closest("[data-rec]").dataset.rec; this._recShow = this._recShow === k ? null : k; this._render(); return; }
      case "conflict-ignore": {
        const id = btn.closest("[data-cid]").dataset.cid;
        (this._ignoredConflicts ||= new Set()).add(id); this._render();
        this._userData("sequencer").then((mine) => this._setUserData("sequencer", { ...(mine || {}), ignored_conflicts: [...this._ignoredConflicts] }));
        return;
      }
      case "sl-default": {
        const z = this._curZone(); if (!z?.status_light) return;
        Object.assign(z.status_light, { busy: [255, 140, 0], ok: [0, 200, 0], fail: [255, 0, 0] }); this._markDirty(); this._render(); return;
      }
      case "settings-close": this._tab = this._prevTab || "control"; this._render(); return;
      case "start-apply": this._startInfo = null; this._applyStartPage(true, true); return;
      case "start-only": this._startInfo = null; this._applyStartPage(true, false); return;
      case "start-restore": this._startInfo = null; this._restoreStartPage(); return;
      case "tab": {
        const next = btn.dataset.tab;
        if (next === "settings" && this._tab === "settings") { this._tab = this._prevTab || "control"; this._hl = null; this._render(); return; }
        if (next === "settings") { this._prevTab = this._tab; this._startInfo = null; this._reports = undefined; this._reportOpen = null; this._backups = undefined; this._haBackup = undefined; this._hs = undefined; this._plejd = undefined; this._cf = null; this._zbList = undefined; this._zbRename = null; }
        this._tab = next; this._hl = null; this._stopLearn(); this._render(); window.scrollTo(0, 0);
        if (next === "control") this._loadConflicts();
        return;
      }
      case "zone":
        try { await this._hass.callWS({ type: "sequencer/zone", zone_id: btn.dataset.id, action: btn.dataset.action }); }
        catch (e) { this._toast(errText(e), true); }
        return;
      case "save": await this._save(); return;
      case "revert": this._resetDraft(); this._sel = { node: null, edge: null, zone: null, remote: null, btn: null }; this._load(); return;
      case "close-bar": this._saveError = null; this._renderSaveBar(); return;

      case "add-node": {
        const n = { id: uid(), name: "", image: "generic", entities: [], on: { action: "turn_on", _dataText: "" }, off: { action: "turn_off", _dataText: "" },
          delay_on: 2, delay_off: 1, rank: "normal", wait_on: null, wait_off: null, ...this._freeSpot() };
        d.nodes.push(n); this._sel.node = n.id; this._sel.edge = null; this._markDirty(); this._render(); return;
      }
      case "close-node": this._sel.node = null; this._stopLearn(); this._render(); return;
      case "del-node": {
        const id = this._sel.node; const n = this._node(id);
        if (!n || !(await this._askDeleteWithDevices(n, n.name || T("utrustningen")))) return;
        d.nodes = d.nodes.filter((x) => x.id !== id);
        d.edges = d.edges.filter((e) => e.from !== id && e.to !== id);
        d.zones.forEach((z) => {
          z.nodes = z.nodes.filter((x) => x !== id);
          if (z.custom) for (const k of ["start", "stop"]) z.custom[k] = z.custom[k].filter((st) => st.node !== id);
        });
        this._sel.node = null; this._markDirty(); this._render(); return;
      }
      case "del-edge":
        d.edges = d.edges.filter((e) => !(e.from === this._sel.edge.from && e.to === this._sel.edge.to));
        this._sel.edge = null; this._markDirty(); this._render(); return;
      case "set-image": { const n = this._node(this._sel.node); n.image = btn.dataset.img; if (!n.name) n.name = T(IMAGES[n.image][0]); this._markDirty(); this._render(); return; }
      case "del-entity": {
        if (btn.dataset.ctx === "zledother") { const z = this._curZone(); z.leds = (z.leds || []).filter((e) => e !== btn.title); this._markDirty(); this._render(); return; }
        const list = this._entityList(btn.dataset.ctx); list.splice(Number(btn.dataset.i), 1); this._markDirty(); this._render(); return;
      }
      case "add-cond": {
        const n = this._node(this._sel.node); const k = btn.dataset.wpath;
        n[k] ||= { mode: "all", timeout: 60, on_timeout: "continue", conditions: [] };
        n[k].conditions.push({ entity_id: n.entities[0] || "", attribute: "", state: "on" });
        this._markDirty(); this._render(); return;
      }
      case "del-cond": {
        const c = btn.closest("[data-ci]"); const n = this._node(this._sel.node); const w = n[c.dataset.wpath];
        w.conditions.splice(Number(c.dataset.ci), 1); if (!w.conditions.length) n[c.dataset.wpath] = null;
        this._markDirty(); this._render(); return;
      }
      case "test-node": {
        const n = this._node(this._sel.node);
        if (btn.dataset.on !== "1" && n.off?.action === "rpc_shutdown" && !(await this._ask(T("Stänga av datorn {0} nu?", n.off.host || ""), { ok: T("Stäng av"), danger: true }))) return;
        try { await this._hass.callWS({ type: "sequencer/node/test", node: this._cleanNode(n), on: btn.dataset.on === "1" }); }
        catch (e) { this._toast(T("Test misslyckades: {0}", errText(e)), true); }
        return;
      }
      case "edit-node": this._tab = "flow"; this._sub = "schema"; this._sel.node = btn.dataset.id; this._sel.edge = null; this._render(); return;

      case "add-rule": {
        const a = this.shadowRoot.getElementById("rule-a").value, b = this.shadowRoot.getElementById("rule-b").value;
        if (a === b) return this._toast("Välj två olika utrustningar.", true);
        if (d.edges.some((e) => e.from === a && e.to === b)) return this._toast("Den regeln finns redan.", true);
        if (wouldCycle(d, a, b)) return this._toast("Det går inte – då skulle reglerna motsäga varandra (en loop).", true);
        d.edges.push({ from: a, to: b }); this._markDirty(); this._render(); return;
      }
      case "del-rule": d.edges.splice(Number(btn.dataset.i), 1); this._markDirty(); this._render(); return;

      case "add-zone": {
        const z = { id: uid(), name: T("Grupp {0}", d.zones.filter((x) => !x.standalone).length + 1), icon: "", color: ZONE_COLORS[d.zones.length % ZONE_COLORS.length], nodes: [], standalone: false, custom: null };
        d.zones.push(z); this._sel.zone = z.id; this._markDirty(); this._render(); return;
      }
      case "del-zone": {
        const z = d.zones.find((x) => x.id === this._sel.zone);
        if (!(await this._ask(T("Ta bort gruppen \"{0}\"?", z.name), { ok: T("Ta bort"), danger: true }))) return;
        d.zones = d.zones.filter((x) => x.id !== z.id);
        d.remotes.forEach((r) => { if (r.target === z.id) r.target = ALL; });
        this._sel.zone = null; this._markDirty(); this._render(); return;
      }
      case "zone-color": this._curZone().color = btn.dataset.color; this._markDirty(); this._render(); return;
      case "icon-open": this._iconOpen = !this._iconOpen; this._iconQuery = ""; this._render(); return;
      case "icon-set": this._curZone().icon = btn.dataset.icon; this._markDirty(); this._render(); return;

      case "add-remote": {
        const r = { id: uid(), name: "", enabled: true, target: d.zones[0]?.id || ALL, buttons: [] };
        d.remotes.push(r); this._sel.remote = r.id; this._sel.btn = null; this._rkind = null; this._devTriggers = null; this._markDirty(); this._render(); return;
      }
      case "btn-add": {
        const target = `rbtn:${btn.dataset.action}`;
        if (this._learn?.target === target) this._stopLearn(); else { this._sel.btn = null; this._startLearn(target); }
        this._render(); return;
      }
      case "btn-add-manual": {
        const b = { id: uid(), action: "toggle", kind: "device", trigger: null, event_type: null, _dataText: "" };
        this._curRemote().buttons.push(b); this._sel.btn = b.id; this._rkind = "device"; this._devTriggers = null; this._pendingDevice = null; this._stopLearn();
        this._markDirty(); this._render(); return;
      }
      case "btn-edit": {
        const id = btn.closest("[data-bid]").dataset.bid;
        this._stopLearn();
        if (this._sel.btn === id) this._sel.btn = null;
        else { this._sel.btn = id; const b = this._curBtn(); this._rkind = b?.kind === "device" ? "device" : "learn"; this._devTriggers = null; this._pendingDevice = null; }
        this._render(); return;
      }
      case "btn-del": {
        const id = btn.closest("[data-bid]").dataset.bid; const r = this._curRemote();
        r.buttons = r.buttons.filter((b) => b.id !== id); if (this._sel.btn === id) this._sel.btn = null;
        this._markDirty(); this._render(); return;
      }
      case "del-remote": {
        const r = d.remotes.find((x) => x.id === this._sel.remote);
        if (!r || !(await this._askDeleteWithDevices(r, r.name || T("fjärrkontrollen")))) return;
        d.remotes = d.remotes.filter((x) => x.id !== this._sel.remote); this._sel.remote = null; this._stopLearn(); this._markDirty(); this._render(); return;
      }
      case "rkind": this._rkind = btn.dataset.kind; if (this._rkind !== "learn") this._stopLearn(); this._render(); return;
      case "learn-toggle":
        if (this._learn?.target === btn.dataset.target) this._stopLearn(); else this._startLearn(btn.dataset.target);
        this._render(); return;
      case "use-learn": this._useLearned(this._learn.cands[Number(btn.dataset.i)]); return;
      case "preset": {
        const obj = btn.dataset.pattr === "data-mf" ? this._openStepObj() : this._node(this._sel.node);
        this._setPath(obj, btn.dataset.path, Number(btn.dataset.v)); this._markDirty(); this._render(); return;
      }
      case "zoom": {
        const sc = this._main.querySelector(".dg-scroll.zoomable .canvas");
        const cur = Number(sc?.dataset.k) || 1;
        this._zoom = btn.dataset.z === "fit" ? null : Math.max(0.3, Math.min(1.6, cur * (btn.dataset.z === "in" ? 1.25 : 0.8)));
        this._fitDiagrams(); return;
      }
      case "unlink": {
        const n = this._node(this._sel.node); const o = btn.dataset.other;
        d.edges = d.edges.filter((e) => !(btn.dataset.dir === "out" ? e.from === n.id && e.to === o : e.from === o && e.to === n.id));
        this._markDirty(); this._render(); return;
      }
      case "close-zone": this._sel.zone = null; this._render(); return;
      case "close-seq": this._sel.seq = null; this._render(); return;
      case "sub": this._sub = btn.dataset.sub; this._render(); return;
      case "goto-seq": this._tab = "seqs"; this._sel.seq = btn.dataset.id; this._render(); window.scrollTo(0, 0); return;
      case "goto-zone": this._tab = "zones"; this._sel.zone = btn.dataset.id; this._render(); window.scrollTo(0, 0); return;
      case "add-seq": {
        const z = { id: uid(), name: T("Sekvens {0}", d.zones.filter((x) => x.standalone).length + 1), icon: "", standalone: true, nodes: [],
          color: ZONE_COLORS[d.zones.length % ZONE_COLORS.length], custom: { start: [], stop: [], base_start: [], base_stop: [] }, leds: [], led_minutes: 30, led_after_stop: "direct" };
        d.zones.push(z); this._sel.seq = z.id; this._markDirty(); this._render(); return;
      }
      case "del-seq": {
        const z = this._curZone(); if (!(await this._ask(T("Ta bort sekvensen \"{0}\"?", z.name), { ok: T("Ta bort"), danger: true }))) return;
        d.zones = d.zones.filter((x) => x.id !== z.id); d.remotes.forEach((r) => { if (r.target === z.id) r.target = ALL; });
        this._sel.seq = null; this._markDirty(); this._render(); return;
      }
      case "seq-reset": { const z = this._curZone(); if (!(await this._ask(T("Återställa till den automatiska sekvensen? Dina ändringar försvinner.")))) return; z.custom = null; this._markDirty(); this._render(); return; }
      case "seq-ignore": { const z = this._curZone(); const a = autoStart(d, z.id); z.custom.base_start = a; z.custom.base_stop = [...a].reverse(); this._markDirty(); this._render(); return; }
      case "seq-addmissing": {
        const z = this._curZone(); const a = autoStart(d, z.id);
        for (const [which, auto] of [["start", a], ["stop", [...a].reverse()]]) {
          const list = z.custom[which];
          auto.forEach((nid, ai) => {
            if (list.some((s) => s.node === nid)) return;
            let pos = 0;
            for (let k = ai - 1; k >= 0; k--) { const j = list.findIndex((s) => s.node === auto[k]); if (j >= 0) { pos = j + 1; break; } }
            list.splice(pos, 0, { node: nid, delay: null, force: false });
          });
        }
        z.custom.base_start = a; z.custom.base_stop = [...a].reverse(); this._markDirty(); this._render(); return;
      }
      case "mom-edit": { const id = btn.closest("[data-mid]").dataset.mid; this._openStep = this._openStep === id ? null : id; this._render(); return; }
      case "seq-up": case "seq-down": case "seq-del": {
        const row = btn.closest("[data-which]"); const z = this._curZone();
        if (act === "seq-del" && row.dataset.mid && !z.custom) {
          z.extras[row.dataset.which] = z.extras[row.dataset.which].filter((e) => e.step.id !== row.dataset.mid);
          this._markDirty(); this._render(); return;
        }
        this._ensureCustom(z);
        const list = z.custom[row.dataset.which]; const i = Number(row.dataset.i);
        if (act === "seq-del") list.splice(i, 1);
        else { const j = act === "seq-up" ? i - 1 : i + 1; [list[i], list[j]] = [list[j], list[i]]; }
        this._markDirty(); this._render(); return;
      }
      case "close-remote": this._sel.remote = null; this._sel.btn = null; this._stopLearn(); this._render(); return;
    }
  }

  /* ------------------------------------------- one entity / one press = one job */
  /** Who else already uses entity e as an output? kind: "node" (self = node), "led" or "lamp" (self = zone).
   *  Status LEDs may be shared between groups; everything else is exclusive. Returns a description or null. */
  _entityTaken(e, kind, self) {
    const d = this._draft; if (!d || !e) return null;
    for (const n of d.nodes) if (!(kind === "node" && n === self) && (n.entities || []).includes(e)) return T("utrustningen \"{0}\"", n.name || "?");
    for (const z of d.zones) {
      if (kind !== "led" && (z.leds || []).includes(e)) return T("status-LED:en för \"{0}\"", z.name);
      if (!(kind === "lamp" && z === self) && z.status_light?.entity_id === e) return T("statuslampan för \"{0}\"", z.name);
    }
    return null;
  }

  _takenToast(e, where) {
    this._toast(T("{0} används redan av {1}. En entitet kan bara styras från ett ställe – ta bort den där först.", this._friendly(e), where), true);
  }

  /** Do two remote presses overlap (one press would fire both)? */
  _trigOverlap(a, b) {
    const ta = a.trigger, tb = b.trigger;
    if (!ta || !tb || ta.platform !== tb.platform) return false;
    if (ta.platform === "device") return ta.device_id === tb.device_id && ta.type === tb.type && (ta.subtype ?? null) === (tb.subtype ?? null) && (ta.entity_id ?? null) === (tb.entity_id ?? null);
    if (ta.platform === "state") {
      const ea = [].concat(ta.entity_id || []), eb = [].concat(tb.entity_id || []);
      const any = (x, y) => x == null || y == null || x === y;
      return ea.some((e) => eb.includes(e)) && any(ta.to, tb.to) && any(a.event_type, b.event_type);
    }
    if (ta.platform === "event") {
      if (ta.event_type !== tb.event_type) return false;
      const da = ta.event_data || {}, db = tb.event_data || {};
      const sub = (x, y) => Object.keys(x).every((k) => JSON.stringify(x[k]) === JSON.stringify(y[k]));
      return sub(da, db) || sub(db, da);
    }
    return false;
  }

  /** Another button (on any remote) that the press of b would also fire. */
  _pressTaken(b) {
    if (!b?.trigger) return null;
    for (const r of this._draft.remotes || []) for (const o of r.buttons || []) {
      if (o === b || o.id === b.id) continue;
      if (this._trigOverlap(b, o)) return T("{0} ({1})", r.name || T("Fjärrkontroll"), T(ZONE_ACTION_LABEL[o.action || "toggle"]).toLowerCase());
    }
    return null;
  }

  _pressToast(where) {
    this._toast(T("Det trycket används redan på {0}. Ett tryck kan bara göra en sak – använd t.ex. dubbeltryck eller långt tryck till något annat.", where), true);
  }

  /** Every conflict in the draft – shown as warnings and blocking save. */
  _exclusiveErrors() {
    const d = this._draft; const errs = [];
    for (const n of d.nodes) for (const e of n.entities || []) { const w = this._entityTaken(e, "node", n); if (w) errs.push(T("{0}: {1} används också av {2}.", n.name || "?", this._friendly(e), w)); }
    for (const z of d.zones) {
      const lamp = z.status_light?.entity_id; const w = lamp && this._entityTaken(lamp, "lamp", z);
      if (w) errs.push(T("{0}: statuslampan {1} används också av {2}.", z.name, this._friendly(lamp), w));
    }
    for (const r of d.remotes || []) for (const b of r.buttons || []) { const w = this._pressTaken(b); if (w) errs.push(T("{0}: samma tryck används också på {1}.", r.name || T("Fjärrkontroll"), w)); }
    return [...new Set(errs)];
  }

  _entityList(ctx) {
    if (ctx === "node") return this._node(this._sel.node).entities;
    if (ctx === "zled") { const z = this._curZone(); return z ? (z.leds ||= []) : []; }
    if (ctx === "step") { const st = this._openStepObj(); return st ? (st.entities ||= []) : []; }
    return [];
  }

  _freeSpot() {
    const taken = this._draft.nodes;
    for (let y = 40; y < 4000; y += 140) for (let x = 40; x < 1200; x += 200) {
      if (!taken.some((n) => Math.abs(n.x - x) < NODE_W + 20 && Math.abs(n.y - y) < NODE_H + 20)) return { x, y };
    }
    return { x: 40, y: 40 };
  }

  _addEntity(input) {
    let v = input.value.trim();
    if (!v) return;
    if (!this._hass.states[v]) {
      const m = Object.entries(this._hass.states).find(([, s]) => s.attributes.friendly_name === v);
      if (m) v = m[0];
    }
    if (!ENTITY_RE.test(v)) return;
    const ctx = input.dataset.ctx;
    const taken = ctx === "node" ? this._entityTaken(v, "node", this._node(this._sel.node)) : ctx === "zled" ? this._entityTaken(v, "led", this._curZone()) : null;
    if (taken) { input.value = ""; this._takenToast(v, taken); return; }
    const list = this._entityList(input.dataset.ctx);
    if (!list.includes(v)) list.push(v);
    const n = input.dataset.ctx === "node" ? this._node(this._sel.node) : null;
    if (n && !n.name) n.name = this._friendly(v);
    this._markDirty(); this._render();
    this._main.querySelector(`.entity-input[data-ctx="${input.dataset.ctx}"]`)?.focus();
  }

  _onKey(ev) {
    if (ev.key === "Enter" && ev.target.classList?.contains("entity-input")) { ev.preventDefault(); this._addEntity(ev.target); return; }
    if ((ev.key === "Delete" || ev.key === "Backspace") && this._tab === "flow" && this._sel.edge && !["INPUT", "TEXTAREA", "SELECT"].includes(ev.target.tagName)) {
      ev.preventDefault(); this._onClick({ target: this.shadowRoot.querySelector('[data-act="del-edge"]') || this._main });
    }
  }

  _setPath(obj, path, val) {
    const parts = path.split("."); let o = obj;
    for (const p of parts.slice(0, -1)) o = o[p] ||= {};
    o[parts[parts.length - 1]] = val;
  }

  _onInput(ev) {
    const t = ev.target; const d = this._draft;
    if (t.dataset?.hs && this._hs) { this._hs[t.dataset.hs] = t.value; return; }
    if (t.hasAttribute?.("data-zbname") && this._zbRename) { this._zbRename.value = t.value; return; }
    if (t.dataset?.pf && this._cf) { this._cf.values ||= {}; this._cf.values[t.dataset.pf] = t.value; return; }
    if (!d) return;
    if (t.hasAttribute?.("data-iconsearch")) { this._iconQuery = t.value; this._render(); return; }
    if (t.dataset.nf) {
      const n = this._node(this._sel.node); if (!n) return;
      if (t.type === "checkbox" || t.type === "color") return; // handled on change
      const num = ["delay_on", "delay_off"].includes(t.dataset.nf) || t.type === "number" || t.type === "range";
      this._setPath(n, t.dataset.nf, num ? (t.value === "" ? "" : Number(t.value)) : t.value);
      const show = this._main.querySelector(`[data-show="${t.dataset.nf}"]`);
      if (show) show.textContent = `${t.value}${t.dataset.nf.endsWith("kelvin") ? " K" : " %"}`;
      if (t.dataset.nf === "name") { const el = this._main.querySelector(`.node[data-id="${CSS.escape(n.id)}"] .nname`); if (el) el.textContent = t.value || T(IMAGES[n.image]?.[0] || ""); }
      this._markDirty();
    } else if (t.dataset.cf) {
      const c = t.closest("[data-ci]"); const n = this._node(this._sel.node);
      n[c.dataset.wpath].conditions[Number(c.dataset.ci)][t.dataset.cf] = t.value; this._markDirty();
    } else if (t.dataset.wf && t.dataset.wf === "timeout") {
      this._node(this._sel.node)[t.dataset.wpath].timeout = Number(t.value || 60); this._markDirty();
    } else if (t.dataset.rr && t.type === "number") {
      const n = this._node(t.closest("[data-rowid]").dataset.rowid); n[t.dataset.rr] = Number(t.value || 0); this._markDirty();
    } else if (t.dataset.zledpick !== undefined && t.type === "checkbox") {
      const z = this._curZone(); const e = t.dataset.zledpick;
      const taken = t.checked && this._entityTaken(e, "led", z);
      if (taken) { t.checked = false; this._takenToast(e, taken); return; }
      z.leds = t.checked ? [...new Set([...(z.leds || []), e])] : (z.leds || []).filter((x) => x !== e);
      this._markDirty(); this._render(); return;
    } else if (t.hasAttribute?.("data-zsl")) {
      const z = this._curZone(); const v = (t.value || "").trim();
      const taken = v && ENTITY_RE.test(v) && this._entityTaken(v, "lamp", z);
      if (taken) { t.value = z.status_light?.entity_id || ""; this._takenToast(v, taken); return; }
      if (!v) z.status_light = null;
      else if (ENTITY_RE.test(v)) z.status_light = { busy: [255, 140, 0], ok: [0, 200, 0], fail: [255, 0, 0], timeout: 0, ...(z.status_light || {}), entity_id: v };
      else return;
      this._markDirty(); this._render(); return;
    } else if (t.dataset.zslc) {
      const z = this._curZone(); const h = t.value.replace("#", "");
      z.status_light[t.dataset.zslc] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); this._markDirty(); return;
    } else if (t.hasAttribute?.("data-zslt")) {
      const z = this._curZone(); z.status_light.timeout = Math.max(0, Number(t.value) || 0); this._markDirty(); return;
    } else if (t.dataset.zf) {
      this._curZone()[t.dataset.zf] = t.dataset.zf === "led_minutes" ? Number(t.value || 0) : t.dataset.zf === "led_confirm_seconds" ? Number(t.value || 10) : t.value; this._markDirty();
    } else if (t.dataset.sd) {
      const row = t.closest("[data-which]"); const z = this._curZone();
      const val = t.value === "" ? null : Number(t.value);
      if (row.dataset.mid && !z.custom) { const e = z.extras[row.dataset.which].find((x) => x.step.id === row.dataset.mid); e.step.delay = val; this._markDirty(); return; }
      this._ensureCustom(z);
      z.custom[row.dataset.which][Number(row.dataset.i)].delay = val; this._markDirty();
    } else if (t.dataset.mf && t.type !== "checkbox" && t.type !== "color" && t.tagName !== "SELECT") {
      const st = this._openStepObj(); if (!st) return;
      const num = t.type === "number" || t.type === "range";
      this._setPath(st, t.dataset.mf, num ? (t.value === "" ? "" : Number(t.value)) : t.value); this._markDirty();
      const show = this._main.querySelector(`[data-show="${t.dataset.mf}"]`);
      if (show) show.textContent = `${t.value}${t.dataset.mf.endsWith("kelvin") ? " K" : " %"}`;
    } else if (t.dataset.rf === "name") {
      d.remotes.find((r) => r.id === this._sel.remote).name = t.value; this._markDirty();
    } else if (t.hasAttribute("data-revdata")) {
      const b = this._curBtn(); if (!b) return; b._dataText = t.value; b.kind = "event";
      try { const data = t.value.trim() ? JSON.parse(t.value) : {}; b.trigger = { platform: "event", event_type: b.trigger?.event_type || "", event_data: data }; } catch (e) { /* validated on save */ }
      this._markDirty();
    }
  }

  _onChange(ev) {
    const t = ev.target; const d = this._draft;
    if (t.id === "settings-file") { if (t.files?.[0]) this._importFile(t.files[0]); return; }
    if (t.dataset?.pf && this._cf) { this._cf.values ||= {}; this._cf.values[t.dataset.pf] = t.value; return; }
    if (t.dataset?.hs) return;
    if (!d) return;
    if (t.classList.contains("entity-input")) { if (this._hass.states[t.value.trim()]) this._addEntity(t); return; }
    if (t.dataset.nf && (t.type === "checkbox" || t.type === "color")) {
      const n = this._node(this._sel.node); this._setPath(n, t.dataset.nf, t.type === "checkbox" ? t.checked : t.value); this._markDirty(); return;
    }
    if (t.dataset.nf && (t.tagName === "SELECT" || t.dataset.nf === "name")) {
      const n = this._node(this._sel.node); this._setPath(n, t.dataset.nf, t.value);
      if (t.dataset.nf === "name" && (!n.image || n.image === "generic")) n.image = guessImage({ entity_id: n.entities[0] || "", name: n.name, domain: (n.entities[0] || "").split(".")[0] });
      if (t.dataset.nf.endsWith("color_mode")) { const sp = n[t.dataset.nf.split(".")[0]]; if (t.value === "temp") sp.kelvin ??= 3000; if (t.value === "rgb") sp.rgb ??= "#ffffff"; }
      if (t.dataset.nf === "on.action") this._applyActionDefaults(n, t.value);
      if (t.dataset.nf === "off.action" && t.value === "rpc_shutdown") n.off.force ??= true;
      this._markDirty(); this._render(); return;
    }
    if (t.dataset.cf === "entity_id") { this._render(); return; }
    if (t.dataset.link && t.value) {
      const n = this._node(this._sel.node);
      const e = t.dataset.link === "out" ? { from: n.id, to: t.value } : { from: t.value, to: n.id };
      if (wouldCycle(d, e.from, e.to)) { this._toast("Det skulle skapa en loop.", true); this._render(); return; }
      d.edges.push(e); this._markDirty(); this._render(); return;
    }
    if (t.dataset.wf && t.tagName === "SELECT") { this._node(this._sel.node)[t.dataset.wpath][t.dataset.wf] = t.value; this._markDirty(); return; }
    if (t.dataset.rr === "rank") { this._node(t.closest("[data-rowid]").dataset.rowid).rank = t.value; this._markDirty(); this._render(); return; }
    if (t.dataset.rr) { this._render(); return; }
    if (t.dataset.zf === "name" || t.dataset.zf === "led_after_stop" || t.dataset.sd) { this._render(); return; }
    if (t.dataset.sforce) {
      const row = t.closest("[data-which]"); const z = this._curZone(); this._ensureCustom(z);
      z.custom[row.dataset.which][Number(row.dataset.i)].force = t.checked; this._markDirty(); this._render(); return;
    }
    if (t.dataset.mf) {
      const st = this._openStepObj(); if (!st) return;
      if (t.dataset.mf === "__after") {
        const z = this._curZone(); const list = z.extras[this._momWhich(z, st.id)];
        const idx = list.findIndex((e) => e.step.id === st.id); const [e] = list.splice(idx, 1); e.after = t.value || null; list.push(e);
      } else {
        this._setPath(st, t.dataset.mf, t.type === "checkbox" ? t.checked : t.value);
        if (t.dataset.mf.endsWith("color_mode")) { if (t.value === "temp") st.spec.kelvin ??= 3000; if (t.value === "rgb") st.spec.rgb ??= "#ffffff"; }
      }
      this._markDirty(); this._render(); return;
    }
    if (t.dataset.momadd && t.value) {
      const z = this._curZone(); const which = t.dataset.momadd; const st = this._newMoment(t.value);
      if (z.custom) z.custom[which].push(st);
      else {
        const base = zoneSteps(this._draft, { ...z, extras: null }, which);
        z.extras ||= { start: [], stop: [] }; z.extras[which] ||= [];
        z.extras[which].push({ after: base.length ? base[base.length - 1].node : null, step: st });
      }
      this._openStep = st.id; this._markDirty(); this._render(); return;
    }
    if (t.dataset.seqadd && t.value) {
      const z = this._curZone(); this._ensureCustom(z);
      z.custom[t.dataset.seqadd].push({ node: t.value, delay: null, force: false }); this._markDirty(); this._render(); return;
    }
    if (t.dataset.zn) {
      const z = d.zones.find((x) => x.id === this._sel.zone);
      z.nodes = t.checked ? [...new Set([...z.nodes, t.dataset.zn])] : z.nodes.filter((x) => x !== t.dataset.zn);
      this._markDirty(); this._render(); return;
    }
    const r = this._curRemote();
    if (!r) return;
    if (t.dataset.rf) {
      r[t.dataset.rf] = t.type === "checkbox" ? t.checked : t.value; this._markDirty(); this._render(); return;
    }
    if (t.hasAttribute("data-baction")) {
      const b = r.buttons.find((x) => x.id === t.closest("[data-bid]").dataset.bid); b.action = t.value; this._markDirty(); return;
    }
    const b = this._curBtn();
    if (!b) return;
    if (t.hasAttribute("data-rdev")) { this._pendingDevice = t.value; this._devTriggers = null; if (b.trigger?.platform === "device") b.trigger = null; this._render(); return; }
    if (t.hasAttribute("data-rtrig")) {
      if (t.value === "") return;
      const prev = { kind: b.kind, trigger: b.trigger, event_type: b.event_type };
      b.kind = "device"; b.trigger = clone(this._devTriggers[Number(t.value)]); b.event_type = null;
      const taken = this._pressTaken(b);
      if (taken) { Object.assign(b, prev); this._pressToast(taken); this._render(); return; }
      if (!r.name) { const dv = this._hass.devices?.[b.trigger.device_id]; r.name = dv ? dv.name_by_user || dv.name : ""; }
      this._markDirty(); this._render(); return;
    }
    if (t.hasAttribute("data-rent")) {
      const v = t.value.trim(); if (!ENTITY_RE.test(v)) return;
      const prev = { kind: b.kind, trigger: b.trigger, event_type: b.event_type };
      b.kind = "entity"; b.trigger = { platform: "state", entity_id: [v], to: null }; b.event_type = null;
      const taken = this._pressTaken(b);
      if (taken) { Object.assign(b, prev); t.value = ""; this._pressToast(taken); this._render(); return; }
      if (!r.name) r.name = this._friendly(v);
      this._markDirty(); this._render(); return;
    }
    if (t.hasAttribute("data-revt")) { b.event_type = t.value || null; this._markDirty(); this._render(); return; }
    if (t.hasAttribute("data-rto")) { b.trigger.to = t.value.trim() === "" ? null : t.value.trim(); this._markDirty(); this._render(); return; }
    if (t.hasAttribute("data-revname")) {
      b.kind = "event"; b.trigger = { platform: "event", event_type: t.value.trim(), event_data: b.trigger?.event_data || {} };
      this._markDirty(); this._render(); return;
    }
  }

  _applyActionDefaults(n, action) {
    const on = n.on; const off = (n.off ||= {});
    const offDefault = !off.action || off.action === "turn_off";
    if (action === "light") { on.brightness ??= 100; on.transition ??= 2; on.color_mode ??= "none"; if (offDefault) { off.action = "light_off"; off.transition ??= 2; } if (n.image === "generic") n.image = "spot"; }
    if (action === "wol") { on.port ??= 9; if (offDefault) { off.action = "rpc_shutdown"; off.force ??= true; off.timeout ??= 0; } if (n.image === "generic") n.image = "pc"; }
    if (action === "dmx") { on.protocol ??= "artnet"; on.universe ??= 0; on.fade ??= 2; if (offDefault) { off.action = "dmx_off"; off.fade ??= 2; } if (n.image === "generic") n.image = "dmxnode"; }
  }

  _onHover(ev) {
    if (this._tab !== "control") return;
    const card = ev.target.closest?.(".zone-card");
    const id = card ? card.dataset.zone : null;
    if (id === this._hl) return;
    if (!card && ev.target.closest?.(".zone-grid")) return; // gap between cards
    this._hl = id;
    this._main.querySelectorAll(".zone-card").forEach((c) => c.classList.toggle("hl", c.dataset.zone === id));
    const canvas = this._main.querySelector(".canvas");
    if (!canvas) return;
    const cfg = this._config;
    const set = id ? zoneHighlight(cfg, id) : null;
    const z = cfg.zones.find((x) => x.id === id);
    canvas.querySelectorAll(".node").forEach((el) => {
      el.classList.toggle("hl", !!set?.has(el.dataset.id));
      el.classList.toggle("dim", !!set && !set.has(el.dataset.id));
      if (z) el.style.setProperty("--hlc", z.color);
    });
  }

  /* ------------------------------------------------------- drag & connect */
  _onPointerDown(ev) {
    if (this._tab !== "flow" || ev.button > 0) return;
    const canvas = ev.target.closest(".canvas.editable");
    if (!canvas) return;
    const nodeEl = ev.target.closest(".node");
    if (!nodeEl) return;
    const port = ev.target.closest(".port-out");
    const n = this._node(nodeEl.dataset.id);
    ev.preventDefault();
    const rect = () => canvas.getBoundingClientRect();
    const k = Number(canvas.dataset.k) || 1;
    const drag = { canvas, n, nodeEl, sx: ev.clientX, sy: ev.clientY, ox: n.x, oy: n.y, moved: false, port: !!port };
    const move = (e) => {
      const dx = (e.clientX - drag.sx) / k, dy = (e.clientY - drag.sy) / k;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.port) {
        const r = rect();
        this._drawEdges(canvas, { x1: n.x + NODE_W, y1: n.y + NODE_H / 2, x2: (e.clientX - r.left) / k, y2: (e.clientY - r.top) / k });
      } else if (drag.moved) {
        n.x = snap(drag.ox + dx); n.y = snap(drag.oy + dy);
        nodeEl.style.left = `${n.x}px`; nodeEl.style.top = `${n.y}px`;
        this._drawEdges(canvas);
      }
    };
    const up = (e) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (drag.port) {
        this._suppressClick = true;
        const target = this.shadowRoot.elementFromPoint(e.clientX, e.clientY)?.closest(".node");
        const to = target?.dataset.id;
        if (to && to !== n.id) {
          if (this._draft.edges.some((x) => x.from === n.id && x.to === to)) this._toast("Kopplingen finns redan.");
          else if (wouldCycle(this._draft, n.id, to)) this._toast("Det skulle skapa en loop – något kan inte startas före sig självt.", true);
          else { this._draft.edges.push({ from: n.id, to }); this._markDirty(); }
        }
        this._render();
        setTimeout(() => (this._suppressClick = false), 0);
      } else if (drag.moved) {
        this._suppressClick = true;
        this._markDirty();
        this._render();
        setTimeout(() => (this._suppressClick = false), 0);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /* ----------------------------------------------------------------- save */
  _parseData(text, label) {
    if (!text || !text.trim()) return {};
    let v;
    try { v = JSON.parse(text); } catch (e) { throw new Error(T("{0}: ogiltig JSON.", label)); }
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(T("{0}: extra data måste vara ett JSON-objekt.", label));
    return v;
  }

  _cleanNode(n) {
    const label = n.name || T("Utrustning");
    const spec = (s, def) => {
      s = s || {};
      const action = s.action || def;
      if (action === "service" && !ENTITY_RE.test(s.service || "")) throw new Error(T("{0}: ange tjänst som domän.tjänst.", label));
      const withData = ["turn_on", "turn_off", "service", "light"].includes(action);
      const out = { action, service: action === "service" ? s.service : "", data: withData ? this._parseData(s._dataText, label) : {} };
      const pick = (keys) => { for (const k of keys) if (s[k] !== undefined && s[k] !== "") out[k] = s[k]; };
      if (action === "light") pick(["brightness", "transition", "color_mode", "rgb", "kelvin", "wait"]);
      if (action === "light_off") pick(["transition", "wait"]);
      if (action === "wol") { if (!MAC_RE.test(s.mac || "")) throw new Error(T("{0}: ogiltig MAC-adress.", label)); pick(["mac", "broadcast", "port"]); }
      if (action === "rpc_shutdown") { if (!s.host || !s.username) throw new Error(T("{0}: ange dator och användare för Windows-avstängning.", label)); pick(["host", "username", "password", "domain", "timeout", "force", "reboot"]); }
      if (action === "dmx") {
        try { if (!Object.keys(parseChannels(s.channels)).length) throw new Error(T("ange minst en kanal")); } catch (e) { throw new Error(`${label} (DMX): ${e.message}`); }
        pick(["protocol", "host", "universe", "channels", "fade", "wait"]);
      }
      if (action === "dmx_off") pick(["fade", "wait"]);
      return out;
    };
    const wait = (w) => {
      if (!w || !w.conditions?.length) return null;
      const conditions = w.conditions.filter((c) => c.entity_id).map((c) => {
        if (!ENTITY_RE.test(c.entity_id)) throw new Error(T("{0}: ogiltig entitet \"{1}\" i villkor.", label, c.entity_id));
        return { entity_id: c.entity_id, attribute: c.attribute || "", state: c.state || "" };
      });
      return conditions.length ? { mode: w.mode || "all", timeout: Number(w.timeout || 60), on_timeout: w.on_timeout || "continue", conditions } : null;
    };
    return {
      id: n.id, name: n.name || "", image: n.image || "generic", entities: n.entities || [],
      on: spec(n.on, "turn_on"), off: spec(n.off, "turn_off"),
      delay_on: Number(n.delay_on || 0), delay_off: Number(n.delay_off || 0), rank: n.rank || "normal",
      verify_on: n.verify_on === "" || n.verify_on == null ? null : Math.max(0, Number(n.verify_on) || 0),
      wait_on: wait(n.wait_on), wait_off: wait(n.wait_off), x: n.x, y: n.y,
    };
  }

  async _save() {
    const d = this._draft;
    let cfg;
    try {
      const excl = this._exclusiveErrors();
      if (excl.length) throw new Error(`${T("Kan inte spara:")} ${excl[0]}${excl.length > 1 ? ` ${T("(+{0} till)", excl.length - 1)}` : ""}`);
      cfg = {
        nodes: d.nodes.map((n) => this._cleanNode(n)),
        edges: d.edges.map((e) => ({ from: e.from, to: e.to })),
        zones: d.zones.map((z) => {
          if (!z.name.trim()) throw new Error(z.standalone ? T("En sekvens saknar namn.") : T("En grupp saknar namn."));
          const delayOf = (st) => (st.delay === "" || st.delay == null ? null : Number(st.delay));
          const step = (st) => {
            if (!isMoment(st)) return { node: st.node, delay: delayOf(st), force: !!st.force };
            const label = `${z.name}: ${st.name || T("moment")}`;
            const clean = this._cleanNode({ id: st.id, name: label, entities: st.entities || [], on: { ...st.spec, _dataText: st.spec._dataText }, off: { action: "none" }, wait_on: st.wait });
            if (momentType(st) === "wait" && !clean.wait_on) throw new Error(T("{0}: välj entitet att vänta på.", label));
            return { kind: "action", id: st.id, name: st.name || "", entities: st.entities || [], spec: clean.on, wait: clean.wait_on, delay: delayOf(st) };
          };
          const custom = z.custom ? { start: z.custom.start.map(step), stop: z.custom.stop.map(step), base_start: z.custom.base_start || [], base_stop: z.custom.base_stop || [] } : null;
          const extras = !z.custom && z.extras ? Object.fromEntries(["start", "stop"].map((w) => [w, (z.extras[w] || []).map((e) => ({ after: e.after || null, step: step(e.step) }))])) : null;
          const leds = [...new Set((z.leds || []).map((e) => e.trim()).filter(Boolean))];
          if (leds.some((e) => !ENTITY_RE.test(e))) throw new Error(T("{0}: ogiltig LED-entitet.", z.name));
          return { id: z.id, name: z.name.trim(), icon: z.icon || "", color: z.color, nodes: z.standalone ? [] : z.nodes, standalone: !!z.standalone, custom, extras, leds, led_minutes: Number(z.led_minutes ?? 30), led_after_stop: z.led_after_stop || "direct", led_confirm_seconds: Math.max(1, Number(z.led_confirm_seconds ?? 10) || 10) , status_light: z.status_light?.entity_id ? z.status_light : null };
        }),
        remotes: d.remotes.map((r) => ({
          id: r.id, name: r.name || "", enabled: r.enabled !== false, target: r.target,
          buttons: (r.buttons || []).filter((b) => b.trigger).map((b) => {
            let trigger = b.trigger;
            if (b.kind === "event" || trigger?.platform === "event") {
              const data = this._parseData(b._dataText, r.name || T("Fjärrkontroll"));
              if (!trigger?.event_type) throw new Error(T("{0}: ange händelsetyp.", r.name || T("Fjärrkontroll")));
              trigger = { platform: "event", event_type: trigger.event_type, event_data: data };
            }
            return { id: b.id, kind: b.kind || "event", trigger, event_type: b.event_type || null, action: b.action || "toggle" };
          }),
        })),
      };
    } catch (e) { this._saveError = e.message; this._renderSaveBar(); return; }

    this._saving = true;
    try {
      const res = await this._hass.callWS({ type: "sequencer/config/save", config: cfg });
      const pending = this._zbPending; this._zbPending = [];
      this._config = res.config; this._live = res.state;
      this._resetDraft();
      this._render();
      this._toast("Sparat ✓");
      if (pending?.length) this._zbRemovePending(pending);
    } catch (e) {
      this._saveError = T("Kunde inte spara: {0}", errText(e)); this._renderSaveBar();
    } finally { this._saving = false; }
  }
}

customElements.define("sequencer-panel", SequencerPanel);
console.info(`%c SEQUENCER %c ${VERSION} `, "background:#2196f3;color:#fff", "");
