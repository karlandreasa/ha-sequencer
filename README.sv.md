# Sequencer – sekvensstyrning för Home Assistant

🇬🇧 [English](README.md) · 🇸🇪 Svenska

Lägger till fliken **Sekvenser** i sidomenyn. Där ritar du upp din anläggning, till exempel mixer → DSP → slutsteg och hörslinga, och delar in den i grupper, t.ex. stora salen, sidosalen, aulan, läktaren eller källarvåningen. Sedan startar och stänger du grupperna i rätt ordning, från panelen, från en switch eller direkt från en fjärrkontroll. Inga automationer behövs.

## Flikar

| Flik | Vad du gör där |
|---|---|
| **Styrning** | Starta och stäng av grupper och sekvenser, "Stäng av allt" och live-schema över vad som är igång. |
| **Utrustning & regler** | *Schema:* lägg till utrustning med en bild och dra pilar mellan enheterna. En pil betyder **startas före** och **stängs av efter**. *Regler:* samma ordning i textform, plus prioritet (alltid först / alltid sist), fördröjningar och väntevillkor. Reglerna gäller hela anläggningen. |
| **Grupper** | Välj vilken utrustning en grupp behöver. Det som krävs före tas med automatiskt. Här väljer du också gruppens status-LED. |
| **Sekvenser** | Varje grupp får en sekvens automatiskt. Den kan justeras för hand, och du kan också göra egna sekvenser helt utan grupper. Se nedan. |
| **Fjärrkontroller** | En fjärrkontroll per grupp eller sekvens, med valfritt antal knappar som var och en *Startar*, *Stänger av* eller *Växlar*. Lyssna-läget hittar knappen åt dig. |

## Sekvenser

- **Automatisk:** byggs av reglerna och gruppens utrustning och följer med när något ändras.
- **Moment** (ljus/färg, paus, vänta tills …, DMX-scen, tjänst, slå på/av en entitet) läggs in var du vill. Moment följer inga regler och ger aldrig varningar. I en automatisk sekvens låser de inte heller sekvensen, utan den fortsätter att följa reglerna.
- **Anpassad** (🟡): när du flyttar, tar bort eller lägger till utrustning eller ändrar en fördröjning blir sekvensen anpassad, och den uppdateras då inte längre av sig själv. *Återställ till automatisk* finns alltid.
- **Gruppen har ändrats** (🟠): om gruppen eller reglerna ändras efter att du anpassat sekvensen ser du vad som saknas. Du kan välja *Lägg till saknade på föreslagen plats*, *Behåll min version* eller *Återställ*.
- **⚠ Varning** visas **bara** när din ordning bryter mot en regel, t.ex. slutsteg före mixer. Sekvensen körs ändå i din ordning.
- **Det som redan är igång:** hoppas över, även väntan och fördröjning – t.ex. mixern som en annan sal redan har startat.
- **Delad utrustning** hoppas över vid avstängning om en annan grupp eller sekvens som är igång använder den, utom när steget är markerat *stäng alltid av*.

## Lyssna – lägg till med knapptryck

Ett trådlöst uttag eller en enhet med en fysisk knapp hittar du genom att trycka på knappen:

- **Utrustning & regler → Schema → Lägg till med knapptryck**: skapar ny utrustning med namn och en gissad bild.
- **I utrustningens inställningar → Lyssna**: lägger till entiteten i befintlig utrustning.
- **Vid väntevillkor → Bevaka status**: skapar villkoret "vänta tills X = det nya läget".

## Mobil

Panelen känner av sin bredd. På mobil flyttas flikarna till en meny längst ner, redigerare öppnas i helskärm, tabeller blir kort och flödesschemat får zoomknappar. Kopplingar kan också göras i utrustningens inställningar under *Kopplingar*, så du behöver inte dra pilar med fingret.

## Delad utrustning

Om Stora salen och Sidosalen delar samma mixer gäller följande:

- Mixern startas när den första gruppen startar. Det som redan är igång hoppas över.
- Mixern stängs bara av när **ingen** annan grupp som använder den är igång.

## Per utrustning

