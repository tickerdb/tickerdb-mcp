# Claude connector listing

| Field | Answer |
| --- | --- |
| Server URL | `https://mcp.tickerdb.com/mcp` |
| Name | TickerDB |
| One-liner | Screen stocks, ETFs and crypto, research a company through time, and test ideas on history without look-ahead. |
| Categories | Finance and data, or the closest on the list |
| Documentation | https://tickerdb.com/docs/mcp |
| Privacy policy | https://tickerdb.com/privacy |
| Support | support@tickerdb.com |
| Icon | `plugins/claude/.claude-plugin/icon.png` |
| Slug | `tickerdb` (permanent once published) |

## Description

> TickerDB gives Claude daily and weekly data on US stocks, ETFs and crypto, with history from 2019.
>
> Ask which stocks match conditions you describe, how a company got to where it is, what usually followed a signal, or what changed on your watchlist. Each value comes as a number and as a named state, such as undervalued, oversold or strong uptrend. Every row uses only what was public by its date, so a test on past data sees what it would have seen then.
>
> You sign in with a TickerDB account; a free one works. How far back you can read, and whether financial statements, earnings and guidance are included, depends on your plan.
>
> TickerDB provides end-of-day data for research. It doesn't place trades and doesn't give investment advice.

## Use cases

- **Screen the market:** Which S&P 500 stocks are undervalued and oversold right now?
- **Research a company:** How have NVIDIA's trend and valuation changed since 2022?
- **Test an idea:** What happened in the 13 weeks after AAPL, MSFT, JPM, XOM and PG first became oversold on the weekly chart?
- **Review a watchlist:** What changed on my watchlist since last week?

**Needed first:** a TickerDB account. **Reads or writes:** both. It reads market data, and writes only to the user's own TickerDB watchlist and private saved tables.

## Sign-in and data

| Question | Answer |
| --- | --- |
| Is sign-in required? | Yes |
| How? | OAuth with dynamic client registration |
| Whose API is it? | Our own |
| Personal health data? | No |
| Sponsored content? | No |
| Moves money or places trades? | No. Crypto appears as price data only, beside stocks and ETFs. |
| Makes images, video or audio? | No |
| Collects the conversation? | No. The server receives only the inputs of each tool call. |

The acknowledgements on the Compliance step are yours to read and accept.
