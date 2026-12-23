# Submitting the plugins

What to do, in order. The texts to paste are in the files beside this one. No passwords or keys belong in this folder: the repository is public.

| Listing | Where | Text |
| --- | --- | --- |
| Claude connector | [claude.ai/directory/manage](https://claude.ai/directory/manage) → Submit new → MCP connector | [claude-connector.md](claude-connector.md) |
| Claude plugin | Same page → Submit new → Plugin bundle | [claude-plugin.md](claude-plugin.md) |
| ChatGPT and Codex plugin | [platform.openai.com/plugins](https://platform.openai.com/plugins) | [chatgpt.md](chatgpt.md) |

## Before anything is submitted

1. **Release the server.** Every tool title and the address `https://mcp.tickerdb.com/mcp/full` must be live. The ChatGPT plugin doesn't work without that address.
2. **Merge the plugins.** The Claude directory reads `plugins/claude` from the `main` branch.
3. **Prepare the demo account.** See [the list](chatgpt.md#demo-account).

## Claude, about 30 minutes

You need a paid Claude plan. Do the connector first: the plugin uses it.

1. Connect TickerDB at claude.ai and try each tool once. The form asks you to confirm this.
2. Submit the connector with the text in [claude-connector.md](claude-connector.md).
3. Submit the plugin with [claude-plugin.md](claude-plugin.md). The page asks you to connect the GitHub account that can push to this repository.
4. When each one is approved, open it on the same page and select **Publish**.

## ChatGPT and Codex, about an hour plus the video

1. Verify your identity, or the business, in the OpenAI platform settings. The name must be the one you publish under.
2. Record the video with [video-script.md](video-script.md) and upload it somewhere a reviewer can open without signing in, such as an unlisted YouTube link.
3. Build the ZIP: `npm run build:plugins`. It is written to `plugins/dist/tickerdb-chatgpt.zip`.
4. Upload the ZIP and follow [chatgpt.md](chatgpt.md).
5. When it is approved, select **Publish**.

Neither company publishes a review time.

## Changing something later

Both plugins share the skills in `plugins/claude/skills`. After a change, raise `version` in both `plugin.json` files (a test checks that they match), merge, build the ZIP again and upload it to OpenAI. The Claude directory picks up new versions from GitHub.
