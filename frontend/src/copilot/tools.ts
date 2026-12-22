// Each of the Copilot's tools, by its name in shared/copilot-tools.json (Z6). A tool reaches only
// the route the file gives it, through lib/api.ts with the person's token, and only with the
// arguments the file lists: anything else the model sends is dropped, so edit_deal can't move a
// deal, and a placeholder takes only a whole number or one of its choices, so no address but the
// file's can be made.

import listed from "../../../shared/copilot-tools.json";
import { api } from "../lib/api";
import { todayIso } from "../lib/dates";
import { CARDS, Refusal, type Args, type Card } from "./cards";

type Schema = { type?: string; enum?: unknown[]; [key: string]: unknown };

export type ToolSpec = {
  name: string;
  label: string;
  kind: "read" | "change";
  method: "GET" | "POST" | "PATCH";
  path: string;
  /** The arguments a read sends as query parameters. Its others narrow its reply in the browser. */
  query?: string[];
  /** What a change always sends, such as archiving's active: false. */
  fixed?: Args;
  description: string;
  parameters: { type: "object"; properties: Record<string, Schema>; required?: string[] };
};

// JSON gives each tool only the arguments it has, so its own type has no place for the others.
export const TOOLS = listed.tools as unknown as ToolSpec[];

/** The most rows a read passes the model, with how many matched, so a long list never swamps it (Z7). */
export const MAX_ROWS = 50;

export type Request = { path: string; method: ToolSpec["method"]; body?: Args };

/** Only the arguments the tool lists. */
function declared(tool: ToolSpec, args: Args): Args {
  return Object.fromEntries(
    Object.entries(args).filter(([name, value]) => name in tool.parameters.properties && value !== undefined),
  );
}

/** A placeholder's value: one of its choices, or an id, a whole number above zero. */
function placeholderValue(tool: ToolSpec, name: string, value: unknown): string {
  const choices = tool.parameters.properties[name]?.enum;
  const fits = choices ? choices.includes(value) : Number.isInteger(value) && Number(value) > 0;
  if (!fits) throw new Refusal(`${tool.label} needs ${name.replaceAll("_", " ")}.`);
  return String(value);
}

function without(args: Args, names: string[]): Args {
  return Object.fromEntries(Object.entries(args).filter(([name]) => !names.includes(name)));
}

/** The route a tool reaches with these arguments, and for a read, the arguments that narrow its reply. */
export function requestFor(tool: ToolSpec, args: Args): { request: Request; filters: Args } {
  const chosen = declared(tool, args);
  const placeholders = [...tool.path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => name);
  const path = placeholders.reduce(
    (filled, name) => filled.replace(`{${name}}`, placeholderValue(tool, name, chosen[name])),
    tool.path,
  );
  const rest = without(chosen, placeholders);
  if (tool.kind === "change") {
    return { request: { path, method: tool.method, body: { ...rest, ...tool.fixed } }, filters: {} };
  }
  const queryNames = tool.query ?? [];
  const query = new URLSearchParams(
    Object.entries(rest)
      .filter(([name, value]) => queryNames.includes(name) && value !== null)
      .map(([name, value]) => [name, String(value)]),
  );
  const address = query.size > 0 ? `${path}?${query}` : path;
  return { request: { path: address, method: "GET" }, filters: without(rest, queryNames) };
}

// Narrowing what a read gives the model

type Row = Record<string, unknown>;
type RowTest = (row: Row) => boolean;

const contains =
  (field: string) =>
  (value: unknown): RowTest =>
  (row) =>
    String(row[field] ?? "")
      .toLowerCase()
      .includes(String(value).toLowerCase());

const equals =
  (field: string) =>
  (value: unknown): RowTest =>
  (row) =>
    row[field] === value;

const CLOSED_STAGES = new Set(["won", "lost"]);

function billIs(status: unknown): RowTest {
  const today = todayIso();
  return (row) => {
    const unpaid = row.paid_on === null;
    if (status === "paid") return !unpaid;
    if (status === "overdue") return unpaid && String(row.due_date) < today;
    return unpaid;
  };
}

