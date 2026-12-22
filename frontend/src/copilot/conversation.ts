// The Copilot's loop, with no React in it (Z2, Z3, Z10, Z12, Z17). It sends the whole conversation,
// shows a line for each tool the model asks for, runs reads at once and changes behind their cards,
// one at a time and in order, and sends the results back until the model answers with text alone or
// ten calls have been made. Before anything shows or runs, it checks that the question is still the
// one being worked on and that the session it began in is still going, as useNotify does (U5).

import { ApiError } from "../lib/api";
import { Refusal, type Card } from "./cards";
import type { Message, Step, ToolCall } from "./queries";
import type { ChangeTool, ReadTool, Tool } from "./tools";

export const MAX_CALLS = 10;

export const TEN_STEPS = "The Copilot stopped after 10 steps. Ask again, a little more narrowly.";
export const DONE = "Done";
export const CANCELLED = "Cancelled";

/** What the model is told, as each tool's result, when a change didn't run. */
export const PERSON_CANCELLED = "The person cancelled this change.";
export const PERSON_STOPPED = "The person stopped the question before this finished.";
export const NOT_RUN = "Not run: the Copilot stopped after 10 steps.";

// Problems where trying again can't help: the settings have to change, or the conversation is too long.
const NO_TRY_AGAIN = [
  "The Copilot needs an OpenRouter key",
  "The Copilot isn't set up yet",
  "OPENROUTER_MODEL names a model that searches the web",
  "OpenRouter refused the key",
  "The key has no credit left",
  "That's too big to send.",
];

export type Line =
  | { kind: "question"; id: number; text: string }
  | { kind: "answer"; id: number; text: string }
  | { kind: "tool"; id: number; label: string; change: boolean; outcome: string | null }
  | {
      kind: "card";
      id: number;
      toolLine: number;
      card: Card;
      /** Waiting for its button or Cancel, pressed and saving, or decided with its outcome. */
      state: "waiting" | "pressed" | "decided";
      outcome: string | null;
    }
  | { kind: "problem"; id: number; message: string; retry: boolean };

export type State = { lines: Line[]; working: boolean };

/** A line before it has its id, of whichever kind. */
type WithoutId<Each> = Each extends unknown ? Omit<Each, "id"> : never;
type NewLine = WithoutId<Line>;

export type Dependencies = {
  takeTurn(messages: Message[], signal?: AbortSignal): Promise<Step>;
  toolNamed(name: string): Tool | undefined;
  /** Reads everything again, as after any save in the app (Z13). */
  invalidate(): void;
  currentSession(): unknown;
};

const EMPTY: State = { lines: [], working: false };

function problemFor(error: unknown): { message: string; retry: boolean } {
  if (error instanceof ApiError && error.kind === "fields") {
    return { message: error.fields.messages ?? error.message, retry: false };
  }
  const message = error instanceof ApiError ? error.message : "Something went wrong.";
  return { message, retry: !NO_TRY_AGAIN.some((start) => message.startsWith(start)) };
}

/** What the model is told when a tool was refused: the app's own words, and its fields' words if it gave them. */
function refusalFor(error: unknown): { message: string; content: string } {
  const message = error instanceof ApiError || error instanceof Refusal ? error.message : "Something went wrong.";
  const fields = error instanceof ApiError && Object.keys(error.fields).length > 0 ? { fields: error.fields } : {};
  return { message, content: JSON.stringify({ refused: message, ...fields }) };
}

/** The calls of the last answer that have no result yet. */
function unanswered(history: Message[]): ToolCall[] {
  const answered = new Set<string>();
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index];
    if (message.role === "tool") answered.add(message.tool_call_id);
    else if (message.role === "assistant") return message.tool_calls.filter((call) => !answered.has(call.id));
    else return [];
  }
  return [];
}

export class Conversation {
  private state: State = EMPTY;
  private readonly listeners = new Set<() => void>();
  private history: Message[] = [];
  /** Bumped by each question, Stop and New conversation, so a late reply finds itself stale. */
  private turn = 0;
  private controller: AbortController | null = null;
  private readonly decisions = new Map<number, (pressed: boolean) => void>();
  private lastId = 0;
  private readonly session: unknown;

