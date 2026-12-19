# Dielňa 1.1.0 – používanie a overenie

Stav k 18. 12. 2026. Aplikácia pripravuje cenové ponuky. Užívateľ zodpovedá za doplnenie dohodnutého rozsahu, ceny, podmienok aj poznámky. Označenie ako uhradená je záznam používateľa. Aplikácia sa nepripája k banke, neposiela ponuky a nevystavuje faktúry.

## Od položiek po výrobu

- Množstvo sa zadáva od 0,01 do 10 000. Jednotková cena je od 0 do 100 000 eur. Čiarka aj bodka fungujú ako desatinný oddeľovač. Tretie desatinné miesto sa odmietne. Ak vo formulári niečo chýba, po pokuse o uloženie dostaneš zoznam s odkazmi na príslušné polia.
- Výpočet pracuje s celými stotinami jednotky a centmi. Pre 1,50 ks po 1,99 € je cena 2,985 €, po zaokrúhlení riadka 2,99 €. Zľava 7 % z tejto sumy je po zaokrúhlení 0,21 €. Ponuka vyjde na 2,78 €. Zľava sa počíta raz zo súčtu už zaokrúhlených riadkov.
- Prehľad práce sčíta množstvá v hodinách pri schválených a rozpracovaných zákazkách. Ide o zadaný objem práce. Už odpracované hodiny aplikácia nezisťuje. Čiastka na úhradu pokrýva dokončené zákazky pred zaznamenaním platby.
- Pri súpise sa zjednotí zápis diakritiky v Unicode NFC a viacnásobné medzery. Veľkosť písmen ostáva významná. Názov aj jednotka sa musia zhodovať. Z rôznych cien nevzniká automatická priemerná cena. Hodiny sú práca, kilometre doprava a zvyšné jednotky samostatné položky. Rozdielne druhy alebo rozmery materiálu preto pomenuj presne.
- Uloženú ponuku môžeš vytlačiť v ukážke alebo stiahnuť ako PDF v programe pre Windows. PDF nesie číslo verzie a dátum exportu. Súpis aj ponuka používajú nastavené jednotky a ceny. Program nepočíta DPH. História obsahuje verzie, úkony, časy a sumy. Staré položky z nej nemožno zrekonštruovať.

## Rozhranie a údaje

Verejná ukážka na `/play/dielna/` drží modelové zmeny v úložisku karty pre konkrétny jazyk. Vypnuté úložisko obmedzí zmeny na otvorenú stránku. Používaj vymyslené údaje.

Program pre Windows počúva na 127.0.0.1. Odtlačok ZIP možno pred rozbalením porovnať s priloženým súborom cez `Get-FileHash -Algorithm SHA256`. Balík nemá digitálny podpis. Prechod zo staršej verzie zachováva tabuľky jobs, items a history. Po zavretí všetkých okien služby zálohuj celý priečinok data. Databáza je lokálna a nešifrovaná.

| Operácia | Výsledok |
| --- | --- |
| GET /api/jobs | Zákazky a aktuálne verzie od najbližšieho termínu |
| POST /api/jobs | Uloženie alebo posun stavu v jednej transakcii. Staršia verzia vráti 409. Rozpísaná ponuka zostáva vo formulári. Vytvorenie samostatnej zákazky vyžaduje potvrdenie. |
| GET /api/jobs/1/quote.pdf?revision=2 | PDF len pri zodpovedajúcej verzii. Bez parametra sa kvôli kompatibilite vráti posledná verzia. |
| GET /api/export.csv | Celý prehľad vrátane odberateľa a sumy v centoch |
| POST /api/preparation.csv | Pole jobs so záznamami id a revision. Server načíta schválené a rozpracované zákazky v jednej čítacej transakcii. Starší výber vráti 409. Výstup je UTF-8 so stredníkmi a desatinnou čiarkou, bez samostatných cien a polí odberateľa. |
| POST /api/quit | Zastavenie služby po potvrdení |

