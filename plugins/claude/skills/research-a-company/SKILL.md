---
name: research-a-company
description: Explain where one company, ETF or crypto asset stands now and how it got there, using TickerDB's point-in-time history of trend, valuation, financial statements, earnings, guidance and insider trades. Use when the user asks about a single ticker, now or on a past date.
---

# Research one company through time

Start with where it stands, then show what changed, then go to the source for the parts the user cares about.

## Steps

1. **Where it stands.** `get_summary` with `ticker`. Trim it with `fields` to the sections you need, e.g. `["trend", "momentum", "fundamentals", "guidance"]`.
2. **How it got there.** Take a few points across the years, then the dates one state changed:

```json
{"ticker": "NVDA", "timeframe": "weekly", "start": "2022-01-01", "end": "2026-12-20", "sample": "even", "limit": 8,
 "fields": ["trend_direction", "fundamentals_valuation_zone", "fundamentals_pe_ratio"]}
```

```json
{"ticker": "NVDA", "timeframe": "weekly", "field": "trend_direction", "limit": 5}
```

3. **The source, for what the question needs:**
   - Financial statements: `get_statements`, with `lines` to keep it short.
   - Earnings releases, GAAP beside the company's adjusted figures: `get_earnings`.
   - The company's own forecasts and whether it met them: `get_guidance`.
   - Insiders: `get_insiders` with `ticker` gives each person's `slug`, then `get_insider_trades` with `open_market_only`.
4. **Write it up:** the answer first, then the few facts that support it, each with its date. Link the SEC filing when the reply has one.

Statements, earnings and guidance need a Pro or Commercial plan.

## Looking back to a date

To see what was known on a day, use `date` in `get_summary` and `as_of` in the statement, earnings and guidance tools. NVIDIA as filed by the end of June 2023:

```json
{"ticker": "NVDA", "as_of": "2023-06-30", "lines": "revenue,net_income,free_cash_flow", "limit": 3}
```

Don't mix in what you know happened later. If you add it for context, say that it came later.

Adjusted figures are the company's own measure, and companies define them differently. Name them as adjusted, and don't compare one company's adjusted number with another's GAAP number.

## Reading the data

- **Field names:** look them up with `get_schema`, e.g. `search="rsi zone"`. Don't guess them.
- **Blank values:** `null` means unknown, not zero or low. Keep those rows out of counts and averages, and say how many there were.
- **Dates:** a row dated D is known on D+1. Weekly rows are dated Sunday.
- **Filters:** filter, sort and limit in the call. Don't pull every row and filter it yourself.
- **Missing tools:** if a tool named here isn't in your list, run it with `call_tool`, e.g. `{"name": "get_statements", "params": {"ticker": "NVDA"}}`.
- **Plan limits:** if a call says the user's plan doesn't include something, say so and carry on with what you can read.

## What to leave out

Report what the data shows. Don't tell the user what to buy, sell or hold, how much to trade, or where a price will go. Don't make claims about how accurate or complete the data is.