  constructor(private readonly deps: Dependencies) {
    this.session = deps.currentSession();
  }

  snapshot = (): State => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Sends a question, unless one is being worked on. Says whether it was sent. */
  ask(text: string): boolean {
    if (this.state.working || !text.trim() || !this.isGoing()) return false;
    this.history.push({ role: "user", content: text });
    this.add({ kind: "question", text });
    void this.run(this.beginTurn());
    return true;
  }

  /** Sends the conversation again after a problem, as it was. */
  retry() {
    if (this.state.working || !this.isGoing()) return;
    this.update((lines) => lines.filter((line) => line.kind !== "problem"));
    void this.run(this.beginTurn());
  }

  /** Drops the question being worked on: anything that comes back for it is ignored, and no change it asked for is made (Z3). */
  stop() {
    if (this.state.working) this.endTurn();
  }

  /** New conversation. */
  clear() {
    this.endTurn();
    this.history = [];
    this.set({ lines: [], working: false });
  }

  /** The card's own button. It goes off as it's pressed, so the change happens once (F10). */
  press(cardId: number) {
    this.decide(cardId, true);
  }

  cancel(cardId: number) {
    this.decide(cardId, false);
  }

  private decide(cardId: number, pressed: boolean) {
    const resolve = this.decisions.get(cardId);
    if (!resolve || !this.isGoing()) return;
    this.decisions.delete(cardId);
    if (pressed) this.changeLine(cardId, { state: "pressed" });
    resolve(pressed);
  }

  private async run(turn: number) {
    for (let calls = 1; calls <= MAX_CALLS; calls += 1) {
      const step = await this.nextStep(turn);
      if (step === null) return;
      this.history.push({ role: "assistant", content: step.text, tool_calls: step.tool_calls });
      if (step.text) this.add({ kind: "answer", text: step.text });
      if (step.tool_calls.length === 0) return this.finish();
      if (calls === MAX_CALLS) {
        this.answerTheRest(NOT_RUN);
        this.add({ kind: "problem", message: TEN_STEPS, retry: false });
        return this.finish();
      }
      for (const call of step.tool_calls) {
        const content = await this.runTool(call, turn);
        if (!this.isCurrent(turn)) return;
        this.history.push({ role: "tool", tool_call_id: call.id, content });
      }
    }
  }

  private async nextStep(turn: number): Promise<Step | null> {
    try {
      const step = await this.deps.takeTurn([...this.history], this.signal());
      return this.isCurrent(turn) ? step : null;
    } catch (error) {
      if (this.isCurrent(turn)) {
        this.add({ kind: "problem", ...problemFor(error) });
        this.finish();
      }
      return null;
    }
  }

  private async runTool(call: ToolCall, turn: number): Promise<string> {
    const tool = this.deps.toolNamed(call.name);
    const line = this.add({
      kind: "tool",
      label: tool?.label ?? call.name,
      change: tool?.kind === "change",
      outcome: null,
    });
    if (!tool) return this.refuse(line, new Refusal("There's no such tool."));
    return tool.kind === "read" ? this.runRead(tool, call, line, turn) : this.runChange(tool, call, line, turn);
  }

  private async runRead(tool: ReadTool, call: ToolCall, line: number, turn: number): Promise<string> {
    try {
      const { reply, found } = await tool.run(call.arguments, this.signal());
      if (!this.isCurrent(turn)) return "";
      this.changeLine(line, { outcome: found === undefined ? DONE : `${found} found` });
      return JSON.stringify(reply);
    } catch (error) {
      return this.isCurrent(turn) ? this.refuse(line, error) : "";
    }
  }

