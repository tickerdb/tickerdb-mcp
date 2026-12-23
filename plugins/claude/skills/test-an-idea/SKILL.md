---
name: test-an-idea
description: Test a trading or investing idea on TickerDB's point-in-time history without look-ahead, and compare it with doing nothing special. Use when the user asks whether a rule or signal has worked, what usually happened after something, or for a backtest.
---

# Test an idea on history

The result is only useful if each decision uses what was known then. Keep to these steps, in this order.

## Steps

1. **Write the rule down** before looking at any returns: which assets, what the signal is, when it buys, when it sells, and what it is compared with. Ask if the signal or the holding period isn't clear.
2. **Find the fields** with `get_schema`.
3. **Check the cost.** `query` with `start`, `end` and `dry_run: true` says how many rows and credits it takes. `get_account` says how far back the user's plan reads.
4. **Pull weekly rows with bars.** Weekly is enough for multi-year questions and is about a fifth of the rows. Use `adjustment: "split_dividend"` so returns include dividends:

```json
{"fields": ["momentum_rsi_zone", "momentum_rsi_zone_periods"], "tickers": ["AAPL", "MSFT", "JPM", "XOM", "PG"],
 "start": "2023-01-01", "end": "2025-12-31", "timeframe": "weekly", "ohlcv": true, "adjustment": "split_dividend",
 "store_as": "bars", "fetch_all": true}
```

   If `query` has no `store_as`, leave the last two out. Ask for a few tickers at a time, follow the page tokens, and do step 5 in code.
5. **Enter at the next row's open.** A row dated D is known on D+1, so the signal on one row buys at the open of the next one. Never use the signal row's own prices.
6. **Compare with every other week** for the same assets and holding period. A rise that ordinary weeks also had isn't an edge.
7. **Report:** the rule, the period, the number of signals, the average and the share that rose, the comparison, and what the test leaves out.

## The test in SQL

With `store_as`, run it in `query_data`. This buys after each new oversold week and sells 13 weeks later:

```sql
WITH bars_ahead AS (
  SELECT asset_id, date, momentum_rsi_zone AS zone, momentum_rsi_zone_periods AS age,
         LEAD(ohlcv_open, 1) OVER w AS entry, LEAD(ohlcv_open, 14) OVER w AS exit
  FROM bars WINDOW w AS (PARTITION BY asset_id ORDER BY date))
SELECT CASE WHEN zone = 'oversold' AND age = 1 THEN 'signal' ELSE 'every other week' END AS kind,
       count(*) AS weeks, sum(exit IS NULL) AS no_exit,
       round(avg(exit / entry - 1) * 100, 2) AS avg_return_pct,
       round(avg(CASE WHEN exit > entry THEN 100.0 WHEN exit IS NOT NULL THEN 0 END), 1) AS up_pct
FROM bars_ahead GROUP BY kind
```

On those five stocks it finds one signal in three years. One signal says nothing either way: widen the assets or the period.

## What makes a test wrong

- **Too few signals.** Give the count first. Below about 30, say the result could be chance.
- **Today's list of stocks.** Testing on today's index members only picks the survivors. `member_of: "sp500"` uses the members known on each date. It returns only the weeks an asset was a member, so pull those assets again with `tickers` to find exits after they left.
- **Missing exits.** `no_exit` counts signals without a full holding period. Say how many there were.
- **Overlap.** Signals close together, or in many stocks in the same week, aren't independent results.
- **Trying many versions.** Say how many you tried. The best of twenty looks good by luck.
- **Costs.** This leaves out fees, spreads and taxes. Say so.

Past results don't show what will happen next. Say that once, plainly.

## Reading the data

- **Field names:** look them up with `get_schema`, e.g. `search="rsi zone"`. Don't guess them.
- **Blank values:** `null` means unknown, not zero or low. Keep those rows out of counts and averages, and say how many there were.
- **Dates:** a row dated D is known on D+1. Weekly rows are dated Sunday.
- **Filters:** filter, sort and limit in the call. Don't pull every row and filter it yourself.
- **Missing tools:** if a tool named here isn't in your list, run it with `call_tool`, e.g. `{"name": "get_statements", "params": {"ticker": "NVDA"}}`.
- **Plan limits:** if a call says the user's plan doesn't include something, say so and carry on with what you can read.

## What to leave out

Report what the data shows. Don't tell the user what to buy, sell or hold, how much to trade, or where a price will go. Don't make claims about how accurate or complete the data is.
