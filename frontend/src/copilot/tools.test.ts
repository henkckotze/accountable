import { afterEach, describe, expect, it, vi } from "vitest";

import { META, mockApi } from "../test-utils";
import { CANT_UNDO, CARDS, PAYMENT_STAYS, POSTS_TO_THE_BOOKS, Refusal, type Card } from "./cards";
import {
  MAX_ROWS,
  TOOLS,
  narrowed,
  requestFor,
  toolNamed,
  type ChangeTool,
  type ReadTool,
  type ToolSpec,
} from "./tools";

const DEAL = {
  id: 7,
  name: "Harbor & Pine renewal",
  stage: "proposal",
  value: 48000,
  probability: 40,
  close_date: "2026-11-20",
  organization_id: 3,
  organization_name: "Harbor & Pine",
  main_contact_id: 5,
  main_contact_name: "Sam Carter",
};
const CONTACT = {
  id: 5,
  name: "Sam Carter",
  status: "qualified",
  email: "sam@harbor.example",
  phone: null,
  job_title: null,
  organization_id: 3,
  organization_name: "Harbor & Pine",
};
const ORGANIZATION = { id: 3, name: "Harbor & Pine", website: null, industry: "Retail", notes: null };
const PRODUCT = { id: 2, name: "Pro license", description: "One named user", unit_price_cents: 4950, active: true };
const QUOTE = {
  id: 4,
  number: "QT-0004",
  status: "sent",
  deal: { id: 7, name: "Harbor & Pine renewal" },
  valid_until: "2026-11-30",
  subtotal_cents: 4800050,
  lines: [{ id: 11, product_id: 2, name: "Pro license", quantity: 2, unit_price_cents: 4950 }],
};
const INVOICE = {
  id: 42,
  number: "INV-0042",
  deal: { id: 7, name: "Harbor & Pine renewal" },
  bill_to: "Harbor & Pine",
  total_cents: 125000,
  subtotal_cents: 114810,
  lines: [],
};
const BILL = {
  id: 9,
  organization: { id: 8, name: "Northwind Software" },
  bill_number: "NW-118",
  bill_date: "2026-10-01",
  due_date: "2026-10-31",
  amount_cents: 124000,
  tax_cents: 0,
  category: "software",
  notes: null,
  paid_on: null,
};

/** The records the cards read, as the backend gives them. */
function backend(extra: Record<string, unknown> = {}) {
  return mockApi({
    "GET /meta": META,
    "GET /deals/7": DEAL,
    "GET /contacts/5": CONTACT,
    "GET /organizations/3": ORGANIZATION,
    "GET /organizations/8": { ...ORGANIZATION, id: 8, name: "Northwind Software" },
    "GET /products/2": PRODUCT,
    "GET /quotes/4": QUOTE,
    "GET /quotes?deal_id=7": [
      { id: 4, number: "QT-0004", status: "sent" },
      { id: 3, number: "QT-0003", status: "sent" },
      { id: 5, number: "QT-0005", status: "draft" },
    ],
    "GET /invoices/42": INVOICE,
    "GET /bills/9": BILL,
    ...extra,
  });
}

function spec(name: string): ToolSpec {
  return TOOLS.find((tool) => tool.name === name)!;
}

function change(name: string) {
  return toolNamed(name) as ChangeTool;
}

function read(name: string) {
  return toolNamed(name) as ReadTool;
}

async function cardFor(name: string, args: Record<string, unknown>): Promise<Card> {
  backend();
  return change(name).card(args);
}

afterEach(() => vi.useRealTimers());

describe("the tool list", () => {
  it("has a run for every read and a card for every change in shared/copilot-tools.json, and nothing else", () => {
    for (const tool of TOOLS) {
      const found = toolNamed(tool.name);
      expect(found?.kind, tool.name).toBe(tool.kind);
      expect(found?.label).toBe(tool.label);
    }
    const changes = TOOLS.filter((tool) => tool.kind === "change").map((tool) => tool.name);
    expect(Object.keys(CARDS).sort()).toEqual(changes.sort());
    expect(toolNamed("delete_deal")).toBeUndefined();
  });
});