  private async runChange(tool: ChangeTool, call: ToolCall, line: number, turn: number): Promise<string> {
    let card: Card;
    try {
      card = await tool.card(call.arguments);
    } catch (error) {
      return this.isCurrent(turn) ? this.refuse(line, error) : "";
    }
    if (!this.isCurrent(turn)) return "";
    const cardLine = this.add({ kind: "card", toolLine: line, card, state: "waiting", outcome: null });
    const pressed = await new Promise<boolean>((resolve) => this.decisions.set(cardLine, resolve));
    if (pressed) {
      const content = await this.save(tool, call, cardLine, line);
      // Stop told the model this call didn't finish, but a confirmed change carries on, so it's told how it went.
      if (!this.isCurrent(turn)) this.correctResult(call.id, content);
      return content;
    }
    if (!this.isCurrent(turn)) return "";
    this.settle(cardLine, line, CANCELLED);
    return PERSON_CANCELLED;
  }

  /**
   * Makes a change once its button is pressed. A change already confirmed stays made, even after
   * Stop, so its card still says how it went while the session lasts (Z3).
   */
  private async save(tool: ChangeTool, call: ToolCall, cardLine: number, line: number): Promise<string> {
    try {
      const reply = await tool.apply(call.arguments);
      this.deps.invalidate();
      if (this.isGoing()) this.settle(cardLine, line, DONE);
      return JSON.stringify(reply ?? { done: true });
    } catch (error) {
      const { message, content } = refusalFor(error);
      if (this.isGoing()) this.settle(cardLine, line, message);
      return content;
    }
  }

  private refuse(line: number, error: unknown): string {
    const { message, content } = refusalFor(error);
    this.changeLine(line, { outcome: message });
    return content;
  }

  private settle(cardLine: number, toolLine: number, outcome: string) {
    this.changeLine(cardLine, { state: "decided", outcome });
    this.changeLine(toolLine, { outcome });
  }

  private beginTurn(): number {
    this.turn += 1;
    this.controller = new AbortController();
    this.set({ ...this.state, working: true });
    return this.turn;
  }

  private finish() {
    this.controller = null;
    this.set({ ...this.state, working: false });
  }

  /** Stops whatever is under way: its request is aborted, a waiting card is cancelled, and the model will be told. */
  private endTurn() {
    this.turn += 1;
    this.controller?.abort();
    this.controller = null;
    this.decisions.clear();
    this.answerTheRest(PERSON_STOPPED);
    const saving = new Set(
      this.state.lines.flatMap((line) => (line.kind === "card" && line.state === "pressed" ? [line.toolLine] : [])),
    );
    this.update((lines) =>
      lines.map((line) => {
        if (line.kind === "card" && line.state === "waiting") return { ...line, state: "decided", outcome: CANCELLED };
        if (line.kind === "tool" && line.outcome === null && !saving.has(line.id))
          return { ...line, outcome: CANCELLED };
        return line;
      }),
    );
    this.set({ ...this.state, working: false });
  }

  /** Puts the real result in place of the one Stop gave a call, if the conversation still holds it. */
  private correctResult(callId: string, content: string) {
    this.history = this.history.map((message) =>
      message.role === "tool" && message.tool_call_id === callId ? { ...message, content } : message,
    );
  }

  /** Gives each call still waiting a result, so the next question sends a conversation the model could have had. */
  private answerTheRest(content: string) {
    for (const call of unanswered(this.history)) this.history.push({ role: "tool", tool_call_id: call.id, content });
  }

  private signal(): AbortSignal | undefined {
    return this.controller?.signal;
  }

  private isGoing() {
    return this.deps.currentSession() === this.session;
  }

  private isCurrent(turn: number) {
    return turn === this.turn && this.isGoing();
  }

  private add(line: NewLine): number {
    this.lastId += 1;
    const id = this.lastId;
    this.update((lines) => [...lines, { ...line, id } as Line]);
    return id;
  }

  private changeLine(id: number, change: Partial<Line>) {
    this.update((lines) => lines.map((line) => (line.id === id ? ({ ...line, ...change } as Line) : line)));
  }

  private update(change: (lines: Line[]) => Line[]) {
    this.set({ ...this.state, lines: change(this.state.lines) });
  }

  private set(next: State) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}
