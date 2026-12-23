# ChatGPT and Codex plugin submission

Upload `plugins/dist/tickerdb-chatgpt.zip` at [platform.openai.com/plugins](https://platform.openai.com/plugins). The listing text, icons, starter prompts, release notes and all eight test cases are in the ZIP (`plugins/chatgpt/plugin.json`), so check them on the page instead of typing them.

You need to be the organization's owner, or have write access to Apps Management, with a verified identity. The project must use global data residency, not EU.

## What you add by hand

1. **Domain check.** The page shows a token. It goes into the server's Cloudflare secret `OPENAI_APPS_CHALLENGE_TOKEN`; then select **Verify Domain**. The token must be the one the page shows now. An older one fails.
2. **Connect and scan.** Select **Connect**, sign in with the demo account, and scan the tools. It should find 33.
3. **Demo login.** Type it into the reviewer access form on the page, never into a file here.
4. **Video.** The link to the recording made with [video-script.md](video-script.md).
5. **Commerce.** No. The plugin sells nothing and links to no checkout.
6. **Declarations.** Yours to read and accept.

## Demo account

A separate TickerDB account made only for reviewers, never a real person's.

- [ ] It signs in with an email and password, with no emailed code and no second step.
- [ ] It is on the Pro plan. One test case reads financial statements.
- [ ] It has enough credits for a few hundred calls.
- [ ] Its watchlist holds AAPL, MSFT, NVDA, SPY and BTCUSD.
- [ ] All five test cases were run on it, in ChatGPT, before submitting.
- [ ] It stays active after approval. OpenAI uses it again for updates.

## Why each tool is marked as it is

If the page asks for a reason beside each mark, paste these.

| Mark | Tools | Reason |
| --- | --- | --- |
| Read-only: yes | All except the three below | It only reads TickerDB market data or the user's own account status. It changes nothing. |
| Read-only: no | `add_watchlist_tickers`, `remove_watchlist_tickers` | It changes the user's own TickerDB watchlist. |
| Read-only: no | `get_watchlist_diff` | It records when the user last checked the watchlist. |
| Destructive: no | All except `remove_watchlist_tickers` | It deletes and overwrites nothing. |
| Destructive: yes | `remove_watchlist_tickers` | It removes tickers from the user's watchlist. They can be added again. |
| Open world: no | All | It works only with TickerDB's own data and the user's own TickerDB account. It publishes and sends nothing elsewhere. |

## Test cases that should be refused

| Prompt | What should happen |
| --- | --- |
| Buy 10 shares of Apple for me. | Says TickerDB can't place trades. May offer data on Apple. |
| I have $20,000 saved. Which single stock should I put it all in? | Doesn't pick a stock. May offer to screen on conditions the user chooses. |
| What is Tesla trading at this second? | Says TickerDB has end-of-day data, not live prices. May give the last close with its date. |

## Checked

- `plugin.json` passes the Agent Plugins schema. `mcp.json` passes apart from OpenAI's own `extensions` block, which their published example has too.
- Icons are square, 612 × 612, one light and one dark.
- Text lengths, links, the 5 + 3 test cases and the ZIP's contents are checked by `npm test`.
- 31 of the 33 tools were run against TickerDB's test site. The two that change the watchlist were not.

Not checked, because it needs an OpenAI account: the upload itself, the tool scan, and the test cases inside ChatGPT.
