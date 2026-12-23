// Every API route as one operation: how to call it, where its rows are, how it pages.
// First-class tools and call_tool both run through these.

type Args = Record<string, unknown>;
type Query = Record<string, string | undefined>;
type Row = Record<string, unknown>;

export interface ParamSpec {
  type: string; // shown to the agent: string, integer, boolean, string[], or a|b|c
  required?: boolean;
  desc?: string;
}

export interface Op {
  name: string;
  /** The /v1 route this op calls, as the website names its file: /funds/holders, /summary/[ticker]. */
  apiRoute?: string;
  /** Long-tail ops only: one line for search_tools. */
  purpose?: string;
  /** Long-tail ops only: parameters for search_tools and call_tool validation. */
  params?: Record<string, ParamSpec>;
  request(args: Args): { path: string; query: Query; body?: Record<string, unknown> };
  /** POST with the parameters in the query string (watchlist add/remove). Default GET, or POST when request() gives a body. */
  method?: "POST";
  /** Routing ops (query): pick the concrete op and its args for this call. Throws on bad input. */
  resolve?(args: Args): { op: Op; args: Args };
  /** Filters the MCP server applies to each page's rows (the route cannot). */
  localFilter?(rows: unknown[]): unknown[];
  /** Which API route served the call, echoed in the result. */
  route?: string;
  /** Where the rows are in the response. */
  rows?: (data: any) => unknown[] | undefined;
  /** How fetch_all follows pages. */
  paging?: "offset" | "offset_full" | "cursor" | "date" | "tokens";
  /** Page size fetch_all asks for when the caller gave no limit (a function when it depends on the args). */
  maxLimit?: number | ((args: Args) => number);
  /** Response-level values copied onto each stored row (e.g. ohlcv bars carry no ticker). */
  hoist?(data: any, args: Args): Row;
}

/**
 * get_sector's largest page: 2000 rows, and at most 5000 roll-ups (rows x stock fields rolled up)
 * per response (the API answers a larger limit with a 400 naming max_limit). Stock fields are the
 * fields that are not sector_*.
 */
