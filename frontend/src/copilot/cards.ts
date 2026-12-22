// Each change's card (Z8, Z10, Z11): what it will do, in the app's own words, naming each record as
// the app reads it now, never as the model called it. A card's figures come from the arguments the
// route will get, so what it says is what will be saved.

import { addDays, format, parseISO } from "date-fns";

import { api } from "../lib/api";
import { formatDate } from "../lib/dates";
import { money, price } from "../lib/money";
import { capitalize, listed } from "../lib/words";

export type Args = Record<string, unknown>;

/** A label and value pair under the card's sentence. Money, counts and dates are figures, in JetBrains Mono. */
export type Detail = { label: string; value: string; figure?: boolean };

export type Card = { sentence: string; details: Detail[]; notes: string[]; button: string };

/** A change that can't be put on a card, in the app's words, such as a record that no longer exists. */
export class Refusal extends Error {}

export const CANT_UNDO = "This can't be undone.";
export const POSTS_TO_THE_BOOKS = "This posts to the books.";
export const PAYMENT_STAYS = "A payment can't be changed. One recorded by mistake is deleted on the invoice's page.";

type Named = { id: number; name: string };
type Deal = {
  id: number;
  name: string;
  stage: string;
  value: number;
  probability: number;
  close_date: string | null;
  organization_name: string | null;
  main_contact_id: number | null;
  main_contact_name: string | null;
};
type Contact = {
  id: number;
  name: string;
  status: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_name: string | null;
};
type Organization = { id: number; name: string; website: string | null; industry: string | null; notes: string | null };
type Product = { id: number; name: string; description: string | null; unit_price_cents: number; active: boolean };
type Line = { id: number; product_id: number; name: string; quantity: number; unit_price_cents: number };
type Quote = {
  id: number;
  number: string;
  status: string;
  deal: Named;
  valid_until: string;
  subtotal_cents: number;
  lines: Line[];
};
type QuoteRow = { id: number; number: string; status: string };
type Invoice = {
  id: number;
  number: string | null;
  deal: Named;
  bill_to: string | null;
  total_cents: number;
  subtotal_cents: number;
  lines: Line[];
};
type Bill = {
  id: number;
  organization: Named;
  bill_number: string;
  bill_date: string;
  due_date: string;
  amount_cents: number;
  tax_cents: number;
  category: string;
  notes: string | null;
  paid_on: string | null;
};
type Meta = { stages: { key: string; name: string }[] };

const CLOSED_STAGES = new Set(["won", "lost"]);

// Reading each record

const deal = (id: unknown) => api<Deal>(`/deals/${idOf(id)}`);
const contact = (id: unknown) => api<Contact>(`/contacts/${idOf(id)}`);
const organization = (id: unknown) => api<Organization>(`/organizations/${idOf(id)}`);
const product = (id: unknown) => api<Product>(`/products/${idOf(id)}`);
const quote = (id: unknown) => api<Quote>(`/quotes/${idOf(id)}`);
const invoice = (id: unknown) => api<Invoice>(`/invoices/${idOf(id)}`);
const bill = (id: unknown) => api<Bill>(`/bills/${idOf(id)}`);

async function stageName(key: unknown): Promise<string> {
  const { stages } = await api<Meta>("/meta");
  return stages.find((stage) => stage.key === key)?.name ?? String(key);
}

/** An id the tool was given. tools.ts has checked each is a whole number above zero. */
function idOf(value: unknown): number {
  return Number(value);
}

// Words and figures

/** A choice as the app shows it: bank_transfer is Bank transfer. */
function wordFor(value: unknown): string {
  return capitalize(String(value).replaceAll("_", " "));
}

function shown(value: unknown): string {
  return value === null || value === undefined || value === "" ? "None" : String(value);
}

const asDate = (value: unknown) => (value ? formatDate(String(value)) : "None");
const asPrice = (value: unknown) => price(Number(value));
const asDollars = (value: unknown) => money(Number(value));
const asPercent = (value: unknown) => `${Number(value)}%`;

function given(args: Args, name: string) {
  return args[name] !== undefined;
}

/** A pair for each field the arguments give, shown as the app shows it. */
function saved(
  args: Args,
  fields: [name: string, label: string, show?: (value: unknown) => string, figure?: boolean][],
) {
  return fields
    .filter(([name]) => given(args, name))
    .map(([name, label, show = shown, figure]) => ({ label, value: show(args[name]), figure }));
}

type Change = [name: string, label: string, now: unknown, show?: (value: unknown) => string, figure?: boolean];