describe("the routes the tools reach", () => {
  it("fills each placeholder from the arguments, and sends a read's query arguments as its query", () => {
    expect(requestFor(spec("read_deal"), { deal_id: 7 }).request.path).toBe("/deals/7");
    expect(requestFor(spec("read_timeline"), { record: "contacts", record_id: 5 }).request.path).toBe(
      "/contacts/5/timeline",
    );
    const { request, filters } = requestFor(spec("find_quotes"), { deal_id: 7, status: "sent" });
    expect(request).toEqual({ path: "/quotes?deal_id=7", method: "GET" });
    expect(filters).toEqual({ status: "sent" });
    expect(requestFor(spec("search"), { q: "harbor & pine" }).request.path).toBe("/search?q=harbor+%26+pine");
  });

  it("drops any argument the tool doesn't list, so edit_deal can't change a stage", () => {
    const { request } = requestFor(spec("edit_deal"), { deal_id: 7, name: "Renewal", stage: "lost", user_id: "x" });
    expect(request).toEqual({ path: "/deals/7", method: "PATCH", body: { name: "Renewal" } });
  });

  it("sends a change's fixed values, which the model can't change", () => {
    expect(requestFor(spec("archive_product"), { product_id: 2, active: true }).request.body).toEqual({
      active: false,
    });
    expect(requestFor(spec("mark_bill_unpaid"), { bill_id: 9 }).request.body).toEqual({ paid_on: null });
  });

  it.each([
    ["read_deal", { deal_id: "../settings" }],
    ["read_deal", { deal_id: 1.5 }],
    ["read_deal", { deal_id: 0 }],
    ["read_deal", {}],
    ["read_timeline", { record: "settings", record_id: 1 }],
    ["read_ledger", { account: "../../settings" }],
    ["move_deal", { deal_id: "7/../../settings", stage: "won" }],
  ])("refuses %s with %j, so no address but the file's can be made", (name, args) => {
    expect(() => requestFor(spec(name), args)).toThrow(Refusal);
  });

  it("reaches only the file's route for every tool, with its method", () => {
    for (const tool of TOOLS) {
      const args = Object.fromEntries(
        Object.entries(tool.parameters.properties).map(([name, schema]) => [name, schema.enum?.[0] ?? 7]),
      );
      const { request } = requestFor(tool, args);
      const pattern = new RegExp(`^${tool.path.replace(/\{[^}]+\}/g, "[a-z0-9_-]+")}(\\?.*)?$`);
      expect(request.path, tool.name).toMatch(pattern);
      expect(request.method).toBe(tool.method);
    }
  });
});

describe("what a read gives the model", () => {
  const deals = Array.from({ length: 60 }, (_, index) => ({
    id: index + 1,
    name: index === 0 ? "Harbor & Pine renewal" : `Deal ${index + 1}`,
    stage: index % 2 === 0 ? "proposal" : "won",
    organization_id: index < 3 ? 3 : 4,
    main_contact_id: 5,
    close_date: `2026-${index < 10 ? "10" : "11"}-${String((index % 28) + 1).padStart(2, "0")}`,
  }));

  it("keeps at most 50 rows, with how many matched", () => {
    const { reply, found } = narrowed("find_deals", deals, {});
    expect(found).toBe(60);
    expect((reply as { rows: unknown[]; found: number }).rows).toHaveLength(MAX_ROWS);
    expect((reply as { found: number }).found).toBe(60);
  });

  it("narrows deals by stage, open or closed, organization, name and close dates", () => {
    expect(narrowed("find_deals", deals, { stage: "won" }).found).toBe(30);
    expect(narrowed("find_deals", deals, { open: true }).found).toBe(30);
    expect(narrowed("find_deals", deals, { organization_id: 3 }).found).toBe(3);
    expect(narrowed("find_deals", deals, { name: "harbor" }).found).toBe(1);
    expect(narrowed("find_deals", deals, { close_from: "2026-10-01", close_to: "2026-10-31" }).found).toBe(10);
  });

  it("hides archived products unless asked for them", () => {
    const products = [PRODUCT, { ...PRODUCT, id: 3, name: "Old license", active: false }];
    expect(narrowed("find_products", products, {}).found).toBe(1);
    expect(narrowed("find_products", products, { include_archived: true }).found).toBe(2);
  });

  it("narrows bills to unpaid, overdue or paid by today", () => {
    vi.useFakeTimers({ now: new Date(2026, 9, 31, 12), toFake: ["Date"] });
    const bills = [BILL, { ...BILL, id: 10, due_date: "2026-10-30" }, { ...BILL, id: 11, paid_on: "2026-10-15" }];
    expect(narrowed("find_bills", bills, { status: "unpaid" }).found).toBe(2);
    expect(narrowed("find_bills", bills, { status: "overdue" }).found).toBe(1);
    expect(narrowed("find_bills", bills, { status: "paid" }).found).toBe(1);
  });

  it("cuts a timeline's entries to 50, keeping its total, and counts the search's results", () => {
    const timeline = { total: 80, entries: Array.from({ length: 80 }, (_, id) => ({ id })) };
    const { reply, found } = narrowed("read_timeline", timeline, {});
    expect(found).toBe(80);
    expect((reply as { entries: unknown[] }).entries).toHaveLength(MAX_ROWS);
    expect(
      narrowed("search", { deals: { count: 2, results: [] }, contacts: { count: 1, results: [] } }, {}).found,
    ).toBe(3);
    expect(narrowed("read_dashboard", { open_deals: 4 }, {})).toEqual({ reply: { open_deals: 4 } });
  });

  it("reads through the app's own route, narrowed by the arguments that aren't sent", async () => {
    const calls = mockApi({ "GET /deals": deals });
    const { found } = await read("find_deals").run({ stage: "won", organization_id: 4 });
    expect(found).toBe(29);
    expect(calls.map((made) => `${made.method} ${made.path}`)).toEqual(["GET /deals"]);
  });
});

