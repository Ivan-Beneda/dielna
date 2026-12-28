# Dielňa 1.2.0 – používanie a overenie

Stav k 28. 12. 2026. Aplikácia pripravuje cenové ponuky. Užívateľ zodpovedá za doplnenie dohodnutého rozsahu, ceny, podmienok aj poznámky. Označenie ako uhradená je záznam používateľa. Aplikácia sa nepripája k banke, neposiela ponuky a nevystavuje faktúry.

## Od položiek po výrobu

- Množstvo sa zadáva od 0,01 do 10 000. Jednotková cena je od 0 do 100 000 eur. Čiarka aj bodka fungujú ako desatinný oddeľovač. Tretie desatinné miesto sa odmietne. Ak vo formulári niečo chýba, po pokuse o uloženie dostaneš zoznam s odkazmi na príslušné polia.
- Výpočet pracuje s celými stotinami jednotky a centmi. Pre 1,50 ks po 1,99 € je cena 2,985 €, po zaokrúhlení riadka 2,99 €. Zľava 7 % z tejto sumy je po zaokrúhlení 0,21 €. Ponuka vyjde na 2,78 €. Zľava sa počíta raz zo súčtu už zaokrúhlených riadkov.
- Prehľad práce sčíta množstvá v hodinách pri schválených a rozpracovaných zákazkách. Ide o zadaný objem práce. Už odpracované hodiny aplikácia nezisťuje. Čiastka na úhradu pokrýva dokončené zákazky pred zaznamenaním platby.
- Pri súpise sa zjednotí zápis diakritiky v Unicode NFC a viacnásobné medzery. Veľkosť písmen ostáva významná. Názov aj jednotka sa musia zhodovať. Z rôznych cien nevzniká automatická priemerná cena. Hodiny sú práca, kilometre doprava a zvyšné jednotky samostatné položky. Rozdielne druhy alebo rozmery materiálu preto pomenuj presne.
- Uloženú ponuku môžeš vytlačiť v ukážke alebo stiahnuť ako PDF v programe pre Windows. PDF nesie číslo verzie a dátum exportu. Súpis aj ponuka používajú nastavené jednotky a ceny. Program nepočíta DPH. História obsahuje verzie, úkony, časy a sumy. Staré položky z nej nemožno zrekonštruovať.

## Variant nie je stará verzia

Zákazka Z-0001 môže mať tri verzie a vedľa seba samostatný návrh Z-0006. V aktuálnych vzoroch je Z-0001 schválená dubová knižnica. Z-0006 je návrh s dyhou. Verzia v3 patrí iba k prvej zákazke. Pri schválení variantu treba vybrať správne číslo. Schválením oboch by sa oba objavili v príprave práce.

V karte **Verzie** je A aktuálna ponuka a B samostatná ponuka s rovnakým odberateľom a dodávateľom. Tieto dve polia sa porovnávajú presne. Môže ísť aj o odlišné zákazky rovnakých strán. Výber je pomôcka v pamäti okna. Databáza neukladá vzťah medzi ponukami. Po opätovnom otvorení skontroluj čísla, názvy aj termíny.

| Položka | Dub A | Dyha B | B − A |
| --- | ---: | ---: | ---: |
| Dubová škárovka | 311,50 € | — | −311,50 € |
| Rezanie a olejovanie | 156,00 € | 117,00 € | −39,00 € |
| Montáž na mieste | 144,00 € | 144,00 € | 0,00 € |
| Dyhovaná preglejka | — | 227,50 € | +227,50 € |
| Skryté konzoly | — | 50,40 € | +50,40 € |
| Medzisúčet | 611,50 € | 538,90 € | −72,60 € |
| Zľava | −30,58 € | −16,17 € | +14,41 € |
| Po zľave | **580,92 €** | **522,73 €** | **−58,19 €** |

Pri opakovanom názve a rovnakej jednotke dostanú najprv prednosť zhody množstva aj ceny. Nasledujú zhody ceny, potom množstva a nakoniec zostávajúce výskyty v poradí. Výsledok je deterministický. Nepredstavuje dôkaz, že dva riadky označujú rovnaký kus materiálu. Odlišuj rozmery aj povrchovú úpravu v názve. Filter **Len zmenené položky** nemení súčty ani obsah tlače.