/** Each field the arguments change, from what it is to what it will be (Z8). */
function changes(args: Args, fields: Change[]): Detail[] {
  const found = fields
    .filter(([name, , now]) => given(args, name) && args[name] !== now)
    .map(([name, label, now, show = shown, figure]) => ({
      label,
      value: `${show(now)} → ${show(args[name])}`,
      figure,
    }));
  if (found.length === 0) throw new Refusal("There's nothing to change.");
  return found;
}

// Lines on quotes and invoices

type LineArgs = { id?: number; product_id?: number; quantity?: number; unit_price_cents?: number };

/** Each line as it will be saved, with its name from the record or the product, and the subtotal before tax. */
async function linesOf(raw: unknown, current: Line[] = []): Promise<Detail[]> {
  const lines = Array.isArray(raw) ? (raw as LineArgs[]) : [];
  const shownLines = await Promise.all(
    lines.map(async (line) => {
      const kept = current.find((existing) => existing.id === line.id);
      const from = kept ?? (await product(line.product_id));
      const fromPrice = "unit_price_cents" in from ? from.unit_price_cents : 0;
      const quantity = line.quantity ?? kept?.quantity ?? 1;
      const unit = line.unit_price_cents ?? fromPrice;
      return { name: from.name, quantity, unit };
    }),
  );
  const subtotal = shownLines.reduce((sum, line) => sum + line.quantity * line.unit, 0);
  return [
    ...shownLines.map(({ name, quantity, unit }) => ({
      label: name,
      value: `${quantity} × ${price(unit)} = ${price(quantity * unit)}`,
      figure: true,
    })),
    { label: "Subtotal before tax", value: price(subtotal), figure: true },
  ];
}

function invoiceName(found: Invoice) {
  return found.number ?? `the draft invoice on ${found.deal.name}`;
}

function billName(found: Bill) {
  return `${found.bill_number} from ${found.organization.name}`;
}

/** A quote's value as a deal's, in whole dollars, with halves rounding up (Q22). */
function wholeDollars(cents: number) {
  return Math.floor((cents + 50) / 100);
}

// The cards, by the tool's name in shared/copilot-tools.json

const ORGANIZATION_FIELDS: [name: "name" | "website" | "industry" | "notes", label: string][] = [
  ["name", "Name"],
  ["website", "Website"],
  ["industry", "Industry"],
  ["notes", "Notes"],
];

async function addContact(args: Args): Promise<Card> {
  const at = await organization(args.organization_id);
  return {
    sentence: `Add ${shown(args.name)} as a contact at ${at.name}?`,
    details: [
      ...saved(args, [["name", "Name"]]),
      { label: "Organization", value: at.name },
      ...saved(args, [
        ["email", "Email"],
        ["phone", "Phone"],
        ["job_title", "Job title"],
        ["status", "Status", wordFor],
      ]),
    ],
    notes: [],
    button: "Add contact",
  };
}

async function editContact(args: Args): Promise<Card> {
  const found = await contact(args.contact_id);
  const movedTo = given(args, "organization_id") ? (await organization(args.organization_id)).name : undefined;
  const named = { ...args, organization_id: movedTo };
  return {
    sentence: `Change ${found.name}?`,
    details: changes(named, [
      ["name", "Name", found.name],
      ["organization_id", "Organization", found.organization_name],
      ["email", "Email", found.email],
      ["phone", "Phone", found.phone],
      ["job_title", "Job title", found.job_title],
      ["status", "Status", found.status, wordFor],
    ]),
    notes: [],
    button: "Save contact",
  };
}

async function addDeal(args: Args): Promise<Card> {
  const [at, main, stage] = await Promise.all([
    organization(args.organization_id),
    contact(args.main_contact_id),
    stageName(args.stage ?? "new"),
  ]);
  const becomesCustomer = args.stage === "won" && main.status !== "customer";
  return {
    sentence: `Add the deal ${shown(args.name)} for ${at.name}?${becomesCustomer ? ` ${main.name} will become a customer.` : ""}`,
    details: [
      { label: "Organization", value: at.name },
      { label: "Main contact", value: main.name },
      { label: "Stage", value: stage },
      ...saved(args, [
        ["value", "Value", asDollars, true],
        ["probability", "Probability", asPercent, true],
        ["close_date", "Close date", asDate, true],
      ]),
    ],
    notes: [],
    button: "Add deal",
  };
}