- **Påslag och avstängning:** slå på/stäng av entiteterna, valfri tjänst med JSON-data, eller *ingen åtgärd*. Det sista passar passiva högtalare som bara ska synas i schemat.
- **Vänta efter påslag / avstängning** i sekunder.
- **Vänta tills …** en eller flera entiteter (eventuellt ett attribut) har ett visst värde, till exempel `sensor.slutsteg_status = ready`. Du väljer *alla* (X och Y) eller *något* (X eller Y), en maxtid, och om sekvensen ska fortsätta eller avbrytas när tiden går ut.
- **Kontroll att den startat:** efter påslag kontrollerar Sequencer att entiteterna verkligen visar *på*, inom 10 s som standard (180 s för Wake on LAN). Tiden går att ändra per enhet, och 0 stänger av kontrollen. Sekvensen fortsätter under tiden, men gruppens resultat och LED väntar tills kontrollen är klar. Startade enheten inte, eller är den offline, räknas det som fel (snabbt blinkande LED).
- **Offline:** enheter vars entiteter är otillgängliga får en röd *offline*-etikett i schemat. Vid avstängning skickas kommandot alltid, även till enheter som är offline.
- **Prioritet:** *Alltid först* betyder att enheten startas före allt annat i samma körning och stängs av sist. *Alltid sist* betyder tvärtom. Prioritet påverkar bara ordningen. Den gör inte att enheten följer med i en grupp, det gör pilarna och gruppvalet.
- **Testa:** knappar för att slå på eller stänga av en enhet direkt.

## Typer av utrustning

Varje utrustning har ett *påslag* och en *avstängning*:

| Åtgärd | Används till |
|---|---|
| **Slå på / Stäng av** | Switchar, uttag, mediaspelare och liknande. |
| **Tänd / dimma ljus** | Ljusstyrka, övergång (direkt, snabbt, mjukt, långsamt eller egen tid) och färg eller färgtemperatur. Gäller light-entiteter. Du kan välja att vänta tills övergången är klar innan nästa steg. |
| **Wake on LAN** | Startar en dator med MAC-adress och eventuell broadcast-adress. Lägg gärna till en ping-sensor som entitet, så syns status och du kan vänta på att datorn är uppe. |
| **Stäng av Windows-dator (RPC)** | Samma protokoll som `shutdown /s /m \\dator`. Kräver ett administratörskonto, att *Fil- och skrivardelning* är tillåten i brandväggen och, för lokala konton, `LocalAccountTokenFilterPolicy=1`. Ett hjälpbibliotek (impacket) installeras automatiskt första gången funktionen används. |
| **DMX** | Art-Net eller sACN (E1.31) direkt till en DMX-nod i nätverket. Kanaler skrivs som `1=255, 2-4=50%`, och du väljer fade-tid. Avstängningen *släck samma kanaler* fadar ner det som tändes. Om du redan har DMX-lampor som light-entiteter i HA kan du använda *Tänd / dimma ljus* i stället. |
| **Tjänst** | Valfri HA-tjänst med JSON-data. |

Det finns bilder för bland annat mixer, slutsteg, DSP, högtalare, ljusbord, strålkastare, PAR-lampa, moving head, dimmerrack, DMX-nod, kors, dator och projektor.

## Hårdvara: GPIO-LED:er på Raspberry Pi (SERVAND Sequencer-låda)

Sequencer-lådan använder fem LED:er på Pi:ns GPIO-pinnar. Fyra är status-LED:er för grupper, en är fel-LED:

| LED | GPIO (BCM) | Fysisk pinne | Används till |
|---|---|---|---|
| Led 1 | 6 | 31 | Status-LED för en grupp |
| Led 2 | 13 | 33 | Status-LED för en grupp |
| Led 3 | 19 | 35 | Status-LED för en grupp |
| Led 4 | 26 | 37 | Status-LED för en grupp |
| Led Fel | 5 | 29 | Fel-LED (automationen *Led fel*: fel i Sequencer, wifi-läge) |

De ställs in i `configuration.yaml`:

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

Behåll namnen *Led 1*–*Led 4*: Sequencer erbjuder GPIO-LED:er med just de namnen som status-LED:er. *Led Fel* erbjuds medvetet inte – den hör till automationen *Led fel* (se *Rekommenderade automationer*). Wifi-knappen använder händelsen `power_button` och hjälparen `input_boolean.wifi_pa`.