História ceny porovná celkové sumy ľubovoľných dvoch revízií tej istej zákazky. Zmena stavu môže mať nulový cenový rozdiel. Vzory nepredstierajú presný čas starších úprav. Vlastné úpravy majú čas udalosti.

## Čo vytlačiť

| Výstup | Údaje a účel |
| --- | --- |
| Ponuka | Odberateľ, dodávateľ, termín, jednotlivé ceny, zľava, celková cena a poznámka |
| Súpis práce | Viacero schválených alebo rozpracovaných zákaziek, množstvá a verzie bez samostatného poľa odberateľa a cien |
| Porovnanie A + B | Obe ponuky, ich termíny, položky a rozdiely cien vrátane zliav, bez poznámok |
| Pracovný list | Od schválenia. Názov práce, termín, položky, množstvá a kontrolné značky. Vynecháva obe strany, ceny a poznámku |
| Preberací list | Od začatia prác. Obsahuje aj obe strany, miesto na výhrady, dátum a ručné podpisy. Vynecháva ceny aj poznámku |

Pred odovzdaním over všetky položky. Potvrdením sa uloží zmena stavu na Hotovo. Kontrolné značky sú len v pamäti otvorenej karty pre dané číslo a verziu. Načítanie stránky alebo zmena verzie ich zruší. Pri dokončenej zákazke možno vytlačiť čistý formulár. Potvrdenie v programe nenahrádza podpis odberateľa.

Verejná ukážka používa tlač prehliadača. Windows zostava vytvára ponuku, pracovný a preberací list priamo ako PDF. Porovnanie a súpis využívajú aj v nej tlač prehliadača. Skontroluj názvy položiek aj názov zákazky, ktoré môžu obsahovať vlastné údaje. V nastaveniach tlače vypni hlavičky a päty, ak nechceš uviesť lokálnu adresu.

## Rozhranie a údaje

Verejná ukážka na `/play/dielna/` drží modelové zmeny v úložisku karty pre konkrétny jazyk. Vypnuté úložisko obmedzí zmeny na otvorenú stránku. Používaj vymyslené údaje.

Program pre Windows počúva na 127.0.0.1. Odtlačok ZIP možno pred rozbalením porovnať s priloženým súborom cez `Get-FileHash -Algorithm SHA256`. Balík nemá digitálny podpis. Prechod zo staršej verzie zachováva tabuľky jobs, items a history. Po zavretí všetkých okien služby zálohuj celý priečinok data. Databáza je lokálna a nešifrovaná.

| Operácia | Výsledok |
| --- | --- |
| GET /api/jobs | Zákazky a aktuálne verzie od najbližšieho termínu |
| POST /api/jobs | Uloženie alebo posun stavu v jednej transakcii. Staršia verzia vráti 409. Rozpísaná ponuka zostáva vo formulári. Vytvorenie samostatnej zákazky vyžaduje potvrdenie. |
| POST /api/jobs, op = variant | Skontroluje číslo, verziu a obe strany. V jednej transakcii založí samostatný návrh v1 bez úpravy pôvodnej ponuky. |
| POST /api/jobs, op = handover | Prijme číslo, verziu a presne raz každý index od 0 do počtu položiek mínus 1. Zo stavu V práci prejde na Hotovo. |
| POST /api/check | Overí všetky dvojice id a revision v jednej čítacej transakcii pred spoločnou tlačou. Konflikt vráti 409. |
| POST /api/sheet.pdf | id, revision, lang (sk alebo en), kind (work alebo handover) a checked so zoznamom označených indexov. Čiastočný zoznam je pri tlači dovolený. |
| GET /api/jobs/1/quote.pdf?revision=2&lang=sk | PDF len pri zodpovedajúcej verzii. Bez parametra sa kvôli kompatibilite vráti posledná verzia. |
| GET /api/export.csv | Celý prehľad vrátane odberateľa a sumy v centoch |
| POST /api/preparation.csv | Pole jobs so záznamami id a revision. Server načíta schválené a rozpracované zákazky v jednej čítacej transakcii. Starší výber vráti 409. Výstup je UTF-8 so stredníkmi a desatinnou čiarkou, bez samostatných cien a polí odberateľa. |
| POST /api/quit | Zastavenie služby po potvrdení |