async function editDeal(args: Args): Promise<Card> {
  const found = await deal(args.deal_id);
  const [newOrganization, newContact] = await Promise.all([
    given(args, "organization_id") ? organization(args.organization_id) : undefined,
    given(args, "main_contact_id") ? contact(args.main_contact_id) : undefined,
  ]);
  const named = { ...args, organization_id: newOrganization?.name, main_contact_id: newContact?.name };
  return {
    sentence: `Change ${found.name}?`,
    details: changes(named, [
      ["name", "Name", found.name],
      ["organization_id", "Organization", found.organization_name],
      ["main_contact_id", "Main contact", found.main_contact_name],
      ["value", "Value", found.value, asDollars, true],
      ["probability", "Probability", found.probability, asPercent, true],
      ["close_date", "Close date", found.close_date, asDate, true],
    ]),
    notes: [],
    button: "Save deal",
  };
}

/** What else a move to Won or Lost changes, in P8's words, which nothing undoes (P10). */
async function moveDeal(args: Args): Promise<Card> {
  const found = await deal(args.deal_id);
  const [from, to] = await Promise.all([stageName(found.stage), stageName(args.stage)]);
  if (found.stage === args.stage) throw new Refusal(`${found.name} is already in ${to}.`);
  const closing = CLOSED_STAGES.has(String(args.stage));
  let after = "";
  if (args.stage === "won" && found.main_contact_id !== null) {
    const main = await contact(found.main_contact_id);
    after =
      main.status === "customer"
        ? " Its close date will be set to today."
        : ` Its close date will be set to today, and ${main.name} will become a customer.`;
  } else if (closing) {
    after = " Its close date will be set to today.";
  }
  return {
    sentence: `Move ${found.name} from ${from} to ${to}?${after}`,
    details: [],
    notes: closing ? [CANT_UNDO] : [],
    button: "Move deal",
  };
}

async function logActivity(args: Args): Promise<Card> {
  if (given(args, "contact_id") === given(args, "deal_id")) throw new Refusal("Choose a contact or a deal, not both");
  const on = given(args, "deal_id") ? (await deal(args.deal_id)).name : (await contact(args.contact_id)).name;
  return {
    sentence: `Log ${args.type === "email" ? "an" : "a"} ${String(args.type ?? "note")} on ${on}?`,
    details: saved(args, [
      ["type", "Type", wordFor],
      ["description", "Description"],
      ["follow_up_date", "Follow-up", asDate, true],
    ]),
    notes: [],
    button: "Log activity",
  };
}

/** No route reads one activity, so the card lists what will be saved rather than what it was. */
async function editActivity(args: Args): Promise<Card> {
  const details = saved(args, [
    ["type", "Type", wordFor],
    ["description", "Description"],
    ["follow_up_date", "Follow-up", asDate, true],
    ["follow_up_done", "Follow-up done", (value) => (value ? "Done" : "Not done")],
  ]);
  if (details.length === 0) throw new Refusal("There's nothing to change.");
  return { sentence: "Change this activity?", details, notes: [], button: "Save activity" };
}

async function editProduct(args: Args): Promise<Card> {
  const found = await product(args.product_id);
  return {
    sentence: `Change ${found.name}?`,
    details: changes(args, [
      ["name", "Name", found.name],
      ["description", "Description", found.description],
      ["unit_price_cents", "Unit price", found.unit_price_cents, asPrice, true],
    ]),
    notes: [],
    button: "Save product",
  };
}

/** Archive and Restore each undo the other, so the card says nothing more (G9). */
async function archiving(args: Args, active: boolean): Promise<Card> {
  const found = await product(args.product_id);
  if (found.active === active) {
    throw new Refusal(`${found.name} is ${active ? "already on the price list" : "already archived"}.`);
  }
  const button = active ? "Restore" : "Archive";
  return { sentence: `${button} ${found.name}?`, details: [], notes: [], button };
}

async function addQuote(args: Args): Promise<Card> {
  const on = await deal(args.deal_id);
  return {
    sentence: `Add a draft quote on ${on.name}?`,
    details: [...(await linesOf(args.lines ?? [])), ...saved(args, [["valid_until", "Valid until", asDate, true]])],
    notes: [],
    button: "New quote",
  };
}

async function editQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  const validUntil = given(args, "valid_until")
    ? changes(args, [["valid_until", "Valid until", found.valid_until, asDate, true]])
    : [];
  const lines = given(args, "lines") ? await linesOf(args.lines, found.lines) : [];
  if (validUntil.length + lines.length === 0) throw new Refusal("There's nothing to change.");
  return { sentence: `Change ${found.number}?`, details: [...lines, ...validUntil], notes: [], button: "Save quote" };
}

