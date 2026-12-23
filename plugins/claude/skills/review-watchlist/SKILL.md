---
name: review-watchlist
description: Review what changed for the assets the user follows on their TickerDB watchlist, or for a list of tickers they name, and change the watchlist when they ask. Use for daily or weekly check-ins and requests like "anything new on my stocks?".
---

# Review a watchlist

Tell the user what changed since they last looked, most important first, and keep quiet about the rest.

## Steps

1. **Get the changes.**
   - For the user's own watchlist: `get_watchlist_diff`. It covers earnings, big price moves, trend changes, insider trades, analyst changes, serious filings and dividend cuts since the last check.
   - For tickers the user names: `get_diff` with `tickers`, and `timeframe: "weekly"` for a weekly review.
2. **Look closer only where it matters.** For the one to three biggest changes, call `get_summary` on that ticker with the `fields` you need.
3. **Write a short review.** One line per asset that changed: what changed, from what to what, and the date. End with one line naming the assets with nothing new.

A full `get_watchlist_diff` remembers when it ran, so the next one starts from there. To look at a period again, pass `since`, up to 31 days back.

If the watchlist is empty, say so and ask which tickers to follow.

## Changing the watchlist

`add_watchlist_tickers` and `remove_watchlist_tickers` change the user's account. Use them only when the user asks, with the tickers they named. Then say what was added or removed, and name any ticker that came back as unknown. Crypto tickers end in USD, e.g. `BTCUSD`.

## Reading the data

- **Field names:** look them up with `get_schema`, e.g. `search="rsi zone"`. Don't guess them.
- **Blank values:** `null` means unknown, not zero or low. Keep those rows out of counts and averages, and say how many there were.
- **Dates:** a row dated D is known on D+1. Weekly rows are dated Sunday.
- **Filters:** filter, sort and limit in the call. Don't pull every row and filter it yourself.
- **Missing tools:** if a tool named here isn't in your list, run it with `call_tool`, e.g. `{"name": "get_statements", "params": {"ticker": "NVDA"}}`.
- **Plan limits:** if a call says the user's plan doesn't include something, say so and carry on with what you can read.

## What to leave out

Report what the data shows. Don't tell the user what to buy, sell or hold, how much to trade, or where a price will go. Don't make claims about how accurate or complete the data is.