Pri zmene údajov v inom okne obnov výber. Pred tlačou súpisu a porovnania sa skontrolujú zobrazené verzie. Kontrola nezamkne databázu počas práce v systémovom dialógu tlače. Súpis CSV obsahuje celý zvolený zoznam bez značiek. Rozhranie pri dokončení používa príkaz handover. Staršie lokálne klienty môžu pre kompatibilitu prejsť na Hotovo cez pôvodný príkaz advance aj bez kontrolného zoznamu. História nezaznamenáva spôsob potvrdenia.

## Kontroly

Príkazy pre Python a zostavu sú v [README](../README.md). Pre testy rozhrania treba Node.js 24, Edge, Playwright a axe-core.

```powershell
npm install --no-save --no-package-lock --ignore-scripts playwright@1.66.0 axe-core@4.14.1
node --test tests/workshop.test.mjs
$env:CHANNEL = 'msedge'
$env:DIELNA_PYTHON = (Resolve-Path .venv/Scripts/python.exe).Path
node tests/browser.mjs
$env:DIELNA_EXE = (Resolve-Path dist/release-1.2.0/Dielna/Dielna.exe).Path
node tests/browser.mjs
```

### Verzia 1.2.0, 28. 12. 2026

Na Windows x64 prebehli kontroly s Pythonom 3.14.11, ReportLab 5.1.3, PyInstallerom 6.22.3, Node.js 24, Playwrightom 1.66.0, axe-core 4.14.1 a Edge 159.0.4402.78. Všetky zákazky boli vymyslené. Testy spúšťali lokálnu službu cez štandardný vstup programu s parametrami pre samostatný adresár a bez automatického otvárania okna.

- Prešlo 18 testov Pythonu a sedem testov JavaScriptu. Nové prípady pokrývajú súbeh dokončenia jednej verzie, zachovanie zdrojovej ponuky, overenie kontrolných značiek, rozdiel pri opakovaných položkách, NFC, jednotky a 60 hraničných hodnôt.
- Rovnaký test v Edge prešiel zo zdrojov aj z rozbalenej distribúcie. V každom behu prešlo 27 kontrol axe vrátane chybových hlásení, prepínania kariet, tlače a konfliktov dvoch okien. Neaktuálny výber nevytvoril spoločný výtlačok. Na ukážke sa nespozorovali zápisy do API.
- Päť pohľadov na každej zo šírok 288, 320, 375, 390, 790, 1 024, 1 366 a 1 440 px prešlo osobitnou kontrolou rozloženia aj axe bez nálezu v testovaných pravidlách. Klávesy doľava, doprava, Home a End prepínajú časti zákazky. Dotyková emulácia na 390 px overila aj odovzdanie v oboch jazykoch. Fyzický telefón, tlačiareň ani konkrétna čítačka obrazovky neboli súčasťou skúšky.
- Nad kódom verzie 1.1 vznikla samostatná skúšobná databáza. Po otvorení a zatvorení zostavy 1.2 bez editácie sa nezmenil SHA-256 databázy. Po pridaní variantu a reštarte služba aj pôvodná čítacia funkcia načítali obe zákazky. Kontroly integrity a cudzích kľúčov prešli.
- Poppler a pypdf 7.3.1 overili 18 ukážkových dokumentov so 74 stranami A4 vrátane dlhých popisov a najvyšších povolených súm. Ďalších 18 dokumentov vzniklo cez rozhranie ukážky a rozbalenej aplikácie. Pre každý jazyk sa overili tri výstupy aplikácie v PDF, tlač lokálneho porovnania a päť ukážkových tlačových zostáv.
- Rozbalených 156 súborov sa zhodovalo s archívom. Všetkých osem súborov webu sa zhodovalo so zdrojmi. Kontrola zahŕňala cesty, pribalené dáta a 452 modulov vo vnútornom archíve. Údaje o autoroch v pôvodných knižniciach zostali zachované.

### Predchádzajúca verzia 1.1.0

Skúšky prebehli 18. 12. 2026 na Windows x64 s Pythonom 3.14.4, ReportLab 5.1.3, PyInstallerom 6.22.3 a Edge 159.0.4402.55. Vždy sa použil samostatný skúšobný adresár s vymyslenými údajmi.