/** How each list read's arguments narrow its rows, since the list routes give every row (Z7). */
const ROW_TESTS: Record<string, Record<string, (value: unknown) => RowTest>> = {
  find_organizations: { name: contains("name"), industry: contains("industry") },
  find_contacts: { name: contains("name"), organization_id: equals("organization_id"), status: equals("status") },
  find_deals: {
    name: contains("name"),
    stage: equals("stage"),
    open: (value) => (row) => !CLOSED_STAGES.has(String(row.stage)) === value,
    organization_id: equals("organization_id"),
    main_contact_id: equals("main_contact_id"),
    close_from: (value) => (row) => typeof row.close_date === "string" && row.close_date >= String(value),
    close_to: (value) => (row) => typeof row.close_date === "string" && row.close_date <= String(value),
  },
  find_products: {
    name: contains("name"),
    include_archived: (value) => (row) => value === true || row.active === true,
  },
  find_quotes: { status: equals("status"), number: contains("number") },
  find_invoices: { shows_as: equals("shows_as"), number: contains("number") },
  find_bills: { status: billIs, category: equals("category"), bill_number: contains("bill_number") },
};

/** Arguments that narrow a read even when the model leaves them out: archived products stay hidden, as in their table. */
const DEFAULT_FILTERS: Record<string, Args> = { find_products: { include_archived: false } };

/** What a read gives the model, and how many it found, for its line (Z7). */
export type ReadResult = { reply: unknown; found?: number };

function rowsOf(name: string, rows: Row[], filters: Args): ReadResult {
  const tests = Object.entries({ ...DEFAULT_FILTERS[name], ...filters }).flatMap(([argument, value]) => {
    const test = ROW_TESTS[name]?.[argument];
    return test ? [test(value)] : [];
  });
  const matched = rows.filter((row) => tests.every((test) => test(row)));
  return { reply: { found: matched.length, rows: matched.slice(0, MAX_ROWS) }, found: matched.length };
}

/** A reply with a long list inside it, such as a timeline's entries or a ledger's lines, cut to MAX_ROWS. */
function trimmedList(reply: Row): ReadResult | null {
  const field = ["entries", "lines"].find((name) => Array.isArray(reply[name]));
  if (!field) return null;
  const items = reply[field] as unknown[];
  const total = typeof reply.total === "number" ? reply.total : items.length;
  return { reply: { ...reply, [field]: items.slice(0, MAX_ROWS) }, found: total };
}

/** The search's groups, each with its count (K2). */
function searchFound(reply: Row): ReadResult {
  const found = Object.values(reply).reduce<number>(
    (sum, group) => sum + Number((group as { count?: number } | null)?.count ?? 0),
    0,
  );
  return { reply, found };
}

export function narrowed(name: string, reply: unknown, filters: Args): ReadResult {
  if (Array.isArray(reply)) return rowsOf(name, reply as Row[], filters);
  if (typeof reply !== "object" || reply === null) return { reply };
  if (name === "search") return searchFound(reply as Row);
  return trimmedList(reply as Row) ?? { reply };
}

// Running a tool

export type ReadTool = { kind: "read"; label: string; run(args: Args, signal?: AbortSignal): Promise<ReadResult> };
export type ChangeTool = {
  kind: "change";
  label: string;
  card(args: Args): Promise<Card>;
  apply(args: Args): Promise<unknown>;
};
export type Tool = ReadTool | ChangeTool;

function readTool(spec: ToolSpec): ReadTool {
  return {
    kind: "read",
    label: spec.label,
    async run(args, signal) {
      const { request, filters } = requestFor(spec, args);
      return narrowed(spec.name, await api<unknown>(request.path, { signal }), filters);
    },
  };
}

function changeTool(spec: ToolSpec): ChangeTool {
  const card = CARDS[spec.name];
  return {
    kind: "change",
    label: spec.label,
    async card(args) {
      requestFor(spec, args); // Refuses a placeholder the card would otherwise read with.
      return card(declared(spec, args));
    },
    async apply(args) {
      const { request } = requestFor(spec, args);
      return api<unknown>(request.path, { method: request.method, body: request.body });
    },
  };
}

const BY_NAME = new Map<string, Tool>(
  TOOLS.map((spec) => [spec.name, spec.kind === "read" ? readTool(spec) : changeTool(spec)]),
);

export function toolNamed(name: string): Tool | undefined {
  return BY_NAME.get(name);
}
