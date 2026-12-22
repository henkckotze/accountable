import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../lib/api";
import { Refusal, type Card } from "./cards";
import {
  CANCELLED,
  Conversation,
  DONE,
  MAX_CALLS,
  NOT_RUN,
  PERSON_CANCELLED,
  PERSON_STOPPED,
  TEN_STEPS,
  type Dependencies,
  type Line,
} from "./conversation";
import type { Message, Step } from "./queries";
import { asks, call, says } from "./test-copilot";
import type { ChangeTool, ReadTool, Tool } from "./tools";

const CARD: Card = {
  sentence: "Move Harbor & Pine renewal from Proposal to Negotiation?",
  details: [],
  notes: [],
  button: "Move deal",
};

/** A promise the test settles by hand, for a reply that is still on its way. */
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

type Setup = {
  steps?: (Step | Error | Promise<Step>)[];
  tools?: Record<string, Tool>;
};

/** A conversation with a scripted model and stand-in tools, and what each was sent. */
function conversation({ steps = [], tools = {} }: Setup = {}) {
  const sent: Message[][] = [];
  const signals: (AbortSignal | undefined)[] = [];
  let session: object = {};
  const invalidate = vi.fn();
  const deps: Dependencies = {
    async takeTurn(messages, signal) {
      sent.push(structuredClone(messages));
      signals.push(signal);
      const next = steps.shift() ?? says("That's all.");
      if (next instanceof Error) throw next;
      return next;
    },
    toolNamed: (name) => tools[name],
    invalidate,
    currentSession: () => session,
  };
  const talk = new Conversation(deps);
  return {
    talk,
    sent,
    signals,
    invalidate,
    endSession: () => {
      session = {};
    },
  };
}

function readTool(run: ReadTool["run"] = async () => ({ reply: { rows: [] }, found: 0 })): ReadTool {
  return { kind: "read", label: "Find deals", run: vi.fn(run) };
}

function changeTool(overrides: Partial<ChangeTool> = {}): ChangeTool {
  return {
    kind: "change",
    label: "Move deal",
    card: vi.fn(async () => CARD),
    apply: vi.fn(async () => ({ id: 7, stage: "negotiation" })),
    ...overrides,
  };
}

