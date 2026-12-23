# Claude plugin listing

| Field | Answer |
| --- | --- |
| Repository | `tickerdb/tickerdb-mcp` |
| Plugin path | `plugins/claude` |
| Branch | leave empty (`main`) |
| New versions | GitHub push webhook, the default |

Select **Validate**. The name, description, icon and README come from the repository, so there is nothing to type on the Listing step.

## Data handling

| Question | Answer |
| --- | --- |
| Reads or stores personal data? | Yes, a little: the TickerDB account the user signs in with, and its watchlist. Nothing from the user's files. |
| Sends data to services other than its connector? | No. Its only connection is `mcp.tickerdb.com`. |
| How long is data kept? | Request logs 90 days. Saved result tables 24 hours after last use. Account data until the account is deleted, then removed within 30 days. |
| Meant for people under 18? | No |

The four acknowledgements on the Compliance step are yours to read and accept.

## Checked

- `claude plugin validate plugins/claude --profile directory --strict` passes.
- In Claude Code, all four skills load and the server asks for sign-in.
- Each skill was tried with a real question, on this server's code and TickerDB's test data.