## Status-LED och statuslampa per grupp

**Status-LED:er** väljs med kryssrutor: Raspberry Pi:ns GPIO-LED:er som heter *Led 1*, *Led 2* … och LED:erna på Sequencers Zigbee-fjärrkontroll. En annan entitet kan fortfarande väljas under *Annan entitet (avancerat)*.

**Statuslampa (valfritt):** en styrbar lampa, t.ex. en skrivbordslampa, som tänds sist när gruppen har startat och släcks sist när den stängts av. Har den färg visar den **orange** medan den startar/stänger av, **grönt** när den är på och **rött** om något misslyckades (rött ligger kvar tills gruppen körs igen). De tre färgerna går att ändra, och efter vald tid byter grönt till vanligt vitt ljus (0 = behåll grönt).

### Status-LED:ens beteende

Välj en eller flera light- eller switch-entiteter, t.ex. GPIO-LED:er. Alla visar samma status:

- **Långsam blinkning** medan sekvensen körs.
- **Fast sken** så länge gruppen är igång. Efter lyckad avstängning: släcks direkt som standard, eller kort bekräftelse i valfritt antal sekunder.
- **Delad LED:** använder flera grupper samma LED lyser den så länge någon av dem är igång. Ordning: fel (snabb blinkning) först, sedan pågående sekvens (långsam blinkning), sist fast sken – ett fel döljs alltså aldrig av en annan grupp.
- Byter eller tar du bort en grupps LED släcks den gamla, och den nya visar aktuell status direkt. När HA startar tänds LED:er för grupper som är igång och övriga släcks.
- **Snabb blinkning** vid fel. Fortsätter tills gruppen körs igen.
- **LED:er som blinkar själva:** en number-entitet (som *LED mode* på [seq-remote](firmware/zb-remote/README.sv.md)) får läget 0 av, 1 på, 2 långsam blink eller 3 snabb blink. Sequencer skickar ett meddelande per ändring och enheten blinkar själv – mycket mindre Zigbee-trafik. För fjärrens LED:er erbjuder Sequencer automatiskt *LED mode*-entiteten när den finns.
- **Bevakning medan gruppen är på:** så länge en grupp är igång bevakas dess utrustning. Är något offline eller avstängt i mer än 10 s visar gruppen fel (snabb blinkning, *Fel* i panelen). När det är på igen försvinner felet och LED:en lyser fast. Utrustning som är sist i kedjan (inget i gruppen startar efter den, t.ex. ett slutsteg) slås på igen automatiskt – en gång. Något tidigare (t.ex. en mixer) rörs inte, för att undvika smällar – starta om gruppen i stället. Samma kontroll görs 20 s efter att HA startat.

## Fjärrkontroller

En fjärrkontroll styr en grupp eller sekvens och kan ha hur många knappar som helst. Varje knapp har en egen åtgärd, så på- och av-knappen ställs in i samma fönster, och flera knappar kan göra samma sak. Klicka på **+ Knapp för starta / stäng av / växla** och tryck sedan på knappen på fjärrkontrollen. **Ändra** på en knapp låter dig byta den eller använda lägena nedan, och ✕ tar bort den. Fjärrkontroller från äldre versioner konverteras automatiskt.

- **Lyssna:** tryck på knappen inom 60 s och välj rätt rad. Det fungerar med ZHA, deCONZ, Hue, Z-Wave, Zigbee2MQTT (action-sensorer), event-entiteter och knappar.
- **Enhet:** välj enhet och knapp, på samma sätt som i HA:s automationsredigerare.
- **Entitet** eller **Händelse:** manuellt läge för avancerade fall.

**Bygg en egen:** [`firmware/zb-remote`](firmware/zb-remote/README.sv.md) är firmware för en hemmabyggd Zigbee-fjärrkontroll på ESP32-H2. Den har 1–4 knappar (kort, dubbel och långt tryck) och upp till 8 status-LED:ar.

## I Home Assistant

- `switch.<grupp>`: på startar gruppen och av stänger den. Attributen visar status, aktuellt steg, vad den väntar på och eventuella fel.
- Eventet `sequencer_event` (`type: started/finished`, `action: start/stop`, `zone_id`, `errors`).