describe("each change's card, in the app's words", () => {
  it("names the deal as the app reads it, whatever the model called it", async () => {
    const card = await cardFor("move_deal", { deal_id: 7, stage: "negotiation", name: "Acme Corp deal" });
    expect(card).toEqual({
      sentence: "Move Harbor & Pine renewal from Proposal to Negotiation?",
      details: [],
      notes: [],
      button: "Move deal",
    });
  });

  it("says what else a move to Won or Lost changes, and that it can't be undone (P8, P10)", async () => {
    const won = await cardFor("move_deal", { deal_id: 7, stage: "won" });
    expect(won.sentence).toBe(
      "Move Harbor & Pine renewal from Proposal to Won? Its close date will be set to today, and Sam Carter will become a customer.",
    );
    expect(won.notes).toEqual([CANT_UNDO]);
    const lost = await cardFor("move_deal", { deal_id: 7, stage: "lost" });
    expect(lost.sentence).toBe(
      "Move Harbor & Pine renewal from Proposal to Lost? Its close date will be set to today.",
    );
    expect(lost.notes).toEqual([CANT_UNDO]);
  });

  it("refuses to move a deal to the stage it's in", async () => {
    await expect(cardFor("move_deal", { deal_id: 7, stage: "proposal" })).rejects.toThrow(
      "Harbor & Pine renewal is already in Proposal.",
    );
  });

  it("refuses with the app's words when the record no longer exists", async () => {
    backend();
    await expect(change("move_deal").card({ deal_id: 99, stage: "won" })).rejects.toThrow("No route in the test");
  });

  it("shows a payment's figures from the arguments the route will get, with V17's words and the books' line", async () => {
    const card = await cardFor("record_payment", {
      invoice_id: 42,
      amount_cents: 50000,
      paid_on: "2026-10-31",
      method: "bank_transfer",
    });
    expect(card.sentence).toBe("Record a payment of $500.00 on INV-0042?");
    expect(card.details).toEqual([
      { label: "Amount", value: "$500.00", figure: true },
      { label: "Date", value: "Oct 31, 2026", figure: true },
      { label: "Method", value: "Bank transfer" },
    ]);
    expect(card.notes).toEqual([PAYMENT_STAYS, POSTS_TO_THE_BOOKS]);
    expect(card.button).toBe("Record payment");
  });

  it("issues and voids with V10's and V14's words, saying each posts to the books", async () => {
    const issue = await cardFor("issue_invoice", { invoice_id: 42 });
    expect(issue.sentence).toBe("Issue this invoice? Once it's issued, it can't be changed.");
    expect(issue.details).toContainEqual({ label: "Total", value: "$1,250.00", figure: true });
    expect(issue.notes).toEqual([POSTS_TO_THE_BOOKS]);
    const voided = await cardFor("void_invoice", { invoice_id: 42 });
    expect(voided.sentence).toBe("Void INV-0042? It keeps its number and is marked VOID.");
    expect(voided.notes).toEqual([CANT_UNDO, POSTS_TO_THE_BOOKS]);
    expect(voided.button).toBe("Void");
  });

  it("sends, accepts and declines quotes with Q20's, Q22's and Q24's words", async () => {
    expect((await cardFor("send_quote", { quote_id: 4 })).sentence).toBe(
      "Mark QT-0004 as sent? It can't be changed after this. To change it later, copy it to a new draft.",
    );
    const accept = await cardFor("accept_quote", { quote_id: 4 });
    expect(accept.sentence).toBe(
      "Accept QT-0004? Harbor & Pine renewal will move to Won with a value of $48,001, and QT-0003 will be marked declined.",
    );
    expect(accept.notes).toEqual([CANT_UNDO]);
    expect(accept.button).toBe("Accept");
    const decline = await cardFor("decline_quote", { quote_id: 4 });
    expect(decline).toMatchObject({ sentence: "Decline QT-0004?", notes: [CANT_UNDO], button: "Decline" });
  });

  it("lists a quote's lines with the subtotal before tax", async () => {
    const card = await cardFor("add_quote", {
      deal_id: 7,
      lines: [{ product_id: 2, quantity: 3, unit_price_cents: 4950 }],
    });
    expect(card.sentence).toBe("Add a draft quote on Harbor & Pine renewal?");
    expect(card.details).toEqual([
      { label: "Pro license", value: "3 × $49.50 = $148.50", figure: true },
      { label: "Subtotal before tax", value: "$148.50", figure: true },
    ]);
    expect(card.button).toBe("New quote");
  });

  it("shows each field of an edit from what it is to what it will be", async () => {
    const card = await cardFor("edit_deal", { deal_id: 7, value: 52000, close_date: "2026-12-15" });
    expect(card.sentence).toBe("Change Harbor & Pine renewal?");
    expect(card.details).toEqual([
      { label: "Value", value: "$48,000 → $52,000", figure: true },
      { label: "Close date", value: "Nov 20, 2026 → Dec 15, 2026", figure: true },
    ]);
    await expect(cardFor("edit_deal", { deal_id: 7, value: 48000 })).rejects.toThrow("There's nothing to change.");
  });

  it("says nothing more when archiving or restoring, since each undoes the other (G9)", async () => {
    expect(await cardFor("archive_product", { product_id: 2 })).toEqual({
      sentence: "Archive Pro license?",
      details: [],
      notes: [],
      button: "Archive",
    });
    await expect(cardFor("restore_product", { product_id: 2 })).rejects.toThrow(
      "Pro license is already on the price list.",
    );
  });

  it("says a bill posts to the books only when the change does (E25)", async () => {
    const notes = await cardFor("edit_bill", { bill_id: 9, notes: "Annual plan" });
    expect(notes.notes).toEqual([]);
    const amount = await cardFor("edit_bill", { bill_id: 9, amount_cents: 130000 });
    expect(amount.sentence).toBe("Change bill NW-118 from Northwind Software?");
    expect(amount.notes).toEqual([POSTS_TO_THE_BOOKS]);
    const paid = await cardFor("mark_bill_paid", { bill_id: 9, paid_on: "2026-10-31" });
    expect(paid).toMatchObject({ button: "Mark paid", notes: [POSTS_TO_THE_BOOKS] });
  });

  it("logs an activity on the deal it names", async () => {
    const card = await cardFor("log_activity", { type: "note", description: "Called about renewal", deal_id: 7 });
    expect(card.sentence).toBe("Log a note on Harbor & Pine renewal?");
    await expect(cardFor("log_activity", { type: "note", description: "x" })).rejects.toThrow(
      "Choose a contact or a deal, not both",
    );
  });
});

