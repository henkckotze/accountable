import { useQuery } from "@tanstack/react-query";

import { api } from "../lib/api";

/** A tool the model asked for, with its arguments already read from JSON. */
export type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };

/** One message of the conversation, as POST /copilot/turn takes it. */
export type Message =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** The model's next step: an answer, tools to run, or both. */
export type Step = { text: string | null; tool_calls: ToolCall[] };

/** Whether the Copilot can be used, and if not, why, in Z18's words. Never the key. */
export type CopilotSetup = { ready: boolean; model: string; problem: string | null };

/** Read once the panel first opens, so a page that never opens it never asks. */
export function useCopilotReady(open: boolean) {
  return useQuery({ queryKey: ["copilot"], queryFn: () => api<CopilotSetup>("/copilot"), enabled: open });
}

/** Sends the whole conversation, since the backend keeps none of it, and gives the model's next step (Z2). */
export function takeTurn(messages: Message[], signal?: AbortSignal): Promise<Step> {
  return api<Step>("/copilot/turn", { method: "POST", body: { messages }, signal });
}