- 12 testov Pythonu kontrolovalo zaokrúhľovanie, transakcie, súbeh, odmietnutie chybných vstupov, PDF aj exporty. Štyri testy Node porovnali hranice súm, filtrovanie termínov, ceny a zlučovanie riadkov.
- Rovnaké testy v Edge prešli proti zdrojovej službe aj EXE z rozbaleného ZIP. Pri staršom PDF vzniklo upozornenie a rozpracovanú zmenu v druhej karte bolo možné uložiť pod novým číslom. Prebehol posun až po platbu a kontrola súpisu pred aj po zmene verzie.
- Každý beh v Edge zahŕňal 17 automatických kontrol prístupnosti bez nálezov. Ukážka prešla interakciami v oboch jazykoch pri 288, 375, 790 a 1 366 px bez volania lokálneho API. Automatická kontrola nepokrýva všetky potreby používateľov čítačiek obrazovky.
- Zostava bola po ukončení spustená znova nad rovnakou skúšobnou databázou. Obidve zákazky a príslušné stavy pretrvali. SQLite integrity_check vrátil ok. Samotné otvorenie a zatvorenie nezmenilo odtlačok súboru.
- Poppler a pypdf overili vzorovú ponuku, prvé aj posledné riadky pri 60 položkách, dlhé názvy a slovenskú diakritiku. Náhľad tlače súpisu a ukážkovej ponuky sa zmestil na A4. Dlhšie ponuky majú viac strán podľa obsahu.

## Podklady k návrhu

Doplnené 28. 12. 2026. Vzorové údaje a technické kresby vznikli pre túto ukážku. Pri návrhu, implementácii, skúškach a dokumentácii bola použitá asistencia AI. Pôvod a licencia písma sú uvedené v [README](../README.md).

- Uzamknutie dohodnutého návrhu a samostatný ďalší návrh vychádzajú zo štúdia postupu pri [úprave cenovej ponuky](https://learn.microsoft.com/en-us/dynamics365/project-operations/sales/activation-and-revision). Dielňa dáva variantu vlastné číslo.
- Oddelenie položiek pre pracovníka od cenovej ponuky a listu na podpis vychádza z [prehľadu pracovného príkazu](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-experience) a [výkazu služby](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/create-service-report).
- Pravidlá pre konzistentný výber vychádzajú z [transakcií SQLite](https://www.sqlite.org/lang_transaction.html). Pri riziku staršej zmeny bol podkladom aj [RFC 9110 o podmienených požiadavkách](https://www.rfc-editor.org/rfc/rfc9110.html#name-if-match). Dielňa používa vlastné pole revision a výsledok 409.
- Prepínanie kariet, hlásenie súčtov a skladanie tabuľky na mobile vychádzajú z [WAI-ARIA Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), [stavových správ](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) a [prispôsobenia obsahu šírke](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).
- Pri tlači boli podkladom [stránkové médiá](https://www.w3.org/TR/css-page-3/), [delenie obsahu na strany](https://www.w3.org/TR/css-break-3/) a [tabuľky ReportLab](https://docs.reportlab.com/reportlab/userguide/ch7_tables/).

Prečítané 18. 12. 2026. Príklady zahraničných aplikácií slúžia len na návrh rozhrania.

- [Business.gov.au o príprave ponuky](https://business.gov.au/people/contractors/prepare-quotes) a [Odoo o cenových ponukách](https://www.odoo.com/documentation/saas-19.1/applications/sales/sales/sales_quotations.html) pomohli odlíšiť opis, množstvá, jednotkové ceny, zľavu, termín a súčet.
- [GOV.UK o súhrne chýb](https://design-system.service.gov.uk/components/error-summary/) a [kontrole zadaných údajov](https://design-system.service.gov.uk/patterns/check-answers/) viedli k oprave polí priamo zo zoznamu a k zachovaniu rozpísaných hodnôt.
- [Izolácia v SQLite](https://www.sqlite.org/isolation.html) opisuje konzistentné čítanie. [Zálohovanie SQLite](https://www.sqlite.org/backup.html) rozlišuje samostatné zálohovanie otvorenej databázy. Dielňa odporúča kopírovanie po riadnom ukončení služby.
- [Voľby PyInstaller](https://pyinstaller.org/en/stable/usage.html) vysvetľujú priečinok distribúcie a pracovné súbory. Skript balí len výstup aplikácie, bez zákaziek a skúšobných databáz.