describe("every change's card", () => {
  const PAID_BILL = { "GET /bills/9": { ...BILL, paid_on: "2026-10-15" } };
  const CASES: [
    name: string,
    args: Record<string, unknown>,
    sentence: string,
    button: string,
    extra?: Record<string, unknown>,
  ][] = [
    ["add_organization", { name: "Acme" }, "Add the organization Acme?", "Add organization"],
    ["edit_organization", { organization_id: 3, industry: "Food" }, "Change Harbor & Pine?", "Save organization"],
    [
      "add_contact",
      { name: "Ann Lee", organization_id: 3 },
      "Add Ann Lee as a contact at Harbor & Pine?",
      "Add contact",
    ],
    ["edit_contact", { contact_id: 5, status: "customer" }, "Change Sam Carter?", "Save contact"],
    [
      "add_deal",
      { name: "Kiosk", organization_id: 3, main_contact_id: 5, value: 12000, close_date: "2026-12-15" },
      "Add the deal Kiosk for Harbor & Pine?",
      "Add deal",
    ],
    ["edit_deal", { deal_id: 7, value: 52000 }, "Change Harbor & Pine renewal?", "Save deal"],
    [
      "move_deal",
      { deal_id: 7, stage: "negotiation" },
      "Move Harbor & Pine renewal from Proposal to Negotiation?",
      "Move deal",
    ],
    [
      "log_activity",
      { type: "call", description: "Called", contact_id: 5 },
      "Log a call on Sam Carter?",
      "Log activity",
    ],
    ["edit_activity", { activity_id: 12, follow_up_done: true }, "Change this activity?", "Save activity"],
    ["add_product", { name: "Kiosk", unit_price_cents: 114999 }, "Add Kiosk to the price list?", "Add product"],
    ["edit_product", { product_id: 2, unit_price_cents: 5500 }, "Change Pro license?", "Save product"],
    ["archive_product", { product_id: 2 }, "Archive Pro license?", "Archive"],
    [
      "restore_product",
      { product_id: 2 },
      "Restore Pro license?",
      "Restore",
      { "GET /products/2": { ...PRODUCT, active: false } },
    ],
    [
      "add_quote",
      { deal_id: 7, lines: [{ product_id: 2, quantity: 1, unit_price_cents: 4950 }] },
      "Add a draft quote on Harbor & Pine renewal?",
      "New quote",
    ],
    ["edit_quote", { quote_id: 4, valid_until: "2026-12-31" }, "Change QT-0004?", "Save quote"],
    [
      "send_quote",
      { quote_id: 4 },
      "Mark QT-0004 as sent? It can't be changed after this. To change it later, copy it to a new draft.",
      "Mark as sent",
    ],
    [
      "accept_quote",
      { quote_id: 4 },
      "Accept QT-0004? Harbor & Pine renewal will move to Won with a value of $48,001, and QT-0003 will be marked declined.",
      "Accept",
    ],
    ["decline_quote", { quote_id: 4 }, "Decline QT-0004?", "Decline"],
    ["copy_quote", { quote_id: 4 }, "Copy QT-0004 to a new draft?", "Copy to new draft"],
    ["start_invoice", { deal_id: 7 }, "Start a draft invoice on Harbor & Pine renewal?", "New invoice"],
    ["invoice_from_quote", { quote_id: 4 }, "Create a draft invoice from QT-0004?", "Create invoice"],
    ["edit_invoice_draft", { invoice_id: 42, bill_to: "Harbor and Pine Ltd" }, "Change INV-0042?", "Save draft"],
    [
      "issue_invoice",
      { invoice_id: 42 },
      "Issue this invoice? Once it's issued, it can't be changed.",
      "Issue invoice",
    ],
    ["void_invoice", { invoice_id: 42 }, "Void INV-0042? It keeps its number and is marked VOID.", "Void"],
    [
      "record_payment",
      { invoice_id: 42, amount_cents: 50000, paid_on: "2026-10-31", method: "card" },
      "Record a payment of $500.00 on INV-0042?",
      "Record payment",
    ],
    [
      "add_bill",
      { organization_id: 8, bill_number: "NW-200", bill_date: "2026-10-01", amount_cents: 1000, category: "software" },
      "Add bill NW-200 from Northwind Software?",
      "Add bill",
    ],
    ["edit_bill", { bill_id: 9, notes: "Annual plan" }, "Change bill NW-118 from Northwind Software?", "Save bill"],
    [
      "mark_bill_paid",
      { bill_id: 9, paid_on: "2026-10-31" },
      "Mark bill NW-118 from Northwind Software paid?",
      "Mark paid",
    ],
    ["mark_bill_unpaid", { bill_id: 9 }, "Mark bill NW-118 from Northwind Software unpaid?", "Mark unpaid", PAID_BILL],
  ];

  it("covers every change in shared/copilot-tools.json", () => {
    expect(CASES.map(([name]) => name).sort()).toEqual(Object.keys(CARDS).sort());
  });

  it.each(CASES)("%s with %j asks %j, with its button %j", async (name, args, sentence, button, extra) => {
    backend(extra);
    const card = await change(name).card(args);
    expect(card.sentence).toBe(sentence);
    expect(card.button).toBe(button);
  });

  it("shows a new bill's due date 30 days after its bill date, and says it posts to the books", async () => {
    const card = await cardFor("add_bill", {
      organization_id: 8,
      bill_number: "NW-200",
      bill_date: "2026-10-01",
      amount_cents: 1000,
      tax_cents: 89,
      category: "software",
    });
    expect(card.details).toContainEqual({ label: "Due date", value: "Oct 31, 2026", figure: true });
    expect(card.details).toContainEqual({ label: "Total", value: "$10.89", figure: true });
    expect(card.notes).toEqual([POSTS_TO_THE_BOOKS]);
  });

  it("refuses to mark a bill unpaid that isn't paid", async () => {
    await expect(cardFor("mark_bill_unpaid", { bill_id: 9 })).rejects.toThrow(
      "Bill NW-118 from Northwind Software isn't marked paid.",
    );
  });
});