## Installation

**Marketplace (HA 2026.11+):** Inställningar → Marketplace → *Add from link* → `karlandreasa/ha-sequencer` → installera → starta om. Lägg sedan till integrationen *Sequencer* under Enheter och tjänster.

`switch.<namn>` skapas för både grupper och egna sekvenser.

Sekvenser från version 1 konverteras automatiskt till utrustning och grupper.

**Uppdatering:** efter uppdatering och omstart av HA laddar panelen om sig själv till den nya versionen (en gång, och inte om du har osparade ändringar – då visas en knapp *Ladda om nu*). Är panelen nyare än det HA kör visas en påminnelse om att starta om HA.

## Tredjepart och erkännanden

- **Art-Net™** Designed by and Copyright Artistic Licence Engineering Ltd. Sequencer skickar ArtDmx-paket enligt den publicerade, royaltyfria specifikationen.
- **sACN / ANSI E1.31** är en öppen standard från ESTA.
- **Windows-avstängning** använder protokollet [MS-RSP], som Microsoft har publicerat som en Open Specification. Funktionen använder biblioteket **[Impacket](https://github.com/fortra/impacket)** ("This product includes software developed by SecureAuth Corporation"). Impacket ingår inte i det här repot. Home Assistant installerar det från PyPI först när funktionen används, och då gäller Impackets egen licens (en modifierad Apache Software License 1.1).
- Bilderna på utrustning är egna, enkla SVG-ritningar.

## Säkert läge och säkerhetskopior

**Säkert läge:** om Sequencer inte kan starta tre gånger i rad (eller HA startar om innan Sequencer hunnit gå en minut) görs nästa start i *säkert läge* – med tomma inställningar, som efter en nyinstallation. Dina egna inställningar tas inte bort: de sparas som en säkerhetskopia, och en röd ruta i panelen förklarar vad som hänt. Fungerar Sequencer i säkert läge ligger felet i inställningarna; startar den inte ens då ligger det i Sequencer själv (en felrapport säger vilket). Rutan visar också om det finns en uppdatering av Sequencer – den kan ha löst problemet. Från rutan kan du **försöka igen med dina inställningar**, **ladda ned dem**, **ladda ned felrapporten**, **visa den** eller **fortsätta utan dem** (de finns kvar bland säkerhetskopiorna). En vanlig omstart av HA eller en omladdning räknas aldrig som en misslyckad start.

**Hela Home Assistant:** under **Inställningar** kan du också starta en säkerhetskopia av hela HA (inställningar, integrationer från Marketplace inkl. Sequencer, och på HA OS appar och deras data) med ett klick – den använder HA:s inställningar för automatiska säkerhetskopior (plats, kryptering). Senaste och nästa automatiska säkerhetskopia visas. Återställning görs i HA:s egen säkerhetskopiesida, som knappen öppnar. För att återställa från en fil: tryck på de tre prickarna ⋮ uppe till höger på den sidan → *Ladda upp säkerhetskopia*.

**Säkerhetskopior:** under **Inställningar** → *Säkerhetskopior av inställningar*. En kopia sparas automatiskt varje gång du sparar en ändring, före en återställning och när säkert läge startar (15 sparas, komprimerade). Du kan också göra en kopia själv med valfritt namn – de sparas tills du tar bort dem. Varje kopia kan byta namn, återställas, laddas ned eller tas bort. Du kan också ladda ned nuvarande inställningar som fil och läsa in inställningar från fil – bra inför större ändringar eller vid flytt till en annan HA.

## Enheter (Zigbee och Plejd)

- **Para ett nytt uttag eller en ny lampa:** öppna utrustningen (Utrustning & regler) → *Vad slår på och av den?* → **Para nytt uttag eller ny lampa (Zigbee)**. Zigbee-nätet öppnas i 3 minuter (eller tills du trycker *Sluta söka*); sätt enheten i parningsläge. Varje enhet som ansluter visas i en grön ruta, *✓ Parad: …*, med en fråga om vad den ska användas till – t.ex. *Ja, koppla till Mixer* (namn och bild fylls i om de saknas). Inget kopplas av sig självt, och ✕ i rutan tar bort enheten från Zigbee-nätet igen (bra om något annat råkade ansluta). Enheter som redan finns i HA väljer du som förut, under *Entiteter som styrs* eller med *Lyssna*.
- **Byt enhet** (t.ex. om ett uttag gått sönder): på utrustningen → **Byt enhet**. Du väljer om den gamla ska tas bort från Zigbee-nätet eller behållas, och parar sedan den nya. Villkor, moment och LED:er som pekade på den gamla flyttas till den nya (när det är en switch mot en).
- **Ny fjärrkontroll:** en ny fjärrkontroll styr ingen grupp förrän du själv väljer en under *Styr*. Fjärrkontroller → välj fjärr → **Para fjärrkontroll**, lär sedan in knapparna som vanligt. Samma parning finns under **Inställningar → Enheter → Para ny Zigbee-enhet**, där du väljer *Ny utrustning* eller *Ny fjärrkontroll*.
- **Ta bort utrustning eller en fjärrkontroll** som använder en Zigbee-enhet (som inget annat i Sequencer använder): du får välja **Ta bort båda** (enheten tas bort ur Zigbee-nätet när du sparar) eller **Ta bort, behåll enheten** för användning på annat håll.
- **Inställningar → Enheter:** listan över parade Zigbee-enheter (inte Zigbee-adaptern, t.ex. ZBT-2) med var de används i Sequencer. ✎ byter namn (entitets-id:n ändras inte), ✕ tar bort enheten ur Zigbee-nätet och HA i ett steg – används den av utrustning kan du i stället byta enhet. Efter borttagning påminner Sequencer om att nollställa (fabriksåterställa) enheten innan den paras igen. Med Zigbee2MQTT parar du på dess egen sida.
- **Plejd:** kräver integrationen *Plejd BLE* (hass-plejd) från HACS och Bluetooth i HA (adapter eller Bluetooth-proxy). Efter installation och omstart ansluter du antingen direkt på utrustningen (*Vad slår på och av den?* → *Anslut Plejd*) eller under **Inställningar → Enheter**: logga in med Plejd-appens konto och välj anläggning. Lamporna går sedan att välja på utrustningen.

**En sak – ett jobb:** en entitet kan bara styras från ett ställe – av en utrustning, *eller* som status-LED, *eller* som statuslampa (samma status-LED får delas mellan grupper). Försöker man välja en entitet som redan används säger Sequencer var den används, och det går inte att spara om något krockar. Vill två grupper använda samma sak lägger du samma utrustning i båda grupperna. För fjärrkontroller gäller det varje enskilt tryck: samma tryck kan inte användas två gånger, men kort tryck, dubbeltryck och långt tryck på samma knapp kan göra olika saker (t.ex. på och av).

Alla frågor i panelen (ta bort, återställ …) visas i en egen ruta med riktiga knappar, så de fungerar likadant i mobilappen.

## Wifi-accesspunkt

Under **Inställningar** → *Wifi-accesspunkt* ändrar du nätverksnamn och lösenord (8–63 tecken) för accesspunkt-appen (t.ex. *Hass.io Access Point*). Använd bara a–z, A–Z, siffror och vanliga tecken (inte å, ä, ö eller emoji): appen skriver värdena rakt in i hostapd utan kontroll, och ett ogiltigt namn eller lösenord gör att accesspunkten tyst inte startar – Sequencer stoppar sådana innan de sparas. Slå på och av: kort tryck på den lilla vita knappen i hålet ovanför enheten (nås med något vasst, t.ex. ett gem); när accesspunkten är på blinkar den nedersta röda lampan två blink i taget. Är den igång startas den om, och anslutna enheter – kanske du själv – kopplas bort och får ansluta med det nya lösenordet. Kräver Home Assistant OS.

## Rekommenderade automationer

Under **Inställningar** → *Rekommenderade automationer* visar Sequencer om de tre automationerna som hör till Sequencer-lådan finns och är aktuella – *Wifi vid snabbtryck*, *Led fel* och *Sequencer vakthund* – med *Öppna*, *Kopiera YAML* och *Visa*. Sequencer varnar aldrig för dem.

## Automationer som stör

Sequencer behöver inga automationer. Om en automation eller ett skript **styr** utrustning (eller en status-LED) som Sequencer styr – slår på/av eller ändrar den, även via dess enhet eller område – visas en varning på fliken **Styrning** med var och en och vad den styr, med *Öppna* och *Dölj*. Användning av sådana automationer sker på egen risk: de kan t.ex. stänga av något mitt i en sekvens. Automationer som bara reagerar på eller kontrollerar utrustningen, och automationer som slår på/av en hel grupp (gruppens switch), är ofarliga och visas inte. Avstängda automationer visas inte heller.

## Hjärtslag (vakthund)

`binary_sensor.sequencer_ok` är *på* så länge Sequencer är laddad och igång, och attributet `last_heartbeat` uppdateras var 15:e sekund (sparas inte i historiken). Är sensorn inte *på* (t.ex. *otillgänglig* för att integrationen inte startade) eller är hjärtslaget gammalt har Sequencer slutat fungera. Använd det i en automation, t.ex. ladda om integrationen med `homeassistant.reload_config_entry` (mål `binary_sensor.sequencer_ok`) och tänd en varnings-LED om det inte hjälper.

Attributet `fault_since_ha_start` blir *true* när något har gått fel (misslyckad start, oväntat fel eller en rapport från en vakthund) och förblir det tills **Home Assistant** startas om – en omladdning av Sequencer nollställer det inte. Använd det för att hålla en varnings-LED tänd.

## Felrapporter

Under **Inställningar** (kugghjulet) → *Felrapporter* finns rapporter med hela uppsättningen i läsbar form (utrustning, pilar, grupper med start- och stoppsekvenser, LED:er, fjärrkontroller och knappar), Sequencers senaste händelser, varningar/fel, status och rå konfiguration (lösenord borttagna). De skapas automatiskt när Sequencer inte kan starta (en gång tills den startat igen) eller loggar ett oväntat fel, av tjänsten `sequencer.create_report` (t.ex. från en vakthundsautomation) eller för hand. Händer samma sak igen räknas det på den befintliga rapporten (hur många gånger och när) i stället för att en ny skapas – rapporter som skapas för hand blir alltid nya. Allt finns i en fil: uppsättningen, händelser, Sequencers logg (även debug-rader – utan att HA:s logg fylls), varningar och fel från andra integrationer som rör din uppsättning (t.ex. ZHA om dina switchar), systeminfo och status. Varje rapport kan visas, kopieras, laddas ned som .zip (rapporten som text + JSON) eller tas bort; sparade rapporter komprimeras. Samma innehåll finns via HA:s egen *Ladda ned diagnostik* på Sequencer-integrationen. De 25 senaste sparas.

## Startsida och sidomeny

Vid installationen kan du välja att göra Sekvensstyrning till startsida och dölja övriga sidor högst upp i sidomenyn (Översikt, Karta, Energi …). Det görs första gången varje användare öppnar Sekvensstyrning, och bara en gång. Sidor som du själv visar igen förblir synliga. Inställningar och Utvecklarverktyg döljs aldrig. Under **Inställningar** (kugghjulet uppe till höger i panelen) kan du göra det igen, välja *bara startsida* eller återställa sidomenyn som den var. Inställningen gäller per användare och följer med till alla enheter. Eftersom panelen kräver administratör påverkar det bara administratörer.

## Språk

Panelen visas på svenska om ditt HA-språk är svenska, annars på engelska. Varje användare kan välja svenska eller engelska under **Inställningar** (kugghjulet) – felmeddelanden från Home Assistant följer fortfarande HA:s språk. Utvecklare: nya texter skrivs på svenska i koden med `T("…")` och får en engelsk översättning i `tools/i18n/en.json`. Kör `python3 tools/i18n/build.py` (och `tools/i18n/check_backend.py`), så förs översättningarna in och kontrolleras.

## Licens

Apache License 2.0. Se [LICENSE](LICENSE) och [NOTICE](NOTICE). Du får använda, ändra och sprida koden, även kommersiellt, så länge licensen och NOTICE följer med. Licensen ger ingen rätt att använda projektets namn eller varumärke.
