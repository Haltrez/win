# Search Console exports → opportunities report and deepen-queue refill

`npm run gsc` turns a Google Search Console **Performance** export (the CSV zip, no API access needed) into a
Markdown report of pages and queries that are close to page 1, and refills the "Next" section of
`content/deepen-queue.md` with the most-shown slot pages that have not been deepened yet. Script:
`scripts/gsc-opportunities.mjs` (Node built-ins only). It reads `content/` and never writes slot JSON or
`content/slot-descriptions.json`.

## 1. Export (once a week, e.g. Sunday)

1. Search Console → property `www.scatterdrop.com` → **Performance → Search results**.
2. Date range: **Last 7 days** for the weekly report, **Last 28 days** for the deepen-queue refill (more pages reach the
   1,000-row cap, see below). Keep "Search type: Web" and a plain date range. A *Compare* export is read too – both the
   9-column layout (current/previous per metric) and the 13-column one with *Difference* / *Fark* / *Diferencia*
   columns – but only the current period is used, and the Files table prints which header fed each metric
   (`clicks ← "Last 28 days Clicks"`, …) so you can check it. Any other multi-period layout stops with
   `compare-mode export not understood – re-export with a plain date range`.
3. Top right: **Export → Download CSV**. You get a zip like `www.scatterdrop.com-Performance-on-Search-2026-12-07.zip`
   with `Pages.csv`, `Queries.csv`, `Countries.csv`, `Devices.csv`, `Dates.csv`, `Search appearance.csv`, `Filters.csv`.
   Headers are in the UI language (Turkish, Latvian … all fine: columns are read by position, numbers like `%4,17` and
   `1.234` are understood). Tables are recognised by their rows (URLs → Pages, dates → Dates) and otherwise by the file
   name in English, Turkish, Spanish, German, French, Italian, Portuguese, Latvian, Polish or Russian (`Sorgular`,
   `Requêtes`, `Paesi`, `Dispositivos` …). A file that matches neither is listed as **unknown** in the Files table and
   left out of every section – unless it is the only such file, which is then read as the Queries table (a single
   exported Queries CSV). If a real export names a file differently, add the word to `HINTS` in the script.
4. Put it in the repo as `.gsc/<YYYY-MM-DD>/` (unzipped) or drop the zip itself into `.gsc/`. The folder is
   gitignored, so nothing from the export is ever committed and the daily publisher's "new pages this week" count
   (`git log --diff-filter=A`) is not inflated.

## 2. Run

```bash
npm run gsc                                   # newest .gsc/<date>/ (or .zip) → report on stdout + .gsc/report-<date>.md
npm run gsc -- .gsc/export.zip                # or any zip / folder / single CSV path
npm run gsc -- --write-queue --dry-run        # show what would be added to "## Next" in content/deepen-queue.md
npm run gsc -- --write-queue                  # write it (only the lines between "## Next" and the first "## Done" change)
npm run gsc -- --tr-candidates                # most-shown slot pages without content/i18n/tr/slots/<provider>/<slug>.json
```

Then commit `content/deepen-queue.md` as usual; the Monday run and the daily publisher take entries from the top.
Running `--write-queue` twice changes nothing the second time (existing "Next" entries are kept and only new ones are
appended until the queue holds `--queue-size`, default 60 = 30 Monday + 4 × 8 daily). A "Next" line may carry a note
after the key (`advantplay/big-net-bass  (do first)`): the key still counts as an entry and is never added again. A
line that does not start with `provider/slug` is kept untouched but reported with a warning.

Useful flags: `--min-pos 8 --max-pos 20 --min-impressions 20` (striking distance), `--page1-max 8`,
`--max-query-pos 30 --min-query-impressions 5`, `--limit 50` (rows printed per section), `--queue-size 60`,
`--queue-file <path>`, `--as-of YYYY-MM-DD` (a real calendar date; otherwise the date comes from the folder/zip name,
`Filters.csv`, `Dates.csv`, then today), `--report <path>`, `--self-test` (parser checks, no input needed), `--help`.
A flag that takes a value fails when the value is missing (`--limit --dry-run` → `--limit needs a value`).

## 3. What the report sections mean

| Section | Question it answers | Where to act |
|---|---|---|
| Files | Which CSV was recognised as what (`unknown` = name not recognised, rows neither URLs nor dates → left out of every section), row counts, compare-mode header mapping, duplicates merged, **cap warning** | Unknown file from a real export → add its word to `HINTS` in the script |
| (a) Striking distance | Pages at position 8–20 with ≥ 20 impressions, by impressions. Shows review word count, whether the slot is already in the deepen queue (Done/Next/no) and whether a tr/es page exists | Deepen the review (step 3a), add a Turkish page, fix `rtp`/`maxWin` if missing |
| (b) Page-1 low CTR | Pages at position ≤ 8 whose CTR is under half the median CTR of other pages in the same position bucket of *this* export | Rewrite the `content/slot-descriptions.json` line; the title is data-driven (name + RTP + max win, `src/lib/seo.ts`) |
| (c) Queries we could win | Queries at position 8–30, matched to a slot / provider / guide by stripping modifiers (demo, free, oyna, ücretsiz, tragamonedas …). **gap** = no page covers it; "series of N" = a family query (e.g. "big bass") | Gaps → `content/topic-queue.md` (long-tail first); matched → the page named |
| (d) Countries / Devices | Where impressions come from (Turkey signal) | Owner decisions (Turkish pages, geo) |
| (e) Indexing proxy | Slots with `addedAt` in the last 14 days and whether their URL shows up with impressions | A low share two weeks after a big batch → slow the pace (see §4) |
| (f) Zero-click | Slot pages older than 6 months with 0 clicks in the export | Pruning rule in `docs/CONTENT-PLAN.md` (improve, merge or noindex) – empty until mid-2027 |
| (g) No content file | Exported URLs whose slot/guide/provider no longer exists | Redirect or restore; slugs never change without a 301 |

Every threshold prints how many rows it dropped, so nothing disappears silently. URLs are normalised before mapping
(query strings, case, trailing slash, legacy `/slot/`, `/provider/`, `/category/` paths, `/slots/<provider>` →
`/providers/<provider>`); `/compare/*` is noindex and ignored; `/tr/slots/…` rows map to the translation file plus
the English slot.

## 4. The 1,000-row cap and the indexing check

- The UI export holds **at most 1,000 rows per table**. With 1,100+ slot pages, `Pages.csv` is truncated (sorted by
  clicks), so low-traffic pages are simply absent – the report says so whenever a table hits 1,000 rows. Everything
  "absent" or "0 impressions" is therefore a lower bound. To see the long tail, export again with a page filter
  (Performance → *New* → Page → "URLs containing" `/slots/wazdan/`) and drop that zip in as well; several zips in one
  `.gsc/<date>/` folder are merged.
- The **fortnightly indexing check** (`docs/WEEKLY-AGENT.md`, from 14 Dec 2026) needs the indexed-page *count*, which
  is not in the Performance export. Get it from **Indexing → Pages → Export** (gives `Table.csv` with "Indexed" /
  "Not indexed" counts per reason and `Chart.csv` with the daily series). Save it as `.gsc/<date>/indexing/Table.csv`
  and compare the "Indexed" line with the previous check by hand; section (e) of this report is only the
  impressions-based proxy for the same question.