async function sendQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  return {
    sentence: `Mark ${found.number} as sent? It can't be changed after this. To change it later, copy it to a new draft.`,
    details: [],
    notes: [],
    button: "Mark as sent",
  };
}

/** Names everything accepting changes (Q22): the deal, its value, and the deal's other sent quotes. */
async function acceptQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  const others = await api<QuoteRow[]>(`/quotes?deal_id=${found.deal.id}`);
  const declined = others.filter((other) => other.id !== found.id && other.status === "sent").map((o) => o.number);
  const andDeclined = declined.length ? `, and ${listed(declined)} will be marked declined` : "";
  return {
    sentence: `Accept ${found.number}? ${found.deal.name} will move to Won with a value of ${money(wholeDollars(found.subtotal_cents))}${andDeclined}.`,
    details: [],
    notes: [CANT_UNDO],
    button: "Accept",
  };
}

async function declineQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  return { sentence: `Decline ${found.number}?`, details: [], notes: [CANT_UNDO], button: "Decline" };
}

async function copyQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  return {
    sentence: `Copy ${found.number} to a new draft?`,
    details: [
      { label: "Quote", value: found.number },
      { label: "Deal", value: found.deal.name },
    ],
    notes: [],
    button: "Copy to new draft",
  };
}

async function startInvoice(args: Args): Promise<Card> {
  const on = await deal(args.deal_id);
  return {
    sentence: `Start a draft invoice on ${on.name}?`,
    details: [{ label: "Deal", value: on.name }],
    notes: [],
    button: "New invoice",
  };
}

async function invoiceFromQuote(args: Args): Promise<Card> {
  const found = await quote(args.quote_id);
  return {
    sentence: `Create a draft invoice from ${found.number}?`,
    details: [
      { label: "Quote", value: found.number },
      { label: "Deal", value: found.deal.name },
      { label: "Subtotal before tax", value: price(found.subtotal_cents), figure: true },
    ],
    notes: [],
    button: "Create invoice",
  };
}

async function editInvoiceDraft(args: Args): Promise<Card> {
  const found = await invoice(args.invoice_id);
  const billTo = given(args, "bill_to") ? changes(args, [["bill_to", "Bill to", found.bill_to]]) : [];
  const lines = given(args, "lines") ? await linesOf(args.lines, found.lines) : [];
  if (billTo.length + lines.length === 0) throw new Refusal("There's nothing to change.");
  return {
    sentence: `Change ${invoiceName(found)}?`,
    details: [...billTo, ...lines],
    notes: [],
    button: "Save draft",
  };
}

async function issueInvoice(args: Args): Promise<Card> {
  const found = await invoice(args.invoice_id);
  return {
    sentence: "Issue this invoice? Once it's issued, it can't be changed.",
    details: [
      { label: "Deal", value: found.deal.name },
      { label: "Bill to", value: shown(found.bill_to) },
      { label: "Total", value: price(found.total_cents), figure: true },
    ],
    notes: [POSTS_TO_THE_BOOKS],
    button: "Issue invoice",
  };
}

async function voidInvoice(args: Args): Promise<Card> {
  const found = await invoice(args.invoice_id);
  return {
    sentence: `Void ${invoiceName(found)}? It keeps its number and is marked VOID.`,
    details: [],
    notes: [CANT_UNDO, POSTS_TO_THE_BOOKS],
    button: "Void",
  };
}

async function recordPayment(args: Args): Promise<Card> {
  const found = await invoice(args.invoice_id);
  return {
    sentence: `Record a payment of ${asPrice(args.amount_cents)} on ${invoiceName(found)}?`,
    details: saved(args, [
      ["amount_cents", "Amount", asPrice, true],
      ["paid_on", "Date", asDate, true],
      ["method", "Method", wordFor],
      ["reference", "Reference"],
    ]),
    notes: [PAYMENT_STAYS, POSTS_TO_THE_BOOKS],
    button: "Record payment",
  };
}

