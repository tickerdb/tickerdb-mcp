# TickerDB

Ask Claude about US stocks, ETFs and crypto, and get answers from daily and weekly data with history from 2019. Each value comes as a number and as a named state, such as undervalued, oversold or strong uptrend. Every row uses only what was public by its date, so a test on past data sees what it would have seen then.

## What you can ask

- **Screen the market:** Which S&P 500 stocks are undervalued and oversold right now?
- **Research a company:** How have NVIDIA's trend and valuation changed since 2022?
- **Test an idea:** What happened in the 13 weeks after a stock's weekly RSI first became oversold?
- **Review your watchlist:** What changed on my watchlist since last week?

## Set up

Connect TickerDB when Claude asks. In Claude Code, run `/mcp` and choose tickerdb. A TickerDB page opens: sign in and click **Allow**. A free account works.

Each call uses your TickerDB credits. How far back you can read, and whether financial statements, earnings and guidance are included, depends on your [plan](https://tickerdb.com/docs#plans).

## What's inside

- Four skills: plain instructions, no scripts or hooks.
- One connection, to TickerDB's own server at `https://mcp.tickerdb.com/mcp`. It receives the questions Claude asks it, such as tickers, fields and dates, and nothing else from your chat or your files.
- Only two tools change your account: the ones that add to and remove from your watchlist. Checking your watchlist also records when you last checked. Large results are saved in a private table and deleted 24 hours after you last use it.

TickerDB provides end-of-day data for research. It doesn't place trades and doesn't give investment advice.

[Docs](https://tickerdb.com/docs/mcp) · [Support](https://tickerdb.com/support) · [Privacy](https://tickerdb.com/privacy) · [Terms](https://tickerdb.com/terms)
