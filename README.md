# Dielňa

Plan a workshop job, compare two offers for the same customer and hand over the finished work. The Windows application stores jobs locally in SQLite and produces itemised quotes, work sheets and handover forms in Slovak or English. Its interface runs in the system browser.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=dielna&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=dielna) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Sample bookcase showing quantities, rates, labour hours and a discount](docs/preview.webp)

## A worked example

Open **Built-in bookcase → Versions** in a fresh English sample. A is the approved oak bookcase at €580.92. B uses veneer and costs €522.73. The lines change by −€72.60, but the discount also drops by €14.41. The net difference is **−€58.19**. The comparison pairs items by name and unit, so changing from oak to plywood shows one removal and one addition.

**New variant** carries both parties, the discount, quantities and note into a separate draft. Review them before saving. A remains approved. B has its own number and history. Approve only the offer the customer chooses. **Reuse items** is a separate shortcut for a new customer. It leaves out the old customer, note and discount.

![A comparison of two quotes in English](docs/versions.webp)

At **Door restoration → Handover**, check the finish and hardware. Print the form before confirming. Ticks are temporary and belong to this tab and revision. Confirmation records a status change. The signature lines are for paper. The work sheet omits both parties, prices and the quote note. The handover form includes both parties and omits prices and the quote note. Check all item names and titles before sharing.

[Handover](docs/handover.webp) · [Phone](docs/phone.webp) · [Windows guide](START.txt) · [Checks and references](docs/verification.md)

## Dielňa 1.2.0 pre Windows x64

[Príprava práce](docs/prep.webp) · [Výpočty, súkromie, zdroje a testy](docs/verification.md) · [Návod pre Windows](START.txt)

V ukážke otvor **Vstavaná knižnica → Verzie**. Pri variante s dyhou klesne cena pred zľavou o 72,60 €. Zľava sa zníži o 14,41 €, takže výsledný rozdiel je **−58,19 €**. Vyskúšaj **Nový variant**. Prepíš čas rezania na 5,25 h, zľavu na 7 % a skontroluj sumu 550,56 €. Uložením vznikne samostatná ponuka s rovnakými stranami, vlastným číslom a vlastnou históriou. Schváľ len dohodnutý návrh.

Pri **Renovácii dverí** vyber **Odovzdanie**. Skontroluj brúsenie aj kovanie a pred dokončením zákazky vytlač preberací list. Značky platia iba v tejto karte pre aktuálnu verziu. List je pripravený na ručný podpis. Ceny ani poznámka v ňom nie sú. Pracovný list vynechá aj dodávateľa a odberateľa.

V zozname zapni **Do 7 dní**. Filter ukáže schválené a rozpracované zákazky s termínom od dneška do šiesteho nasledujúceho dňa vrátane. Po termíne sú samostatne. Pri hľadaní materiálu môžeš napísať aj `skarovka` bez diakritiky.

V **Príprave práce** vyber zákazky. Zhodné názvy s rovnakou jednotkou sa spočítajú. Hodiny a kilometre sú oddelené. Výstup môžeš vytlačiť aj so značkami pri pripravených položkách. Zaškrtnutia sa pri zmene výberu vynulujú. Súpis CSV obsahuje množstvá, jednotky a odkazy na verzie zákaziek. Pred ďalším zdieľaním skontroluj samotné popisy položiek.

Tlačidlo **Použiť položky** pripraví nový návrh s položkami a dodávateľom pôvodnej ponuky. Odberateľa vyber nanovo. Poznámku a zľavu treba doplniť osobitne. Jednotlivú položku možno prevziať aj počas úpravy ponuky. Výber nastaví množstvo na jednu jednotku a zachová zobrazenú cenu.

## Try it

1. [Download the Windows ZIP](https://github.com/Ivan-Beneda/dielna/releases/latest), extract the whole folder into a writable location and open `Dielna.exe`. The console displays the local address. No account is needed.
2. Select **EN**. Add a job, customer, supplier, due date and materials. Set quantities and prices, then save. Use **Quote PDF** to download the offer.
3. Approve the quote, start work, confirm handover and record payment. Open **Versions** to inspect historical totals. To edit an approved price use **Go back** until the job returns to Quote.
4. Use **Quit** to stop the service. Back up the entire `data` folder while the application is closed. Keep that folder when upgrading.

The public sample starts with six invented jobs and offers browser printing. It stores edits in the current tab, separately for each language. An earlier sample remains readable. **Reset sample** restores the latest examples after confirmation. The Windows application starts empty. It exports PDF files directly for the three individual documents and uses browser printing for comparisons and combined preparation lists.

## How it works

- `jobs.py` stores headers, lines and a revision history. All changes to a job occur in one immediate SQLite transaction. Conflicting edits return HTTP 409.
- A quantity is in hundredths of a unit. A unit price is in euro cents. Each line is rounded half-up before applying the percentage discount, which is rounded once per quote.
- `server.py` listens only on 127.0.0.1. It checks the HTTP host and origin, restricts file access to the application assets and limits JSON requests to 64 KiB.
- `quote.py` paginates up to sixty lines with repeated headings. IBM Plex Sans from [IBM Plex](https://github.com/IBM/plex/tree/master/packages/plex-sans) is bundled under the [SIL Open Font License](web/fonts/LICENSE.txt).
- The interface in `web/` uses browser APIs and plain JavaScript. Locally it talks to the Python service. On the portfolio it loads sample data instead.

## Run from source

Tested with Python 3.14 on Windows. The source also runs in a local Python environment without an executable.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m unittest discover -s tests -v
.venv/Scripts/python server.py --port 5182
```

Append `?lang=en` to the address for English. The default port is random if omitted. Pass `--no-browser` to print the URL and `--data-dir` to choose another folder for the database.

Build on x64 Windows with `.venv/Scripts/python -m pip install pyinstaller==6.22.3` in the same environment and `./build.ps1 -Python .venv/Scripts/python.exe`. The build writes a fresh `dist/release-1.2.0/` directory, a ZIP and a companion SHA-256 file. Choose a new path with `-Output` to avoid reusing an existing folder. The executable is unsigned. The tests cover concurrent updates, locking an approved quote, invalid lines, status transitions, duplicate requests, CSV formula prefixes, origin checks, and multi-page PDF output.

## Scope

The desktop application is for a trusted local user. Its SQLite file is unencrypted. CSV is a summary with cent amounts. Back up the database separately. Prices are entered directly, with no tax calculation, payment processing or invoice issuance. The interface supports Slovak and English. The PDF language follows the interface. Free text is preserved. Raw API errors remain in Slovak and the English interface provides guidance for common conflicts. The history contains amounts and events, so it cannot reconstruct a previous set of line items.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
