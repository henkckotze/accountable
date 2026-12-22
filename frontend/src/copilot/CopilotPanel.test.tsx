import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CONNECTION_MESSAGE } from "../lib/api";
import { currentSession } from "../lib/session";
import { mockApi, startSignedIn, user } from "../test-utils";
import { Conversation, TEN_STEPS } from "./conversation";
import { CopilotPanel, INTRODUCTION, QUESTION_LIMIT } from "./CopilotPanel";
import { takeTurn, type CopilotSetup } from "./queries";
import { asks, call, says, scriptedTurns, type Problem } from "./test-copilot";
import { toolNamed } from "./tools";

const READY: CopilotSetup = { ready: true, model: "openrouter/free", problem: null };
const NO_KEY = "The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then restart Accountable.";

const DEALS = [
  { id: 7, name: "Harbor & Pine renewal", stage: "proposal", close_date: "2026-11-20" },
  { id: 8, name: "Lumen rollout", stage: "proposal", close_date: "2026-12-01" },
  { id: 9, name: "Old deal", stage: "won", close_date: "2026-09-01" },
];

beforeEach(() => startSignedIn());

/** The panel, open, with a real conversation that reaches the stand-in backend. */
function openPanel(setup: CopilotSetup | undefined = READY) {
  const conversation = new Conversation({ takeTurn, toolNamed, invalidate: vi.fn(), currentSession });
  const onClose = vi.fn();
  render(<CopilotPanel id="copilot" open conversation={conversation} setup={setup} onClose={onClose} />);
  return { conversation, onClose, panel: within(screen.getByRole("region", { name: "Copilot" })) };
}

function theBox() {
  return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Ask the Copilot" });
}

async function ask(question: string) {
  await user().type(theBox(), `${question}{Enter}`);
}

describe("before the first question", () => {
  it("says what the Copilot does, what goes to OpenRouter, and puts focus in the box (Z5, Z20)", () => {
    openPanel();
    expect(screen.getByText(INTRODUCTION)).toBeTruthy();
    expect(document.activeElement).toBe(theBox());
    expect(theBox().placeholder).toBe("Ask the Copilot");
  });

  it("says the key is missing in place of Z5's words, with the box and Send off (Z18)", () => {
    openPanel({ ready: false, model: "openrouter/free", problem: NO_KEY });
    expect(screen.getByText(NO_KEY)).toBeTruthy();
    expect(screen.queryByText(INTRODUCTION)).toBeNull();
    expect(theBox().disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Send" })).toHaveProperty("disabled", true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close Copilot" }));
  });

  it("takes at most 2,000 characters", () => {
    openPanel();
    expect(theBox().maxLength).toBe(QUESTION_LIMIT);
  });
});

describe("asking", () => {
  it("sends with Enter, shows the question and the answer, and empties the box", async () => {
    const turns = scriptedTurns(says("You have 2 open deals."));
    mockApi({ "POST /copilot/turn": turns.handler });
    openPanel();
    await ask("How many open deals?");
    expect(await screen.findByText("You have 2 open deals.")).toBeTruthy();
    expect(screen.getByText("How many open deals?")).toBeTruthy();
    expect(theBox().value).toBe("");
    expect(turns.sent).toEqual([[{ role: "user", content: "How many open deals?" }]]);
  });

  it("sends with Send, and Shift+Enter starts a new line instead", async () => {
    const turns = scriptedTurns(says("Done."));
    mockApi({ "POST /copilot/turn": turns.handler });
    openPanel();
    await user().type(theBox(), "First line{Shift>}{Enter}{/Shift}second line");
    expect(turns.sent).toEqual([]);
    expect(theBox().value).toBe("First line\nsecond line");
    await user().click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Done.");
    expect(turns.sent[0]).toEqual([{ role: "user", content: "First line\nsecond line" }]);
  });

  it("shows each tool's line and how it went, then the answer", async () => {
    const turns = scriptedTurns(asks(call("find_deals", { stage: "proposal" })), says("Two deals are in Proposal."));
    mockApi({ "POST /copilot/turn": turns.handler, "GET /deals": DEALS });
    openPanel();
    await ask("Which deals are in Proposal?");
    await screen.findByText("Two deals are in Proposal.");
    const line = screen.getByText("Find deals").closest("p")!;
    expect(within(line).getByText("2 found")).toBeTruthy();
  });

  it("shows an answer exactly as written, drawing no link, image or bold (Z4)", async () => {
    const written = "**Won**\n<b>Won</b> <img src=x onerror=alert(1)>\n[click](https://example.com)";
    mockApi({ "POST /copilot/turn": scriptedTurns(says(written)).handler });
    const { panel } = openPanel();
    await ask("Anything?");
    const answer = await panel.findByText((_, element) => element?.textContent === written && element.tagName === "P");
    expect(answer.innerHTML).not.toContain("<b>");
    const region = screen.getByRole("region", { name: "Copilot" });
    expect(region.querySelectorAll("a, img, b, strong, h1, h2 h3, ul, li")).toHaveLength(0);
  });

  it("says Working… with Stop in place of Send, and Stop drops the question", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockApi({
      "POST /copilot/turn": () => ({ body: says("Too late.") }),
    });
    const held = new Promise((resolve) => {
      answer = resolve;
    });
    const answerLater = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      await held;
      return answerLater(url, init);
    });
    openPanel();
    await ask("How many deals?");
    expect(screen.getByText("Working…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    await user().click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.queryByText("Working…")).toBeNull();
    answer(undefined);
    await screen.findByRole("button", { name: "Send" });
    expect(screen.queryByText("Too late.")).toBeNull();
  });

  it("clears the conversation with New conversation", async () => {
    mockApi({ "POST /copilot/turn": scriptedTurns(says("Four.")).handler });
    openPanel();
    await ask("How many deals?");
    await screen.findByText("Four.");
    await user().click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("Four.")).toBeNull();
    expect(screen.getByText(INTRODUCTION)).toBeTruthy();
  });
});