Tlač súpisu používa zobrazenú verziu a zachová zaškrtnutia. CSV pripravuje celý zvolený zoznam bez značiek. Ak pracuješ vo viacerých kartách, pred tlačou obnov údaje a vyber zákazky znova.

## Kontroly

Príkazy pre Python a zostavu sú v [README](../README.md). Pre testy rozhrania treba Node.js 24, Edge, Playwright a axe-core.

```powershell
npm install --no-save --no-package-lock --ignore-scripts playwright@1.62.1 axe-core@4.14.1
node --test tests/workshop.test.mjs
$env:CHANNEL = 'msedge'
$env:DIELNA_PYTHON = (Resolve-Path .venv/Scripts/python.exe).Path
node tests/browser.mjs
$env:DIELNA_EXE = (Resolve-Path dist/release-1.1.0/Dielna/Dielna.exe).Path
node tests/browser.mjs
```

Skúšky prebehli 18. 12. 2026 na Windows x64 s Pythonom 3.14.4, ReportLab 5.1.3, PyInstallerom 6.22.3 a Edge 159.0.4402.55. Vždy sa použil samostatný skúšobný adresár s vymyslenými údajmi.

- 12 testov Pythonu kontrolovalo zaokrúhľovanie, transakcie, súbeh, odmietnutie chybných vstupov, PDF aj exporty. Štyri testy Node porovnali hranice súm, filtrovanie termínov, ceny a zlučovanie riadkov.
- Rovnaké testy v Edge prešli proti zdrojovej službe aj EXE z rozbaleného ZIP. Pri staršom PDF vzniklo upozornenie a rozpracovanú zmenu v druhej karte bolo možné uložiť pod novým číslom. Prebehol posun až po platbu a kontrola súpisu pred aj po zmene verzie.
- Každý beh v Edge zahŕňal 17 automatických kontrol prístupnosti bez nálezov. Ukážka prešla interakciami v oboch jazykoch pri 288, 375, 790 a 1 366 px bez volania lokálneho API. Automatická kontrola nepokrýva všetky potreby používateľov čítačiek obrazovky.
- Zostava bola po ukončení spustená znova nad rovnakou skúšobnou databázou. Obidve zákazky a príslušné stavy pretrvali. SQLite integrity_check vrátil ok. Samotné otvorenie a zatvorenie nezmenilo odtlačok súboru.
- Poppler a pypdf overili vzorovú ponuku, prvé aj posledné riadky pri 60 položkách, dlhé názvy a slovenskú diakritiku. Náhľad tlače súpisu a ukážkovej ponuky sa zmestil na A4. Dlhšie ponuky majú viac strán podľa obsahu.

## Podklady k návrhu

Prečítané 18. 12. 2026. Príklady zahraničných aplikácií slúžia len na návrh rozhrania.

- [Business.gov.au o príprave ponuky](https://business.gov.au/people/contractors/prepare-quotes) a [Odoo o cenových ponukách](https://www.odoo.com/documentation/saas-19.1/applications/sales/sales/sales_quotations.html) pomohli odlíšiť opis, množstvá, jednotkové ceny, zľavu, termín a súčet.
- [GOV.UK o súhrne chýb](https://design-system.service.gov.uk/components/error-summary/) a [kontrole zadaných údajov](https://design-system.service.gov.uk/patterns/check-answers/) viedli k oprave polí priamo zo zoznamu a k zachovaniu rozpísaných hodnôt.
- [Izolácia v SQLite](https://www.sqlite.org/isolation.html) opisuje konzistentné čítanie. [Zálohovanie SQLite](https://www.sqlite.org/backup.html) rozlišuje samostatné zálohovanie otvorenej databázy. Dielňa odporúča kopírovanie po riadnom ukončení služby.
- [Voľby PyInstaller](https://pyinstaller.org/en/stable/usage.html) vysvetľujú priečinok distribúcie a pracovné súbory. Skript balí len výstup aplikácie, bez zákaziek a skúšobných databáz.
