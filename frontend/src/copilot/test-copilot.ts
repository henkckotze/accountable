// The tests' stand-in for POST /copilot/turn: the model's replies, scripted step by step.

import type { Message, Step, ToolCall } from "./queries";

let calls = 0;

/** A tool the model asks for, with an id of its own unless one is given. */
export function call(name: string, args: Record<string, unknown> = {}, id?: string): ToolCall {
  calls += 1;
  return { id: id ?? `call-${calls}`, name, arguments: args };
}

/** A reply with text alone, which ends the question. */
export function says(text: string): Step {
  return { text, tool_calls: [] };
}

/** A reply asking for tools, with text or none. */
export function asks(...toolCalls: ToolCall[]): Step {
  return { text: null, tool_calls: toolCalls };
}

/** A problem the backend gives under detail, with its status. */
export type Problem = { status: number; detail: string };

/**
 * A mockApi route for POST /copilot/turn that answers each step in turn, and the conversations it was
 * sent, newest last. Past the script, it says "That's all."
 */
export function scriptedTurns(...steps: (Step | Problem)[]) {
  const sent: Message[][] = [];
  const handler = (body: unknown) => {
    sent.push((body as { messages: Message[] }).messages);
    const next = steps.shift() ?? says("That's all.");
    return "status" in next ? { status: next.status, body: { detail: next.detail } } : { body: next };
  };
  return { handler, sent };
}
