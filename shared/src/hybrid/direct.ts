// The one-tool-per-endpoint mode (ServerOptions.direct). OpenAI's plugin directory does not
// accept search_tools + call_tool (guideline 6.2: each operation is its own reviewed tool, no
// generic executor), and allows no upsell in a reply (5.1). So in this mode every long-tail
// endpoint is a tool, nothing is stored on the server, and plan limits are stated plainly.
import { z, type ZodRawShape, type ZodTypeAny } from "zod";
import type { Op, ParamSpec } from "./ops.js";

/** Endpoints the query tool already covers. */
const COVERED_BY_QUERY = new Set(["get_search", "get_universe"]);

export const isDirectTool = (op: Op) => Boolean(op.params) && !COVERED_BY_QUERY.has(op.name);

function schemaFor({ type }: ParamSpec): ZodTypeAny {
  if (type === "integer") return z.number().int();
  if (type === "boolean") return z.boolean();
  if (type === "string[]") return z.array(z.string());
  if (type === "json") return z.array(z.record(z.unknown()));
  if (type.includes("|")) return z.enum(type.split("|") as [string, ...string[]]);
  return z.string();
}

/** An op's params as a tool input schema. */
export function inputShape(op: Op): ZodRawShape {
  return Object.fromEntries(
    Object.entries(op.params ?? {}).map(([name, spec]) => {
      const described = [spec.type.startsWith("YYYY") ? spec.type : "", spec.desc ?? ""].filter(Boolean).join(": ");
      const schema = spec.required ? schemaFor(spec) : schemaFor(spec).optional();
      return [name, described ? schema.describe(described) : schema];
    }),
  );
}

export const PLANS_URL = "https://tickerdb.com/docs#plans";

const SELLS = /^upgrade\b|\bupgrade, or\b|\bbuy (?:more |extra )?credits\b|\badd credits\b|\/dashboard|\bx402\b|\bUSDC\b/i;

/** Text without the sentences that offer an upgrade or credits; the plain facts stay. */
export function withoutOffers(text: string): string {
  return text
    .replace(/Add credits at \S+ or wait/i, "Wait")
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !SELLS.test(sentence))
    .join(" ");
}

/** An API body for this mode: no purchase links, no upsell sentences, no email address. */
export function neutralBody(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(neutralBody);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === "upgrade_url" || key === "buy_credits_url") out.plans_url = PLANS_URL;
    else if (key === "email") continue;
    else if ((key === "message" || key === "note") && typeof v === "string") out[key] = withoutOffers(v);
    else out[key] = neutralBody(v);
  }
  return out;
}

/** Cut rows (in place) until the JSON fits, and say so. */
export function fitRows(data: any, rows: unknown[], maxChars: number): void {
  const total = rows.length;
  let size = JSON.stringify(data).length;
  while (size > maxChars && rows.length > 1) {
    rows.length = Math.max(1, Math.min(rows.length - 1, Math.floor((rows.length * maxChars * 0.95) / size)));
    const next = JSON.stringify(data).length;
    if (next === size) { // rows is a copy, not part of the response
      return;
    }
    size = next;
  }
  if (rows.length < total) {
    data.rows_cut = `Showing ${rows.length} of the ${total} rows in this response: it was too long. Repeat it with a smaller limit or fewer fields, tickers or dates; paging on from here skips the rows left out.`;
  }
}
