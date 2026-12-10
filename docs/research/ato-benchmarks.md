# R&D notes: Accountant Genie

Research, notes and design thinking for the Accountant Genie product. The real Accountant Genie codebase (with `server/samples/ato-benchmarks/`, `getProfitAndLoss`, and its own CLAUDE.md) lives elsewhere, so claims about that code cannot be verified from here. Keep English for technical terms: turnover, cost of sales, band, ratio, benchmark.

## Topic 1: ATO benchmark report — AI or rules?

Source: a design page titled "Should AI write the ATO benchmark report, or should rules?" (Accountant Genie · Reports), reviewed from screenshots on 2026-11-23.

### The question

How to turn a client's ledger plus the ATO Small Business Benchmarks into a report: fixed system rules, an LLM, or both.

### Conclusion on the page

System rules generate every figure. The report is arithmetic on two tables already held: the ATO ranges and the client's P&L. AI adds nothing to the numbers and breaks the product rule that an LLM never calculates a tax figure (an LLM may classify, never compute; never parse free text for an accounting decision).

### What the ATO file contains

One sheet, "Key ratios 2023-24", from the 2023–24 workbook (data.gov.au, CC BY 2.5 AU).

- 100 industries, one row each, every name matching the product's industry list exactly.
- All 100 have a Total expenses ÷ turnover range.
- 53 also have a Cost of sales ÷ turnover range (retail, food, trades with stock).
- 2–3 turnover bands per industry, stored as text ("$65,000 - $250,000", "More than $600,000"); 4 industries have only two bands.
- Ratios are stored as fractions (0.81 = 81%). A dash or "N/A" means the ATO publishes no range.
- Not in the file: labour, rent and motor vehicle ratios, the averages, and which ratio is the ATO's "key" one.

Sample row, Coffee shops: total expenses 73–86% / 81–90% / 86–93% and cost of sales 34–42% / 35–41% / 33–38% for the low / medium / high bands; bands start $65,000 – $250,000, then $250,001 – $600,000.

### The three approaches

- **A, System rules (recommended, build this).** Import and check the ATO workbook once a year. Per client: P&L for the year → account map → ratios → band and range lookup → report (page, Excel, PDF). Same answer every run, traceable to journal lines, $0 per report.
  - Account map: turnover = accounts 200, 201, 213 less 290; cost of sales = COGS accounts; total expenses = all, less income tax and disposals.
- **B, AI writes the report (not suitable, don't build).** Sends the whole P&L and ATO table to a model. Arithmetic can be wrong, the answer differs per run, the wrong band is possible, no journal line sits behind a figure, tokens are spent on every view. The ATO uses these ratios to look for unreported income, so a wrong figure is a real risk to the client.
- **C, Rules plus AI commentary (optional, later, only if accountants ask).** Approach A unchanged. The AI gets the structured result only (no narrations, names or account numbers) and writes two or three sentences. A rule then checks that every number in the text appears in the result, or the paragraph is dropped. A fixed sentence per verdict covers most of this with no AI.

### Worked example (made-up café, FY2026, Pty Ltd)

- Turnover $420,000 → band $250,001 – $600,000. Cost of sales $175,000. Total expenses $372,000.
- Cost of sales ÷ turnover = 41.67% → 42%. Range 35–41%. Above range.
- Expected turnover from cost of sales = 175,000 ÷ 41% to 175,000 ÷ 35% = $426,829 to $500,000. Actual is $6,829 under.
- Total expenses ÷ turnover = 88.57% → 89%. Range 81–90%. Within range.

### Build plan for Approach A

1. Tables for a benchmark release: release (year, file hash, who published) → industry → band (from/to in cents) → range (whole %). Platform data, never edited in place.
2. Importer for this exact workbook: reads header names, parses the band text and "N/A", turns 0.81 into 81. Preview, then publish, with an audit row.
3. Account map in code, versioned.
4. Benchmark service: reads `getProfitAndLoss` for the year, picks the band, works the ratios and expected turnover, lists data quality warnings.
5. Report page, Excel and PDF, under Reports and in the EOFY pack, with release year, map version and CC BY attribution.
6. Tests: all 100 rows parse, band edges, below the lowest band, rounding at .5, the worked example, the cross-firm (IDOR) test.

### Decisions still open (the user's to make)

- Labour, rent and motor vehicle: ship with the two ratios in the file, or have staff type the other three from the ATO website each year (about 900 figures).
- Account map sign-off: the registered tax advisor should confirm it, including 672 disposals, 679 income tax, and the fallback when sales are under half of total income.
- Industries with no benchmark: the other 46 industries and "Other" show "No ATO benchmark for this industry".
- Partial year: current year to date, annualised to pick the band and marked provisional, or completed years only.

### Issues found when reviewing the page

- Rounding edge case: the ratio verdict uses the rounded percentage, the expected-turnover check uses the unrounded one. A ratio of 41.4% rounds to 41% ("within range") while expected turnover still says "under the expected range". Both checks should use one rule, and a test should cover it.
- The box heading "Ratios in whole cents" does not match its text "rounded to whole %".
- On the third bar of the worked example, the "→ 89%" label overlaps the marker label.
- The comparison table says Approach C sends "Ratios only" to the provider, but the flow sends numbers and verdicts including expected turnover in dollars.
