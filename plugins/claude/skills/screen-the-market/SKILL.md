---
name: screen-the-market
description: Find stocks, ETFs or crypto that match conditions the user describes, such as cheap and oversold, a new uptrend, raised guidance or heavy insider buying, using TickerDB's named states. Use when the user asks which assets match something today or on a past date.
---

# Screen the market

Turn the user's words into filters on TickerDB's named states ("bands"), run one screen, and show what matched.

## Steps

1. **Find the fields.** Call `get_schema` once per idea in the request ("valuation zone", "rsi zone", "guidance direction"). It gives each field's name and the values it can take.
2. **Run one screen with `query`.** Put every condition in `filters`, ask only for the fields you'll show, and set `sort_by` and `limit`. Use `member_of` for an index, or `asset_class` for stocks, ETFs or crypto.
3. **Check the count.** A full page means there may be more: say so, or page with `offset`. If nothing matches, relax one condition, and tell the user which one.
4. **Show a short table:** the ticker and the fields that made it match. Give the date of the data.

If the user's words could mean different things ("cheap", "strong"), pick the closest field and say which one you used.

## Examples

Undervalued S&P 500 stocks that are oversold now, largest first:

```json
{"fields": ["market_cap_usd", "fundamentals_valuation_zone", "momentum_rsi_zone", "trend_direction"],
 "filters": [{"field": "fundamentals_valuation_zone", "op": "in", "value": ["undervalued", "deep_value"]},
             {"field": "momentum_rsi_zone", "op": "eq", "value": "oversold"}],
 "member_of": "sp500", "sort_by": "market_cap_usd", "limit": 20}
```

What changed: every band also has `_periods`, the number of rows it has held its value. `1` means it changed on that row. S&P 500 stocks that entered an uptrend this week:

```json
{"fields": ["market_cap_usd", "trend_direction", "trend_direction_prev"],
 "filters": [{"field": "trend_direction", "op": "in", "value": ["uptrend", "strong_uptrend"]},
             {"field": "trend_direction_periods", "op": "eq", "value": 1}],
 "timeframe": "weekly", "member_of": "sp500", "sort_by": "market_cap_usd", "limit": 20}
```

That includes moves between `uptrend` and `strong_uptrend`; `trend_direction_prev` shows where each came from.

Companies that raised guidance in the last five trading days: `guidance_direction` = `raised` and `guidance_direction_periods` <= 5. Guidance fields need a Pro or Commercial plan.

For a past date, add `"date": "2024-03-28"`. The screen then uses only what was public by then.

## Reading the data

- **Field names:** look them up with `get_schema`, e.g. `search="rsi zone"`. Don't guess them.
- **Blank values:** `null` means unknown, not zero or low. Keep those rows out of counts and averages, and say how many there were.
- **Dates:** a row dated D is known on D+1. Weekly rows are dated Sunday.
- **Filters:** filter, sort and limit in the call. Don't pull every row and filter it yourself.
- **Missing tools:** if a tool named here isn't in your list, run it with `call_tool`, e.g. `{"name": "get_statements", "params": {"ticker": "NVDA"}}`.
- **Plan limits:** if a call says the user's plan doesn't include something, say so and carry on with what you can read.

## What to leave out

Report what the data shows. Don't tell the user what to buy, sell or hold, how much to trade, or where a price will go. Don't make claims about how accurate or complete the data is.
