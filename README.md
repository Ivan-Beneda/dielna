# Dielňa

A local job book for small workshops. Build a quote, track the work, export an itemised Slovak PDF and mark the job as paid. Runs on the owner’s computer with Python, SQLite and an interface for the system browser.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=dielna&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=dielna) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![A local job and quote manager for tradespeople with Python, SQLite and PDF export](docs/preview.webp)

## Dielňa 1.1.0 pre Windows x64

[Príprava práce](docs/prep.webp) · [Výpočty, súkromie, zdroje a testy](docs/verification.md) · [Návod pre Windows](START.txt)

V zozname zapni **Do 7 dní**. Filter ukáže schválené a rozpracované zákazky s termínom od dneška do šiesteho nasledujúceho dňa vrátane. Po termíne sú samostatne. Pri hľadaní materiálu môžeš napísať aj `skarovka` bez diakritiky.

V **Príprave práce** vyber zákazky. Zhodné názvy s rovnakou jednotkou sa spočítajú. Hodiny a kilometre sú oddelené. Výstup môžeš vytlačiť aj so značkami pri pripravených položkách. Zaškrtnutia sa pri zmene výberu vynulujú. Súpis CSV obsahuje množstvá, jednotky a odkazy na verzie zákaziek. Pred ďalším zdieľaním skontroluj samotné popisy položiek.

Tlačidlo **Použiť položky** pripraví nový návrh s položkami a dodávateľom pôvodnej ponuky. Odberateľa vyber nanovo. Poznámku a zľavu treba doplniť osobitne. Jednotlivú položku možno prevziať aj počas úpravy ponuky. Výber nastaví množstvo na jednu jednotku a zachová zobrazenú cenu.

## Try it

1. [Download the Windows ZIP](https://github.com/Ivan-Beneda/dielna/releases/latest), extract the whole folder into a writable location and open `Dielna.exe`. The console displays the local address. No account is needed.
2. Add a job, customer, supplier, due date and materials. Set quantities and prices, then save. Use **Ponuka PDF** to produce a price offer.
3. Approve the quote, start work, mark delivery and record payment. Open the history to inspect changes. A backward step is also available.
4. Use **Ukončiť** to shut down the service. Back up the entire `data` folder while the application is closed. Keep that folder when upgrading.

The public sample starts with five invented jobs and offers browser printing. Its edits stay in session storage. The Windows application starts empty and creates real PDF files.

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

Build on x64 Windows with `.venv/Scripts/python -m pip install pyinstaller==6.22.3` in the same environment and `./build.ps1 -Python .venv/Scripts/python.exe`. The build writes a fresh `dist/release-1.1.0/` directory, a ZIP and a companion SHA-256 file. Choose a new path with `-Output` to avoid reusing an existing folder. The executable is unsigned. The tests cover concurrent updates, locking an approved quote, invalid lines, status transitions, duplicate requests, CSV formula prefixes, origin checks, and multi-page PDF output.

## Scope

The desktop application is for a trusted local user. Its SQLite file is unencrypted. CSV is a summary with cent amounts. Back up the database separately. Prices are entered directly, with no tax calculation, payment processing or invoice issuance. The interface supports Slovak and English. The exported quote and validation messages are in Slovak.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