async function addBill(args: Args): Promise<Card> {
  const supplier = await organization(args.organization_id);
  // A bill is due 30 days after its bill date unless a due date is given, as its form starts out.
  const due = args.due_date ?? format(addDays(parseISO(String(args.bill_date)), 30), "yyyy-MM-dd");
  const total = Number(args.amount_cents ?? 0) + Number(args.tax_cents ?? 0);
  return {
    sentence: `Add bill ${shown(args.bill_number)} from ${supplier.name}?`,
    details: [
      { label: "Supplier", value: supplier.name },
      ...saved(args, [["bill_date", "Bill date", asDate, true]]),
      { label: "Due date", value: asDate(due), figure: true },
      ...saved(args, [
        ["amount_cents", "Amount before tax", asPrice, true],
        ["tax_cents", "Tax", asPrice, true],
      ]),
      { label: "Total", value: price(total), figure: true },
      ...saved(args, [
        ["category", "Category", wordFor],
        ["notes", "Notes"],
        ["paid_on", "Paid on", asDate, true],
      ]),
    ],
    notes: [POSTS_TO_THE_BOOKS],
    button: "Add bill",
  };
}

/** Saving a bill posts to the books when it changes the amount, tax, category or bill date (E25). */
const POSTING_FIELDS = ["amount_cents", "tax_cents", "category", "bill_date"] as const;

async function editBill(args: Args): Promise<Card> {
  const found = await bill(args.bill_id);
  const supplier = given(args, "organization_id") ? (await organization(args.organization_id)).name : undefined;
  const details = changes({ ...args, organization_id: supplier }, [
    ["organization_id", "Supplier", found.organization.name],
    ["bill_number", "Bill number", found.bill_number],
    ["bill_date", "Bill date", found.bill_date, asDate, true],
    ["due_date", "Due date", found.due_date, asDate, true],
    ["amount_cents", "Amount before tax", found.amount_cents, asPrice, true],
    ["tax_cents", "Tax", found.tax_cents, asPrice, true],
    ["category", "Category", found.category, wordFor],
    ["notes", "Notes", found.notes],
  ]);
  const posts = POSTING_FIELDS.some((name) => given(args, name) && args[name] !== found[name]);
  return {
    sentence: `Change bill ${billName(found)}?`,
    details,
    notes: posts ? [POSTS_TO_THE_BOOKS] : [],
    button: "Save bill",
  };
}

async function markBillPaid(args: Args): Promise<Card> {
  const found = await bill(args.bill_id);
  return {
    sentence: `Mark bill ${billName(found)} paid?`,
    details: saved(args, [["paid_on", "Paid on", asDate, true]]),
    notes: [POSTS_TO_THE_BOOKS],
    button: "Mark paid",
  };
}

async function markBillUnpaid(args: Args): Promise<Card> {
  const found = await bill(args.bill_id);
  if (found.paid_on === null) throw new Refusal(`Bill ${billName(found)} isn't marked paid.`);
  return {
    sentence: `Mark bill ${billName(found)} unpaid?`,
    details: [{ label: "Paid on", value: asDate(found.paid_on), figure: true }],
    notes: [POSTS_TO_THE_BOOKS],
    button: "Mark unpaid",
  };
}

export const CARDS: Record<string, (args: Args) => Promise<Card>> = {
  add_organization: async (args) => ({
    sentence: `Add the organization ${shown(args.name)}?`,
    details: saved(args, ORGANIZATION_FIELDS),
    notes: [],
    button: "Add organization",
  }),
  edit_organization: async (args) => {
    const found = await organization(args.organization_id);
    return {
      sentence: `Change ${found.name}?`,
      details: changes(
        args,
        ORGANIZATION_FIELDS.map(([name, label]): Change => [name, label, found[name]]),
      ),
      notes: [],
      button: "Save organization",
    };
  },
  add_contact: addContact,
  edit_contact: editContact,
  add_deal: addDeal,
  edit_deal: editDeal,
  move_deal: moveDeal,
  log_activity: logActivity,
  edit_activity: editActivity,
  add_product: async (args) => ({
    sentence: `Add ${shown(args.name)} to the price list?`,
    details: saved(args, [
      ["name", "Name"],
      ["description", "Description"],
      ["unit_price_cents", "Unit price", asPrice, true],
    ]),
    notes: [],
    button: "Add product",
  }),
  edit_product: editProduct,
  archive_product: (args) => archiving(args, false),
  restore_product: (args) => archiving(args, true),
  add_quote: addQuote,
  edit_quote: editQuote,
  send_quote: sendQuote,
  accept_quote: acceptQuote,
  decline_quote: declineQuote,
  copy_quote: copyQuote,
  start_invoice: startInvoice,
  invoice_from_quote: invoiceFromQuote,
  edit_invoice_draft: editInvoiceDraft,
  issue_invoice: issueInvoice,
  void_invoice: voidInvoice,
  record_payment: recordPayment,
  add_bill: addBill,
  edit_bill: editBill,
  mark_bill_paid: markBillPaid,
  mark_bill_unpaid: markBillUnpaid,
};