/** Lets every promise already settled run on. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

function lines(talk: Conversation) {
  return talk.snapshot().lines;
}

function only<K extends Line["kind"]>(talk: Conversation, kind: K) {
  return lines(talk).filter((line): line is Extract<Line, { kind: K }> => line.kind === kind);
}

function waitingCard(talk: Conversation) {
  const card = only(talk, "card").find((line) => line.state === "waiting");
  if (!card) throw new Error("No card is waiting");
  return card;
}

afterEach(() => vi.restoreAllMocks());

describe("asking", () => {
  it("sends the question, shows the answer, and is ready for the next", async () => {
    const { talk, sent } = conversation({ steps: [says("You have 4 open deals.")] });
    expect(talk.ask("How many open deals do I have?")).toBe(true);
    expect(talk.snapshot().working).toBe(true);
    await settled();
    expect(sent).toEqual([[{ role: "user", content: "How many open deals do I have?" }]]);
    expect(lines(talk).map((line) => line.kind)).toEqual(["question", "answer"]);
    expect(only(talk, "answer")[0].text).toBe("You have 4 open deals.");
    expect(talk.snapshot().working).toBe(false);
  });

  it("sends nothing for a blank question, or while one is being worked on (Z3)", async () => {
    const pending = later<Step>();
    const { talk, sent } = conversation({ steps: [pending.promise] });
    expect(talk.ask("   ")).toBe(false);
    talk.ask("First");
    expect(talk.ask("Second")).toBe(false);
    await settled();
    expect(sent).toHaveLength(1);
  });

  it("sends the whole conversation each time, since the backend keeps none of it (Z2)", async () => {
    const { talk, sent } = conversation({ steps: [says("Four."), says("Two of them.")] });
    talk.ask("How many open deals?");
    await settled();
    talk.ask("And in Proposal?");
    await settled();
    expect(sent[1]).toEqual([
      { role: "user", content: "How many open deals?" },
      { role: "assistant", content: "Four.", tool_calls: [] },
      { role: "user", content: "And in Proposal?" },
    ]);
  });
});

describe("reads", () => {
  it("runs a read at once, says how many it found, and sends the result back", async () => {
    const find = readTool(async () => ({ reply: { found: 3, rows: [] }, found: 3 }));
    const asked = call("find_deals", { stage: "proposal" }, "c1");
    const { talk, sent } = conversation({ steps: [asks(asked), says("Three deals.")], tools: { find_deals: find } });
    talk.ask("Which deals are in Proposal?");
    await settled();
    expect(find.run).toHaveBeenCalledWith({ stage: "proposal" }, expect.any(AbortSignal));
    expect(only(talk, "tool")).toMatchObject([{ label: "Find deals", change: false, outcome: "3 found" }]);
    expect(sent[1].at(-1)).toEqual({ role: "tool", tool_call_id: "c1", content: '{"found":3,"rows":[]}' });
    expect(only(talk, "answer")[0].text).toBe("Three deals.");
  });

  it("says Done for a read that isn't a list", async () => {
    const dashboard = readTool(async () => ({ reply: { open_deals: 4 } }));
    const { talk } = conversation({ steps: [asks(call("read_dashboard"))], tools: { read_dashboard: dashboard } });
    talk.ask("How's the pipeline?");
    await settled();
    expect(only(talk, "tool")[0].outcome).toBe(DONE);
  });

  it("tells the model the app's words when a read is refused, and shows them on its line", async () => {
    const refused = readTool(async () => {
      throw new ApiError("missing", "That deal no longer exists.");
    });
    const { talk, sent } = conversation({
      steps: [asks(call("read_deal", { deal_id: 99 }, "c1"))],
      tools: { read_deal: refused },
    });
    talk.ask("Read deal 99");
    await settled();
    expect(only(talk, "tool")[0].outcome).toBe("That deal no longer exists.");
    expect(sent[1].at(-1)).toEqual({
      role: "tool",
      tool_call_id: "c1",
      content: '{"refused":"That deal no longer exists."}',
    });
  });

  it("tells the model when it asks for a tool there isn't", async () => {
    const { talk, sent } = conversation({ steps: [asks(call("delete_deal", { deal_id: 7 }, "c1"))] });
    talk.ask("Delete it");
    await settled();
    expect(sent[1].at(-1)).toMatchObject({ role: "tool", content: '{"refused":"There\'s no such tool."}' });
  });
});

describe("changes", () => {
  it("shows the card and changes nothing until its button is pressed (Z10)", async () => {
    const move = changeTool();
    const { talk, sent, invalidate } = conversation({
      steps: [asks(call("move_deal", { deal_id: 7, stage: "negotiation" }, "c1")), says("Moved.")],
      tools: { move_deal: move },
    });
    talk.ask("Move Harbor & Pine to Negotiation");
    await settled();
    expect(waitingCard(talk).card).toEqual(CARD);
    expect(move.apply).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);

    talk.press(waitingCard(talk).id);
    await settled();
    expect(move.apply).toHaveBeenCalledWith({ deal_id: 7, stage: "negotiation" });
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(only(talk, "card")[0]).toMatchObject({ state: "decided", outcome: DONE });
    expect(only(talk, "tool")[0]).toMatchObject({ change: true, outcome: DONE });
    expect(sent[1].at(-1)).toEqual({ role: "tool", tool_call_id: "c1", content: '{"id":7,"stage":"negotiation"}' });
    expect(only(talk, "answer")[0].text).toBe("Moved.");
  });

  it("makes the change once, however often the button is pressed (F10)", async () => {
    const saving = later<unknown>();
    const move = changeTool({ apply: vi.fn(() => saving.promise) });
    const { talk } = conversation({ steps: [asks(call("move_deal"))], tools: { move_deal: move } });
    talk.ask("Move it");
    await settled();
    const card = waitingCard(talk);
    talk.press(card.id);
    talk.press(card.id);
    expect(only(talk, "card")[0].state).toBe("pressed");
    saving.resolve({});
    await settled();
    expect(move.apply).toHaveBeenCalledTimes(1);
  });

  it("tells the model the person cancelled, and changes nothing", async () => {
    const move = changeTool();
    const { talk, sent, invalidate } = conversation({
      steps: [asks(call("move_deal", {}, "c1")), says("Left as it was.")],
      tools: { move_deal: move },
    });
    talk.ask("Move it");
    await settled();
    talk.cancel(waitingCard(talk).id);
    await settled();
    expect(move.apply).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    expect(only(talk, "card")[0]).toMatchObject({ state: "decided", outcome: CANCELLED });
    expect(sent[1].at(-1)).toEqual({ role: "tool", tool_call_id: "c1", content: PERSON_CANCELLED });
  });

  it("shows one card at a time, in the order the model asked (Z10)", async () => {
    const move = changeTool();
    const { talk } = conversation({
      steps: [asks(call("move_deal", { deal_id: 1 }), call("move_deal", { deal_id: 2 }))],
      tools: { move_deal: move },
    });
    talk.ask("Move both");
    await settled();
    expect(only(talk, "card")).toHaveLength(1);
    expect(move.card).toHaveBeenCalledWith({ deal_id: 1 });
    talk.press(waitingCard(talk).id);
    await settled();
    expect(only(talk, "card")).toHaveLength(2);
    expect(move.card).toHaveBeenLastCalledWith({ deal_id: 2 });
  });

  it("shows the app's refusal on the card and sends it, with the fields' words, to the model", async () => {
    const move = changeTool({
      apply: vi.fn(async () => {
        throw new ApiError("fields", "Check the form.", { close_date: "Choose a close date" });
      }),
    });
    const { talk, sent, invalidate } = conversation({
      steps: [asks(call("move_deal", {}, "c1"))],
      tools: { move_deal: move },
    });
    talk.ask("Move it");
    await settled();
    talk.press(waitingCard(talk).id);
    await settled();
    expect(invalidate).not.toHaveBeenCalled();
    expect(only(talk, "card")[0].outcome).toBe("Check the form.");
    expect(JSON.parse(sent[1].at(-1)!.content as string)).toEqual({
      refused: "Check the form.",
      fields: { close_date: "Choose a close date" },
    });
  });

  it("sends a card's refusal to the model without showing a card", async () => {
    const move = changeTool({
      card: vi.fn(async () => {
        throw new Refusal("Harbor & Pine renewal is already in Proposal.");
      }),
    });
    const { talk, sent } = conversation({ steps: [asks(call("move_deal", {}, "c1"))], tools: { move_deal: move } });
    talk.ask("Move it to Proposal");
    await settled();
    expect(only(talk, "card")).toEqual([]);
    expect(only(talk, "tool")[0].outcome).toBe("Harbor & Pine renewal is already in Proposal.");
    expect(sent[1].at(-1)!.content).toBe('{"refused":"Harbor & Pine renewal is already in Proposal."}');
  });
});

describe("ten steps (Z12)", () => {
  it("stops after ten calls to the model, and answers the calls the tenth asked for", async () => {
    const find = readTool();
    const steps = Array.from({ length: MAX_CALLS }, (_, index) => asks(call("find_deals", {}, `c${index}`)));
    const { talk, sent } = conversation({ steps, tools: { find_deals: find } });
    talk.ask("Keep looking");
    await settled();
    expect(sent).toHaveLength(MAX_CALLS);
    expect(find.run).toHaveBeenCalledTimes(MAX_CALLS - 1);
    expect(only(talk, "problem")).toMatchObject([{ message: TEN_STEPS, retry: false }]);
    expect(talk.snapshot().working).toBe(false);

    talk.ask("Just the first one, then");
    await settled();
    const history = sent.at(-1)!;
    expect(history.at(-2)).toEqual({ role: "tool", tool_call_id: "c9", content: NOT_RUN });
  });
});

describe("Stop (Z3)", () => {
  it("drops a reply that comes back after Stop, and aborts the request", async () => {
    const pending = later<Step>();
    const { talk, signals } = conversation({ steps: [pending.promise] });
    talk.ask("How many deals?");
    talk.stop();
    expect(signals[0]?.aborted).toBe(true);
    expect(talk.snapshot().working).toBe(false);
    pending.resolve(says("Four."));
    await settled();
    expect(only(talk, "answer")).toEqual([]);
  });

  it("cancels a waiting card, makes no change, and keeps the history valid for the next question", async () => {
    const move = changeTool();
    const { talk, sent } = conversation({
      steps: [asks(call("move_deal", {}, "c1"), call("move_deal", {}, "c2")), says("Sure.")],
      tools: { move_deal: move },
    });
    talk.ask("Move both");
    await settled();
    const card = waitingCard(talk);
    talk.stop();
    talk.press(card.id);
    await settled();
    expect(move.apply).not.toHaveBeenCalled();
    expect(only(talk, "card")[0]).toMatchObject({ state: "decided", outcome: CANCELLED });
    expect(only(talk, "tool")[0].outcome).toBe(CANCELLED);

    talk.ask("Never mind. What's in Proposal?");
    await settled();
    expect(sent[1].slice(1, 4)).toEqual([
      {
        role: "assistant",
        content: null,
        tool_calls: [expect.objectContaining({ id: "c1" }), expect.objectContaining({ id: "c2" })],
      },
      { role: "tool", tool_call_id: "c1", content: PERSON_STOPPED },
      { role: "tool", tool_call_id: "c2", content: PERSON_STOPPED },
    ]);
  });

  it("finishes a change already confirmed, and says how it went", async () => {
    const saving = later<unknown>();
    const move = changeTool({ apply: vi.fn(() => saving.promise) });
    const { talk, invalidate } = conversation({ steps: [asks(call("move_deal"))], tools: { move_deal: move } });
    talk.ask("Move it");
    await settled();
    talk.press(waitingCard(talk).id);
    talk.stop();
    saving.resolve({ id: 7 });
    await settled();
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(only(talk, "card")[0]).toMatchObject({ state: "decided", outcome: DONE });
  });

  it("tells the model on the next question that a change confirmed before Stop was made", async () => {
    const saving = later<unknown>();
    const move = changeTool({ apply: vi.fn(() => saving.promise) });
    const { talk, sent } = conversation({
      steps: [asks(call("move_deal", {}, "c1")), says("It's in Negotiation.")],
      tools: { move_deal: move },
    });
    talk.ask("Move it");
    await settled();
    talk.press(waitingCard(talk).id);
    talk.stop();
    saving.resolve({ id: 7, stage: "negotiation" });
    await settled();

    talk.ask("Did it move?");
    await settled();
    expect(sent[1]).toContainEqual({ role: "tool", tool_call_id: "c1", content: '{"id":7,"stage":"negotiation"}' });
    expect(sent[1].filter((message) => message.role === "tool")).toHaveLength(1);
  });
});

describe("problems (Z17)", () => {
  it("shows the backend's words and offers Try again, which sends the conversation as it was", async () => {
    const { talk, sent } = conversation({
      steps: [new ApiError("server", "The free models are busy. Try again in a minute."), says("Four.")],
    });
    talk.ask("How many deals?");
    await settled();
    expect(only(talk, "problem")).toMatchObject([
      { message: "The free models are busy. Try again in a minute.", retry: true },
    ]);
    talk.retry();
    await settled();
    expect(only(talk, "problem")).toEqual([]);
    expect(sent[1]).toEqual(sent[0]);
    expect(only(talk, "answer")[0].text).toBe("Four.");
  });

  it.each([
    "The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then restart Accountable.",
    "OpenRouter refused the key. Check OPENROUTER_API_KEY.",
    "That's too big to send.",
  ])("offers no Try again for %s", async (message) => {
    const { talk } = conversation({ steps: [new ApiError("server", message)] });
    talk.ask("How many deals?");
    await settled();
    expect(only(talk, "problem")[0].retry).toBe(false);
  });

  it("shows the conversation's own words when the backend refuses it", async () => {
    const refused = new ApiError("fields", "Check the form.", {
      messages: "A question can be up to 2,000 characters.",
    });
    const { talk } = conversation({ steps: [refused] });
    talk.ask("x".repeat(2001));
    await settled();
    expect(only(talk, "problem")).toMatchObject([
      { message: "A question can be up to 2,000 characters.", retry: false },
    ]);
  });
});

describe("the session (U5)", () => {
  it("shows nothing that comes back after the session ends, and runs no tool", async () => {
    const pending = later<Step>();
    const find = readTool();
    const { talk, endSession } = conversation({ steps: [pending.promise], tools: { find_deals: find } });
    talk.ask("Find deals");
    endSession();
    pending.resolve(asks(call("find_deals")));
    await settled();
    expect(find.run).not.toHaveBeenCalled();
    expect(only(talk, "tool")).toEqual([]);
    expect(talk.ask("Again")).toBe(false);
  });

  it("makes no change from a card pressed after the session ends", async () => {
    const move = changeTool();
    const { talk, endSession } = conversation({ steps: [asks(call("move_deal"))], tools: { move_deal: move } });
    talk.ask("Move it");
    await settled();
    const card = waitingCard(talk);
    endSession();
    talk.press(card.id);
    await settled();
    expect(move.apply).not.toHaveBeenCalled();
  });
});

describe("New conversation", () => {
  it("clears the lines and the history, and drops what's on its way", async () => {
    const pending = later<Step>();
    const { talk, sent } = conversation({ steps: [pending.promise, says("Hello.")] });
    talk.ask("How many deals?");
    talk.clear();
    pending.resolve(says("Four."));
    await settled();
    expect(lines(talk)).toEqual([]);
    talk.ask("Hi");
    await settled();
    expect(sent[1]).toEqual([{ role: "user", content: "Hi" }]);
  });
});