export function sectorPageLimit(args: Args): number {
  const fields = Array.isArray(args.fields) ? args.fields.map(String)
    : typeof args.fields === "string" ? args.fields.replace(/[[\]"\s]/g, "").split(",").filter(Boolean) : [];
  const rollups = fields.filter((f) => !f.startsWith("sector_")).length;
  return rollups > 0 ? Math.max(1, Math.min(2000, Math.floor(5000 / rollups))) : 2000;
}

const str = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : String(v));
const upper = (v: unknown) => str(v)?.trim().toUpperCase();
const lower = (v: unknown) => str(v)?.trim().toLowerCase();
const json = (v: unknown) => (v === undefined || v === null ? undefined : typeof v === "string" ? v : JSON.stringify(v));

/** ["nvda", "AMD"] or "nvda,AMD" -> "NVDA,AMD". */
const tickerList = (v: unknown) =>
  Array.isArray(v) ? v.map((t) => String(t).trim().toUpperCase()).filter(Boolean).join(",") || undefined : upper(v);

const ROW_KEYS = ["rows", "results", "bars", "trades", "insiders", "funds", "holdings", "members", "indexes", "models", "events", "fields"];

/** Default row finder: a known array key, else the first array of objects. */
export function findRows(data: any): unknown[] | undefined {
  if (!data || typeof data !== "object") return undefined;
  for (const k of ROW_KEYS) if (Array.isArray(data[k])) return data[k];
  for (const v of Object.values(data)) {
    if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object") return v;
  }
  return undefined;
}

export const OPS: Record<string, Op> = {
  get_schema: {
    name: "get_schema",
    apiRoute: "/schema/fields",
    request: (a) => ({
      path: "/schema/fields",
      query: { search: str(a.search), category: str(a.category), level: str(a.level), compact: str(a.compact), markers: str(a.markers) },
    }),
  },
  get_search: {
    name: "get_search",
    apiRoute: "/search",
    purpose: "Raw /v1/search: filter and rank assets on one date (or a date range with a market_/macro_ filter), up to 30 fields and 10 filters. The query tool routes here for you.",
    params: {
      filters: { type: "string", required: true, desc: "JSON array of {field, op, value}" },
      fields: { type: "string", desc: "JSON array" },
      sort_by: { type: "string" },
      sort_direction: { type: "asc|desc" },
      timeframe: { type: "daily|weekly" },
      date: { type: "YYYY-MM-DD" },
      start: { type: "YYYY-MM-DD" },
      end: { type: "YYYY-MM-DD" },
      limit: { type: "integer", desc: "default 20, max 250" },
      offset: { type: "integer" },
      member_of: { type: "string" },
      held_by: { type: "string" },
      adjustment: { type: "split|raw", desc: "split (default): price fields (trend_ma*_price, support/resistance_level_price) split-adjusted to today, as get_summary; raw: as quoted on each row date. Filters and sorts compare on the same basis" },
    },
    request: (a) => ({
      path: "/search",
      query: {
        filters: json(a.filters),
        fields: json(a.fields),
        sort_by: str(a.sort_by),
        sort_direction: str(a.sort_direction),
        timeframe: str(a.timeframe),
        date: str(a.date),
        start: str(a.start),
        end: str(a.end),
        limit: str(a.limit),
        offset: str(a.offset),
        member_of: str(a.member_of),
        held_by: str(a.held_by),
        adjustment: str(a.adjustment),
      },
    }),
  },
  get_summary: {
    name: "get_summary",
    apiRoute: "/summary/[ticker]",
    request: (a) => ({
      path: `/summary/${encodeURIComponent(upper(a.ticker) ?? "")}`,
      query: {
        timeframe: str(a.timeframe),
        date: str(a.date),
        start: str(a.start),
        end: str(a.end),
        fields: json(a.fields),
        meta: str(a.meta),
        sample: str(a.sample),
        field: str(a.field),
        band: str(a.band),
        limit: str(a.limit),
        before: str(a.before),
        after: str(a.after),
        stats: str(a.stats),
        context_ticker: upper(a.context_ticker),
        context_field: str(a.context_field),
        context_band: str(a.context_band),
        adjustment: str(a.adjustment),
      },
    }),
    rows: (d) => (Array.isArray(d?.rows) ? d.rows : Array.isArray(d?.events) ? d.events : undefined),
    hoist: (d) => ({ ticker: d?.ticker }),
  },
  get_universe: {
    name: "get_universe",
    apiRoute: "/universe",
    purpose: "Raw /v1/universe: selected fields (max 30) for every asset on one date. The query tool routes here for you.",
    params: {
      fields: { type: "string[]", required: true },
      date: { type: "YYYY-MM-DD" },
      timeframe: { type: "daily|weekly" },
      asset_class: { type: "stock|etf|crypto" },
      member_of: { type: "string" },
      held_by: { type: "string" },
      adjustment: { type: "split|raw", desc: "split (default): price fields split-adjusted to today, as get_summary; raw: as quoted on the date" },
    },
    request: (a) => ({
      path: "/universe",
      query: {
        fields: json(a.fields),
        date: str(a.date),
        timeframe: str(a.timeframe),
        asset_class: str(a.asset_class),
        member_of: str(a.member_of),
        held_by: str(a.held_by),
        adjustment: str(a.adjustment),
      },
    }),
  },
  get_market: {
    name: "get_market",
    apiRoute: "/market",
    request: (a) => ({
      path: "/market",
      query: {
        fields: json(a.fields),
        filters: json(a.filters),
        changes: json(a.changes),
        timeframe: str(a.timeframe),
        date: str(a.date),
        start: str(a.start),
        end: str(a.end),
        order: str(a.order),
        limit: str(a.limit),
      },
    }),
    paging: "date",
    maxLimit: 2000,
  },
  get_ohlcv: {
    name: "get_ohlcv",
    apiRoute: "/ohlcv/[ticker]",
    request: (a) => ({
      path: `/ohlcv/${encodeURIComponent(upper(a.ticker) ?? "")}`,
      query: {
        timeframe: str(a.timeframe),
        start: str(a.start),
        end: str(a.end),
        limit: str(a.limit),
        order: str(a.order),
        cursor: str(a.cursor),
        adjustment: str(a.adjustment),
      },
    }),
    paging: "cursor",
    maxLimit: 1000,
    hoist: (d) => ({ ticker: d?.ticker }),
  },

  // ---- Long tail: reached through search_tools / call_tool ----
  get_diff: {
    name: "get_diff",
    apiRoute: "/diff",
    purpose: "What changed (band changes) for up to 50 tickers: the newest date (day-over-day or week-over-week), or between two dates with start/end (each ticker's last row on or before each date, with transitions in between out of ticker_context.periods_between rows, the split-adjusted close on both dates, and a breakout's level_price); one row per ticker and changed field. Fields that only started or stopped having a value are in coverage_changes, not rows.",
    params: {
      tickers: { type: "string[]", required: true, desc: "up to 50" },
      timeframe: { type: "daily|weekly" },
      start: { type: "string", desc: "YYYY-MM-DD: compare this date with end instead of the newest run (plan history applies; 1 credit per ticker)" },
      end: { type: "string", desc: "YYYY-MM-DD, with start; default today" },
    },
    request: (a) => ({
      path: "/diff",
      query: {
        tickers: Array.isArray(a.tickers) ? a.tickers.map((t) => String(t).trim().toUpperCase()).join(",") : upper(a.tickers),
        timeframe: str(a.timeframe),
        start: str(a.start),
        end: str(a.end),
      },
    }),
    rows: (d) => {
      if (!d?.changes || typeof d.changes !== "object") return undefined;
      return Object.entries(d.changes as Record<string, unknown[]>).flatMap(([ticker, list]) =>
        (Array.isArray(list) ? list : []).map((c) => ({ ticker, ...(c as Row) })),
      );
    },
  },
  // ---- The account's watchlist (website routes /v1/watchlist*) ----
  // add/remove are first-class tools (they change the account, so they are not read-only);
  // the list and the digest are long-tail reads through call_tool.
  add_watchlist_tickers: {
    name: "add_watchlist_tickers",
    apiRoute: "/watchlist/add",
    method: "POST",
    request: (a) => ({ path: "/watchlist/add", query: { tickers: tickerList(a.tickers) } }),
    rows: (d) => (Array.isArray(d?.tickers) ? d.tickers : undefined),
  },
  remove_watchlist_tickers: {
    name: "remove_watchlist_tickers",
    apiRoute: "/watchlist/remove",
    method: "POST",
    request: (a) => ({ path: "/watchlist/remove", query: { tickers: tickerList(a.tickers) } }),
    rows: (d) => (Array.isArray(d?.tickers) ? d.tickers : undefined),
  },
  get_watchlist: {
    name: "get_watchlist",
    apiRoute: "/watchlist",
    purpose: "The account's watchlist: the tickers it tracks, shared with the website's Track buttons and Claude/ChatGPT watchlist links. Costs no credits. Change it with add_watchlist_tickers / remove_watchlist_tickers.",
    params: {},
    request: () => ({ path: "/watchlist", query: {} }),
    rows: (d) => (Array.isArray(d?.tickers) ? d.tickers : undefined),
  },
  get_watchlist_diff: {
    name: "get_watchlist_diff",
    apiRoute: "/watchlist/diff",
    purpose: "What changed that matters for each watchlist ticker since the last check: score, upside and downside potential, earnings (next date, a reported quarter), big price moves, trend changes, RSI first oversold (daily/weekly), extreme volume, insider trades, analyst consensus changes, serious 8-K filings, dividend cuts or suspensions. earnings.offer_alert: offer the user an update on that report. A full check remembers what it reported. 1 credit plus 1 per 10 tickers.",
    params: {
      since: { type: "YYYY-MM-DD", desc: "report what happened after this date (max 31 days back); default the last check" },
      tickers: { type: "string[]", desc: "only these watchlist tickers; does not move the last-check state" },
    },
    request: (a) => ({ path: "/watchlist/diff", query: { since: str(a.since), tickers: tickerList(a.tickers) } }),
    rows: (d) => (Array.isArray(d?.tickers) ? d.tickers : undefined),
  },
  get_insiders: {
    name: "get_insiders",
    apiRoute: "/insiders",
    purpose: "Find insiders (Form 4 officers, directors and 10% owners, 13F managers, Members of the House and Senate) by loose name search, ticker, type, role or source; gives the slug for get_insider_trades and get_insider_holdings.",
    params: {
      q: { type: "string", desc: "name, e.g. jeff bezos" },
      ticker: { type: "string" },
      type: { type: "person|organization" },
      role: {
        type: "ceo|cfo|coo|president|chair|officer|director|ten_percent_owner|politician|member_house|member_senate|congress_filer|thirteen_f_manager|hedge_fund|private_equity|venture_capital|real_estate_fund|liquidity_fund|securitized_asset_fund|other_private_fund",
      },
      source: { type: "form4|13f|congress" },
      active_since: { type: "YYYY-MM-DD" },
      limit: { type: "integer", desc: "max 100" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/insiders",
      query: { q: str(a.q), ticker: upper(a.ticker), type: str(a.type), role: str(a.role), source: str(a.source), active_since: str(a.active_since), limit: str(a.limit), offset: str(a.offset) },
    }),
    paging: "offset",
    maxLimit: 100,
  },
  get_insider_trades: {
    name: "get_insider_trades",
    apiRoute: "/insiders/trades",
    purpose: "One insider's disclosed trades (Form 4; Congress: House and Senate) by disclosure time. Backtests act at disclosed_at, never trade_date; open_market_only drops grants/exercises/gifts and filings reviewed as no trade. Congress amounts are dollar ranges; parse_flags says how a line was read.",
    params: {
      insider: { type: "string", required: true, desc: "slug from get_insiders" },
      start: { type: "YYYY-MM-DD" },
      end: { type: "YYYY-MM-DD" },
      ticker: { type: "string" },
      open_market_only: { type: "boolean" },
      exclude_planned: { type: "boolean", desc: "drop Rule 10b5-1 trades" },
      owner: { type: "self|SP|JT|DC", desc: "Congress: self, spouse, joint, child" },
      exclude_options: { type: "boolean", desc: "Congress: drop option lines" },
      order: { type: "asc|desc" },
      limit: { type: "integer", desc: "max 500" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/insiders/trades",
      query: {
        insider: lower(a.insider),
        start: str(a.start),
        end: str(a.end),
        ticker: upper(a.ticker),
        open_market_only: str(a.open_market_only),
        exclude_planned: str(a.exclude_planned),
        owner: str(a.owner),
        exclude_options: str(a.exclude_options),
        order: str(a.order),
        limit: str(a.limit),
        offset: str(a.offset),
      },
    }),
    paging: "offset",
    maxLimit: 500,
    hoist: (d) => ({ insider: d?.insider?.slug }),
  },
  get_insider_holdings: {
    name: "get_insider_holdings",
    apiRoute: "/insiders/holdings",
    purpose: "What an insider's filings say they hold on a date, point in time by filing date. 13F: the positions filed, an amendment read per position; none once the manager stopped reporting (ended, last_period_of_report). Form 4: the shares last stated, after a trade or on a Form 3/4/5 holding row. Congress: a Member's last annual report's rows (House or Senate) beside what trades since then imply; stated_held is null when the report doesn't say (the Senate's \"None (or less than $1,001)\"); the ranges aren't netted, so bought minus sold isn't what's left. basis and reported_by_filer say which kind each row is.",
    params: {
      insider: { type: "string", required: true, desc: "slug from get_insiders" },
      date: { type: "YYYY-MM-DD" },
      source: { type: "13f|form4|congress" },
      ticker: { type: "string" },
      owner: { type: "self|SP|JT|DC", desc: "Congress" },
      include_closed: { type: "boolean" },
      limit: { type: "integer", desc: "max 1000" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/insiders/holdings",
      query: {
        insider: lower(a.insider),
        date: str(a.date),
        source: str(a.source),
        ticker: upper(a.ticker),
        owner: str(a.owner),
        include_closed: str(a.include_closed),
        limit: str(a.limit),
        offset: str(a.offset),
      },
    }),
    paging: "offset",
    maxLimit: 1000,
    hoist: (d, a) => ({ insider: d?.insider?.slug ?? lower(a.insider) }),
  },
  get_funds: {
    name: "get_funds",
    apiRoute: "/funds",
    purpose: "Find ETFs and mutual funds that file SEC N-PORT holdings, by name words or ticker; largest first.",
    params: {
      q: { type: "string" },
      ticker: { type: "string", desc: "fund ticker or SEC series id" },
      etf_only: { type: "boolean", desc: "true: only ETFs" },
      limit: { type: "integer", desc: "max 100" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/funds",
      query: { q: str(a.q), ticker: upper(a.ticker), etf_only: str(a.etf_only), limit: str(a.limit), offset: str(a.offset) },
    }),
    paging: "offset",
    maxLimit: 100,
  },
  get_fund_holdings: {
    name: "get_fund_holdings",
    apiRoute: "/funds/holdings",
    purpose: "A fund's full N-PORT portfolio as public on a date (point in time by filing date), largest first.",
    params: {
      fund: { type: "string", required: true, desc: "fund ticker or SEC series id" },
      date: { type: "YYYY-MM-DD" },
      limit: { type: "integer", desc: "max 5000" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/funds/holdings",
      query: { fund: upper(a.fund), date: str(a.date), limit: str(a.limit), offset: str(a.offset) },
    }),
    paging: "offset",
    maxLimit: 5000,
    hoist: (_d, a) => ({ fund: upper(a.fund) }),
  },
  get_fund_holders: {
    name: "get_fund_holders",
    apiRoute: "/funds/holders",
    purpose: "Which funds held a stock on a date (N-PORT, point in time), largest first, plus its tracked index memberships.",
    params: {
      ticker: { type: "string", required: true },
      date: { type: "YYYY-MM-DD" },
      etf_only: { type: "boolean", desc: "true: only ETFs" },
      limit: { type: "integer", desc: "max 1000" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/funds/holders",
      query: { ticker: upper(a.ticker), date: str(a.date), etf_only: str(a.etf_only), limit: str(a.limit), offset: str(a.offset) },
    }),
    paging: "offset",
    maxLimit: 1000,
  },
  get_statements: {
    name: "get_statements",
    apiRoute: "/statements/[ticker]",
    purpose: "One company's income statement, balance sheet and cash flow from its own SEC filings (10-Q, 10-K, 20-F), quarterly, annual or TTM, as known on any date (as_of): latest or first_reported version, every version with revisions=true. Each period has its filing, acceptance second and notes. Pro and Commercial plans (Free and Plus: 403 tier_restricted). Line names: get_schema level=statement. Signs: payments and charges are positive (capital_expenditure, share_repurchases, dividends_paid, interest_expense, ...); deferred_income_taxes, other_nonoperating_income, fx_effect_on_cash, discontinued_operations_income and income_tax_expense keep the filer's sign; change_in_receivables/_inventory/_payables keep the XBRL tag's sign (a rise is positive).",
    params: {
      ticker: { type: "string", required: true },
      statement: { type: "string", desc: "income, balance_sheet, cash_flow (comma list); default all" },
      period: { type: "quarterly|annual|ttm", desc: "default quarterly" },
      limit: { type: "integer", desc: "periods, newest first; default 8, max 40" },
      as_of: { type: "string", desc: "YYYY-MM-DD or a timestamp with a zone; only filings public by then count (from 2019-01-01)" },
      version: { type: "latest|first_reported", desc: "default latest" },
      revisions: { type: "boolean", desc: "every version of each period" },
      lines: { type: "string", desc: "comma list of line names, e.g. revenue,net_income,free_cash_flow" },
      provenance: { type: "boolean", desc: "XBRL tag and flags behind each value" },
      share_basis: { type: "as_filed|as_of", desc: "as_of: per-share values and share counts restated for splits up to as_of" },
      bands: { type: "boolean", desc: "attach the snapshot's fundamentals bands as of each filing date" },
    },
    request: (a) => ({
      path: `/statements/${encodeURIComponent(upper(a.ticker) ?? "")}`,
      query: {
        statement: str(a.statement), period: str(a.period), limit: str(a.limit), as_of: str(a.as_of), version: str(a.version),
        revisions: str(a.revisions), lines: Array.isArray(a.lines) ? a.lines.join(",") : str(a.lines), provenance: str(a.provenance),
        share_basis: str(a.share_basis), bands: str(a.bands),
      },
    }),
    rows: (d) => d?.statements,
    hoist: (_d, a) => ({ ticker: upper(a.ticker) }),
  },
  get_statement_lines: {
    name: "get_statement_lines",
    apiRoute: "/statements",
    purpose: "Chosen financial-statement lines (e.g. revenue, net_income) for up to 50 companies, one row per company and period, from their SEC filings, as known on any date (as_of). With since: what reported since a time (new filings, amendments, restatements), oldest first, paged with next_since. Pro and Commercial plans (Free and Plus: 403 tier_restricted).",
    params: {
      tickers: { type: "string[]", desc: "up to 50; required unless since" },
      lines: { type: "string[]", desc: "up to 30 line names (get_schema level=statement); required unless since" },
      period: { type: "quarterly|annual|ttm", desc: "default quarterly" },
      limit: { type: "integer", desc: "periods per company (default 8, max 40); with since: rows (default 100; max 1000 with lines, max 250 without lines, which returns every line)" },
      as_of: { type: "string", desc: "YYYY-MM-DD or a timestamp with a zone (from 2019-01-01)" },
      version: { type: "latest|first_reported", desc: "default latest" },
      since: { type: "string", desc: "timestamp (exclusive): every version public after it, oldest first, with public_at and available_at; pass next_since back to page or poll" },
      share_basis: { type: "as_filed|as_of", desc: "as_of: per-share values and share counts restated for splits up to as_of" },
    },
    request: (a) => ({
      path: "/statements",
      query: {
        tickers: tickerList(a.tickers), lines: Array.isArray(a.lines) ? a.lines.join(",") : str(a.lines),
        period: str(a.period), limit: str(a.limit), as_of: str(a.as_of), version: str(a.version), since: str(a.since), share_basis: str(a.share_basis),
      },
    }),
    rows: (d) => d?.rows,
  },
  // ---- The sector level: one row per sector and date (/v1/sectors). ----
  get_sectors: {
    name: "get_sectors",
    apiRoute: "/sectors",
    purpose: "Every US stock sector on one date, point in time: its trend, breadth (the percent of its stocks above their 8, 20, 50, 100 and 200-period averages, e.g. sector_stocks_above_ma50_pct, with a band and a percentile against its own last three years), valuation against its own history and against the market, growth, margins, price returns and relative strength against all stocks, rotation state, stocks near 52-week highs and lows, and ranks (sector_* fields), and for any stock field you name how the sector's stocks spread across it (a band: stocks per value with share, entered and left; a number: median, p25, p75). Use it to find which sectors are cheap, stretched, leading or weakening without reading every stock. changes=true returns only sectors where a sector band changed.",
    params: {
      fields: { type: "string[]", desc: "sector fields (get_schema level=sector), or up to 25 stock fields to roll up, e.g. momentum_rsi_zone; default every sector field" },
      filters: { type: "json", desc: "array of {field, op, value} on sector fields, up to 10" },
      changes: { type: "string", desc: "true, or a list of sector bands: only sectors where one changed on the date" },
      timeframe: { type: "daily|weekly", desc: "default daily" },
      date: { type: "YYYY-MM-DD", desc: "the newest rows on or before it; default the latest" },
    },
    request: (a) => ({
      path: "/sectors",
      query: { fields: json(a.fields), filters: json(a.filters), changes: json(a.changes), timeframe: str(a.timeframe), date: str(a.date) },
    }),
    rows: (d) => d?.rows,
  },
  get_sector: {
    name: "get_sector",
    apiRoute: "/sectors/[sector]",
    purpose: "One sector on one date or over a date range (start, end): the same fields as get_sectors, so you can follow a sector's trend, valuation or the share of its stocks that are oversold through time. sector is a slug such as technology or financial-services; all is every stock together (stock fields only).",
    params: {
      sector: { type: "string", required: true, desc: "slug, e.g. technology, energy, financial-services; all for every stock" },
      fields: { type: "string[]", desc: "sector fields, or up to 25 stock fields to roll up; required for sector=all" },
      filters: { type: "json", desc: "array of {field, op, value} on sector fields, up to 10" },
      changes: { type: "string", desc: "true, or a list of sector bands: only dates on which one changed" },
      timeframe: { type: "daily|weekly", desc: "default daily" },
      date: { type: "YYYY-MM-DD" },
      start: { type: "YYYY-MM-DD", desc: "range start, with end" },
      end: { type: "YYYY-MM-DD" },
      order: { type: "asc|desc", desc: "ranges; default desc" },
      limit: { type: "integer", desc: "ranges: rows, default 100, max 2000, and at most 5000 divided by the number of stock fields rolled up (25 fields: 200)" },
    },
    request: (a) => ({
      path: `/sectors/${encodeURIComponent(lower(a.sector) ?? "")}`,
      query: {
        fields: json(a.fields), filters: json(a.filters), changes: json(a.changes), timeframe: str(a.timeframe),
        date: str(a.date), start: str(a.start), end: str(a.end), order: str(a.order), limit: str(a.limit),
      },
    }),
    rows: (d) => d?.rows,
    paging: "date",
    maxLimit: sectorPageLimit,
  },
  get_earnings: {
    name: "get_earnings",
    apiRoute: "/earnings",
    purpose: "What each company's earnings press release (8-K) said, per fiscal quarter: GAAP and the company's adjusted (non-GAAP) revenue, diluted EPS, net income, operating income and margin, EBITDA and free cash flow side by side, public from the second the SEC accepted the release (weeks before the 10-Q), as known on any date (as_of). Adjusted figures are the company's own measures. A metric key that is absent = not printed; null and listed in not_verified = printed but failed our checks. The filed statements are get_statements; the same figures as screenable fields are fundamentals_*_adjusted_* (query). Pro and Commercial plans (Free and Plus: 403 tier_restricted).",
    params: {
      tickers: { type: "string[]", required: true, desc: "up to 50" },
      limit: { type: "integer", desc: "quarters per company, newest first; default 8, max 40" },
      as_of: { type: "string", desc: "YYYY-MM-DD or a timestamp with a zone; only releases public by then count" },
      metrics: { type: "string[]", desc: "revenue, eps_diluted, net_income, operating_income, operating_margin, ebitda, free_cash_flow; default all" },
      reconciliation: { type: "boolean", desc: "the company's GAAP-to-adjusted lines of each adjusted figure, where held (kind: start, adjustment, divisor, result)" },
      share_basis: { type: "as_filed|as_of", desc: "default as_filed (as printed); as_of: per-share values restated for splits up to as_of" },
    },
    request: (a) => ({
      path: "/earnings",
      query: {
        tickers: tickerList(a.tickers), limit: str(a.limit), as_of: str(a.as_of),
        metrics: Array.isArray(a.metrics) ? a.metrics.join(",") : str(a.metrics),
        reconciliation: str(a.reconciliation), share_basis: str(a.share_basis),
      },
    }),
    rows: (d) => d?.data,
  },
  get_guidance: {
    name: "get_guidance",
    apiRoute: "/guidance",
    purpose: "Company guidance (the company's own forecast, from its earnings press releases; not analyst estimates): per guided fiscal year or quarter, every guide the company gave oldest first, each with its range, its revision against the previous guide (initiated, raised, maintained, lowered, withdrawn) and, once the result is out, whether the company delivered (beat, met, missed) against its last guide for the period before the result, as known on any date (as_of). Covers every guided metric. Period status: open, delivered, withdrawn, ended. To screen (who raised guidance this week): query with guidance_direction = raised and guidance_direction_periods <= 5; get_diff reports a raise on your own tickers (guidance_direction -> raised). Pro and Commercial plans (Free and Plus: 403 tier_restricted).",
    params: {
      tickers: { type: "string[]", required: true, desc: "up to 50" },
      limit: { type: "integer", desc: "guided periods per company, newest period first; default 4, max 20" },
      period: { type: "all|annual|quarter", desc: "default all" },
      metrics: { type: "string[]", desc: "revenue, eps_diluted, net_income, operating_income, operating_margin, gross_margin, ebitda, free_cash_flow, operating_expenses, capex, tax_rate; default all" },
      as_of: { type: "string", desc: "YYYY-MM-DD or a timestamp with a zone; a delivery shows only when the result was public by then" },
      share_basis: { type: "as_filed|as_of", desc: "default as_filed (as printed); as_of: per-share guides restated for splits up to as_of" },
    },
    request: (a) => ({
      path: "/guidance",
      query: {
        tickers: tickerList(a.tickers), limit: str(a.limit), period: str(a.period),
        metrics: Array.isArray(a.metrics) ? a.metrics.join(",") : str(a.metrics),
        as_of: str(a.as_of), share_basis: str(a.share_basis),
      },
    }),
    rows: (d) => d?.data,
  },
  get_kpis: {
    name: "get_kpis",
    apiRoute: "/kpis",
    purpose: "The operating KPIs each company states in its earnings press release (8-K), per fiscal quarter, as printed with the company's own label: subscribers, customers, ARR, net revenue retention, same-store sales, store count, deliveries, production, backlog, remaining performance obligations, bookings, book-to-bill, payment volume, ARPU, occupancy, assets under management, organic revenue growth and others, company-wide and per segment, public from the second the SEC accepted the release, as known on any date (as_of). Each KPI is the company's own measure: definitions differ by company and over time. To screen (who grew ARR fastest, whose same-store sales turned negative): query with the fundamentals_kpi_* fields. Pro and Commercial plans (Free and Plus: 403 tier_restricted).",
    params: {
      tickers: { type: "string[]", required: true, desc: "up to 50" },
      limit: { type: "integer", desc: "quarters per company, newest first; default 8, max 40" },
      as_of: { type: "string", desc: "YYYY-MM-DD or a timestamp with a zone; only releases public by then count" },
      kpis: { type: "string[]", desc: "only these kinds, e.g. arr, same_store_sales, backlog, subscribers; default all" },
      scope: { type: "all|company|segment", desc: "default all; company: company-wide figures only" },
    },
    request: (a) => ({
      path: "/kpis",
      query: {
        tickers: tickerList(a.tickers), limit: str(a.limit), as_of: str(a.as_of),
        kpis: Array.isArray(a.kpis) ? a.kpis.join(",") : str(a.kpis), scope: str(a.scope),
      },
    }),
    rows: (d) => d?.data,
  },
  get_indexes: {
    name: "get_indexes",
    apiRoute: "/indexes",
    purpose: "Tracked indexes (sp500, sp400, sp600, sp100, nasdaq100, russell1000, russell2000), their source funds and member counts.",
    params: {},
    request: () => ({ path: "/indexes", query: {} }),
  },
  get_index_members: {
    name: "get_index_members",
    apiRoute: "/indexes/members",
    purpose: "An index's members on a date, point in time (tracking fund's newest N-PORT filed by then). To screen members use member_of on query.",
    params: {
      index: { type: "string", required: true, desc: "e.g. sp500" },
      date: { type: "YYYY-MM-DD" },
    },
    request: (a) => ({ path: "/indexes/members", query: { index: lower(a.index), date: str(a.date) } }),
    hoist: (d) => ({ index: d?.index, date: d?.date }),
  },
  // ---- The model level: TickerDB's own trading models (/v1/models). All six are on every plan, and every
  // plan reads a model's whole record (2026-12-07; until then Pro and Commercial). ----
  get_models: {
    name: "get_models",
    apiRoute: "/models",
    purpose: "TickerDB's own trading models (model level, model_* fields): each model's description, status (backtest or live), newest row and stats per segment. Backtest rows are replays; live rows were decided on the day. Not investment advice.",
    params: {
      asset_class: { type: "stock|crypto" },
      filters: { type: "string", desc: "JSON array of {field, op, value} on model fields, applied to each model's newest row" },
      sort_by: { type: "string", desc: "a numeric model field, e.g. model_return_1y_pct; default slug" },
      order: { type: "asc|desc", desc: "with sort_by; default desc" },
    },
    request: (a) => ({
      path: "/models",
      query: { asset_class: str(a.asset_class), filters: json(a.filters), sort_by: str(a.sort_by), order: str(a.order) },
    }),
  },
  get_model: {
    name: "get_model",
    apiRoute: "/models/[slug]",
    purpose: "One trading model: its rules, params and the fields it reads, the newest row with every band's change markers, and stats (backtest, live, all) with yearly returns.",
    params: {
      slug: { type: "string", required: true, desc: "model id from get_models, e.g. garp-core-10" },
    },
    request: (a) => ({ path: `/models/${encodeURIComponent(lower(a.slug) ?? "")}`, query: {} }),
    // One row: the model's newest values (the response's `fields` is a list of names, not rows).
    rows: (d) => (d?.model ? [{ model: d.model, status: d.status, as_of: d.as_of, ...(d.latest ?? {}) }] : undefined),
  },
  get_model_history: {
    name: "get_model_history",
    apiRoute: "/models/[slug]/history",
    purpose: "A trading model's rows over time, one per date: equity, returns, drawdown, exposure, bands and change markers. model_segment says backtest (a replay) or live (decided on the day). Every plan reads the whole record.",
    params: {
      slug: { type: "string", required: true, desc: "model id from get_models" },
      start: { type: "YYYY-MM-DD" },
      end: { type: "YYYY-MM-DD" },
      fields: { type: "string", desc: 'JSON array of model fields; default every value; ["*"] adds change markers' },
      order: { type: "asc|desc", desc: "default desc" },
      limit: { type: "integer", desc: "default 100, max 2000" },
    },
    request: (a) => ({
      path: `/models/${encodeURIComponent(lower(a.slug) ?? "")}/history`,
      query: { start: str(a.start), end: str(a.end), fields: json(a.fields), order: str(a.order), limit: str(a.limit) },
    }),
    paging: "date",
    maxLimit: 2000,
    hoist: (d, a) => ({ model: d?.model ?? lower(a.slug) }),
  },
  get_model_holdings: {
    name: "get_model_holdings",
    apiRoute: "/models/[slug]/holdings",
    purpose: "A trading model's book on a date (default newest): held positions plus what the decision at that close will buy (entering) or sell (exiting) at the next open, each held row with return_zone, age_zone, weight_zone and its best and worst return so far.",
    params: {
      slug: { type: "string", required: true, desc: "model id from get_models" },
      date: { type: "YYYY-MM-DD" },
      state: { type: "held|entering|exiting" },
    },
    request: (a) => ({
      path: `/models/${encodeURIComponent(lower(a.slug) ?? "")}/holdings`,
      query: { date: str(a.date), state: str(a.state) },
    }),
    hoist: (d, a) => ({ model: d?.model ?? lower(a.slug), date: d?.date }),
  },
  get_model_trades: {
    name: "get_model_trades",
    apiRoute: "/models/[slug]/trades",
    purpose: "A trading model's trades, open and closed: entry and exit dates, prices and reasons, return after costs, plus bands per trade (exit_type, outcome_zone, path_zone, relative_zone vs the benchmark, duration_zone, entry market regime) that also work as filters. model_segment is the entry's segment (backtest or live). Every plan reads every trade.",
    params: {
      slug: { type: "string", required: true, desc: "model id from get_models" },
      status: { type: "open|closed|all" },
      segment: { type: "backtest|live|all" },
      ticker: { type: "string" },
      exit_type: { type: "string", desc: "signal, pushed_out, thesis_broken, risk_off, take_profit, stopped_trading; one or a comma list" },
      outcome_zone: { type: "string", desc: "big_loss, loss, scratch, win, big_win; one or a comma list" },
      path_zone: { type: "string", desc: "never_underwater, recovered, gave_back, never_ahead; one or a comma list" },
      relative_zone: { type: "string", desc: "lagged, in_line, beat vs the benchmark; one or a comma list" },
      duration_zone: { type: "string", desc: "short, typical, long vs the model's earlier trades; one or a comma list" },
      entry_market_regime_zone: { type: "string", desc: "market_regime_zone on the entry's decision day, e.g. bear,correction" },
      start: { type: "YYYY-MM-DD", desc: "entry date on or after" },
      end: { type: "YYYY-MM-DD", desc: "entry date on or before" },
      order: { type: "asc|desc", desc: "by entry date; default desc" },
      limit: { type: "integer", desc: "max 1000" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: `/models/${encodeURIComponent(lower(a.slug) ?? "")}/trades`,
      query: {
        status: str(a.status),
        segment: str(a.segment),
        ticker: upper(a.ticker),
        exit_type: lower(a.exit_type),
        outcome_zone: lower(a.outcome_zone),
        path_zone: lower(a.path_zone),
        relative_zone: lower(a.relative_zone),
        duration_zone: lower(a.duration_zone),
        entry_market_regime_zone: lower(a.entry_market_regime_zone),
        start: str(a.start),
        end: str(a.end),
        order: str(a.order),
        limit: str(a.limit),
        offset: str(a.offset),
      },
    }),
    paging: "offset",
    maxLimit: 1000,
    hoist: (d, a) => ({ model: d?.model ?? lower(a.slug) }),
  },
  get_models_holdings: {
    name: "get_models_holdings",
    apiRoute: "/models/holdings",
    purpose: "Holdings across every trading model, each at its own newest date: which models hold a ticker, or all current holdings, filterable by position band (return_zone, weight_zone).",
    params: {
      ticker: { type: "string", desc: "only models holding it" },
      asset_class: { type: "stock|crypto" },
      state: { type: "held|entering|exiting" },
      return_zone: { type: "string", desc: "big_loss, loss, scratch, win, big_win (unrealised return); one or a comma list" },
      weight_zone: { type: "string", desc: "underweight, on_target, overweight vs an equal share; one or a comma list" },
      limit: { type: "integer", desc: "max 2000" },
      offset: { type: "integer" },
    },
    request: (a) => ({
      path: "/models/holdings",
      query: {
        ticker: upper(a.ticker),
        asset_class: str(a.asset_class),
        state: str(a.state),
        return_zone: lower(a.return_zone),
        weight_zone: lower(a.weight_zone),
        limit: str(a.limit),
        offset: str(a.offset),
      },
    }),
    paging: "offset",
    maxLimit: 2000,
  },
  get_status: {
    name: "get_status",
    apiRoute: "/status",
    purpose: "Newest published daily and weekly dates per asset class, preliminary or final, and the release schedule. Costs no credits.",
    params: {},
    request: () => ({ path: "/status", query: {} }),
  },
  get_account: {
    name: "get_account",
    apiRoute: "/account",
    purpose: "Your plan, credits used and left, and when they renew. Costs no credits. Out of credits or no account: the REST API also sells each request for USDC over x402 (tickerdb.com/docs/x402).",
    params: {},
    request: () => ({ path: "/account", query: {} }),
  },
};

export const LONG_TAIL = Object.values(OPS).filter((op) => op.params);

/** Validate and coerce call_tool params against an op's spec. */
export function checkParams(op: Op, params: Args): Args {
  const spec = op.params ?? {};
  const unknown = Object.keys(params).filter((k) => !(k in spec));
  if (unknown.length) {
    throw new Error(`${op.name}: unknown param(s) ${unknown.join(", ")}. Valid: ${Object.keys(spec).join(", ") || "none"}.`);
  }
  const out: Args = {};
  for (const [k, s] of Object.entries(spec)) {
    let v = params[k];
    if (v === undefined || v === null || v === "") {
      if (s.required) throw new Error(`${op.name}: ${k} is required.`);
      continue;
    }
    if (s.type === "integer") {
      const n = Number(v);
      if (!Number.isInteger(n)) throw new Error(`${op.name}: ${k} must be an integer.`);
      v = n;
    } else if (s.type === "boolean") {
      if (typeof v === "string") v = v === "true";
      v = Boolean(v);
    } else if (s.type === "string[]") {
      if (typeof v === "string") v = v.split(",").map((x) => x.trim()).filter(Boolean);
      if (!Array.isArray(v)) throw new Error(`${op.name}: ${k} must be an array of strings.`);
    } else if (s.type.includes("|") && !s.type.startsWith("YYYY")) {
      const allowed = s.type.split("|");
      if (!allowed.includes(String(v))) throw new Error(`${op.name}: ${k} must be one of ${allowed.join(", ")}.`);
    }
    out[k] = v;
  }
  return out;
}

export function describeOp(op: Op): string {
  const params = Object.entries(op.params ?? {})
    .map(([k, s]) => `${k}${s.required ? "*" : ""}: ${s.type}${s.desc ? ` (${s.desc})` : ""}`)
    .join("; ");
  const paging = op.paging ? " Paged: fetch_all=true stores every page." : "";
  return `${op.name}: ${op.purpose}${paging}\n  params: ${params || "none"}`;
}

export function searchOps(query: string): Op[] {
  const words = query.toLowerCase().split(/[\s_,/]+/).filter(Boolean);
  if (words.length === 0) return LONG_TAIL;
  const scored = LONG_TAIL.map((op) => {
    const hay = `${op.name} ${op.purpose} ${Object.keys(op.params ?? {}).join(" ")}`.toLowerCase().replace(/_/g, " ");
    const name = op.name.replace(/_/g, " ");
    const has = (s: string, w: string) => s.includes(w) || s.includes(w.replace(/s$/, ""));
    const hits = words.filter((w) => has(hay, w)).length;
    if (hits === 0) return { op, hits };
    // Name matches rank first: "insider trades" -> get_insider_trades before get_insiders.
    return { op, hits: hits + 2 * words.filter((w) => has(name, w)).length };
  }).filter((x) => x.hits > 0);
  scored.sort((a, b) => b.hits - a.hits);
  return scored.map((x) => x.op);
}