describe("a change", () => {
  it("shows its card with focus on Cancel, and moves nothing until its button is pressed (Z10)", async () => {
    const turns = scriptedTurns(asks(call("move_deal", { deal_id: 7, stage: "negotiation" })), says("Moved it."));
    const calls = mockApi({
      "POST /copilot/turn": turns.handler,
      "GET /meta": {
        stages: [
          { key: "proposal", name: "Proposal" },
          { key: "negotiation", name: "Negotiation" },
        ],
      },
      "GET /deals/7": { ...DEALS[0], main_contact_id: null },
      "PATCH /deals/7": { id: 7, stage: "negotiation" },
    });
    openPanel();
    await ask("Move Harbor & Pine to Negotiation");
    expect(await screen.findByText("Move Harbor & Pine renewal from Proposal to Negotiation?")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    expect(calls.some(({ method }) => method === "PATCH")).toBe(false);

    await user().click(screen.getByRole("button", { name: "Move deal" }));
    await screen.findByText("Moved it.");
    expect(calls.filter(({ method }) => method === "PATCH")).toEqual([
      { method: "PATCH", path: "/deals/7", body: { stage: "negotiation" } },
    ]);
    expect(document.activeElement).toBe(theBox());
  });
});

describe("problems (Z18)", () => {
  const problem = (status: number, detail: string): Problem => ({ status, detail });

  it("offers Try again for a limit reached, and sends the question again", async () => {
    const limit =
      "OpenRouter's limit for this key has been reached. Wait a minute and try again. If it happens again, today's limit is used up.";
    const turns = scriptedTurns(problem(429, limit), says("Four."));
    mockApi({ "POST /copilot/turn": turns.handler });
    openPanel();
    await ask("How many deals?");
    expect(await screen.findByText(limit)).toBeTruthy();
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Four.")).toBeTruthy();
    expect(screen.queryByText(limit)).toBeNull();
  });

  it.each([
    [502, "OpenRouter refused the key. Check OPENROUTER_API_KEY."],
    [502, "The key has no credit left for this model."],
    [413, "That's too big to send."],
  ])("offers no Try again for a %i saying %s", async (status, detail) => {
    mockApi({ "POST /copilot/turn": scriptedTurns(problem(status, detail)).handler });
    openPanel();
    await ask("How many deals?");
    expect(await screen.findByText(detail)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it.each([
    [504, "The model took too long to answer."],
    [502, "Can't reach OpenRouter. Check your internet connection."],
  ])("offers Try again for a %i saying %s", async (status, detail) => {
    mockApi({ "POST /copilot/turn": scriptedTurns(problem(status, detail)).handler });
    openPanel();
    await ask("How many deals?");
    expect(await screen.findByText(detail)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("says N5's message with Try again when the backend can't be reached", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    openPanel();
    await ask("How many deals?");
    expect(await screen.findByText(CONNECTION_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("says when it stopped after ten steps", async () => {
    const steps = Array.from({ length: 10 }, () => asks(call("read_dashboard")));
    mockApi({ "POST /copilot/turn": scriptedTurns(...steps).handler, "GET /dashboard": { open_deals: 2 } });
    openPanel();
    await ask("Keep going");
    expect(await screen.findByText(TEN_STEPS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("closing", () => {
  it("closes with Escape from inside the panel, and with Close", async () => {
    const { onClose } = openPanel();
    await user().keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    await user().click(screen.getByRole("button", { name: "Close Copilot" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("leaves Escape alone outside the panel", async () => {
    const { onClose } = openPanel();
    theBox().blur();
    await user().keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });
});