describe("each change's route and body", () => {
  it.each([
    ["add_organization", { name: "Acme" }, "POST /organizations", { name: "Acme" }],
    ["edit_organization", { organization_id: 3, industry: "Food" }, "PATCH /organizations/3", { industry: "Food" }],
    ["add_contact", { name: "Ann", organization_id: 3 }, "POST /contacts", { name: "Ann", organization_id: 3 }],
    ["edit_contact", { contact_id: 5, status: "customer" }, "PATCH /contacts/5", { status: "customer" }],
    ["move_deal", { deal_id: 7, stage: "negotiation" }, "PATCH /deals/7", { stage: "negotiation" }],
    ["edit_activity", { activity_id: 12, follow_up_done: true }, "PATCH /activities/12", { follow_up_done: true }],
    ["archive_product", { product_id: 2 }, "PATCH /products/2", { active: false }],
    ["restore_product", { product_id: 2 }, "PATCH /products/2", { active: true }],
    ["send_quote", { quote_id: 4 }, "POST /quotes/4/send", {}],
    ["accept_quote", { quote_id: 4 }, "POST /quotes/4/accept", {}],
    ["copy_quote", { quote_id: 4 }, "POST /quotes/4/copy", {}],
    ["start_invoice", { deal_id: 7 }, "POST /invoices", { deal_id: 7 }],
    ["invoice_from_quote", { quote_id: 4 }, "POST /invoices/from-quote/4", {}],
    ["issue_invoice", { invoice_id: 42 }, "POST /invoices/42/issue", {}],
    ["void_invoice", { invoice_id: 42 }, "POST /invoices/42/void", {}],
    [
      "record_payment",
      { invoice_id: 42, amount_cents: 50000, paid_on: "2026-10-31", method: "card" },
      "POST /invoices/42/payments",
      { amount_cents: 50000, paid_on: "2026-10-31", method: "card" },
    ],
    ["mark_bill_paid", { bill_id: 9, paid_on: "2026-10-31" }, "PATCH /bills/9", { paid_on: "2026-10-31" }],
    ["mark_bill_unpaid", { bill_id: 9 }, "PATCH /bills/9", { paid_on: null }],
  ])("%s with %j calls %s", async (name, args, route, body) => {
    const [method, path] = route.split(" ");
    const calls = mockApi({ [route]: { id: 1 } });
    expect(await change(name).apply(args)).toEqual({ id: 1 });
    expect(calls).toEqual([{ method, path, body }]);
  });
});
