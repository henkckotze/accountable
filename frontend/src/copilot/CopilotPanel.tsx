import { ArrowUp, Info, Pencil, Search, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { ChangeCard } from "./ChangeCard";
import type { Conversation, Line } from "./conversation";
import type { CopilotSetup } from "./queries";

export const INTRODUCTION =
  "Ask about your records, or ask for a change. Nothing changes until you confirm it. What you ask, and the records the Copilot reads to answer, are sent to OpenRouter.";

/** The most a question can be, as the backend allows (Z3). */
export const QUESTION_LIMIT = 2000;

/** Six lines of the box's 20px type, with its 9px padding above and below, before it scrolls. */
const BOX_MOST_HEIGHT = 6 * 20 + 2 * 9;

type Props = {
  id: string;
  open: boolean;
  conversation: Conversation;
  setup: CopilotSetup | undefined;
  onClose(): void;
};

/**
 * The Copilot's panel, floating over the page's right side, under the top bar (Z1). It's a labeled
 * region, not a dialog, so the page beside it stays usable (Z20). It stays in the page while closed,
 * hidden, so a half-typed question is still there when it opens again.
 */
export function CopilotPanel({ id, open, conversation, setup, onClose }: Props) {
  const { lines, working } = useSyncExternalStore(conversation.subscribe, conversation.snapshot);
  const [question, setQuestion] = useState("");
  const heading = useId();
  const panel = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const notSetUp = setup?.ready === false;

  // Opening puts focus in the box, or on Close while the box is off (Z20).
  useEffect(() => {
    if (!open) return;
    (notSetUp ? close : box).current?.focus();
  }, [open, notSetUp]);

  // Escape closes the panel from anywhere inside it (Z20), while the page beside it keeps its own keys.
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && panel.current?.contains(event.target as Node)) onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  // Once the question is done, focus goes back to the box if it was left in the panel or nowhere,
  // such as on a card's button that has gone. Focus out on the page stays where it is.
  useEffect(() => {
    if (working || !open || notSetUp) return;
    const focused = document.activeElement;
    if (focused === document.body || (focused && panel.current?.contains(focused))) box.current?.focus();
  }, [working, open, notSetUp]);

  // The newest line, at the bottom, stays in view as it arrives.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines, working]);

  // The box grows to six lines and then scrolls. A hidden box measures 0, so it's measured once shown.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || !open) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, BOX_MOST_HEIGHT)}px`;
  }, [question, open]);

  function send() {
    if (conversation.ask(question)) setQuestion("");
  }

  return (
    <section
      ref={panel}
      id={id}
      aria-labelledby={heading}
      hidden={!open}
      className="fixed top-20 right-5 bottom-5 z-30 flex w-[400px] flex-col rounded-panel bg-raised shadow-(--shadow-popover)"
    >
      <div className="flex flex-none items-center gap-2 pt-4 pr-3.5 pb-3 pl-5">
        <h2 id={heading} className="mr-auto text-base leading-6 font-semibold">
          Copilot
        </h2>
        <button type="button" className="btn btn-secondary" onClick={() => conversation.clear()}>
          New conversation
        </button>
        <button ref={close} type="button" className="icon-btn" aria-label="Close Copilot" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div
        ref={scroller}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pt-1 pb-3"
      >
        {lines.length === 0 &&
          (notSetUp ? (
            <p className="flex items-start gap-2">
              <Info size={16} aria-hidden="true" className="mt-0.5 flex-none text-cerulean" />
              {setup.problem}
            </p>
          ) : (
            <p className="text-muted">{INTRODUCTION}</p>
          ))}
        {lines.map((line) => (
          <LineShown key={line.id} line={line} conversation={conversation} />
        ))}
      </div>
      <form
        className="flex flex-none flex-col gap-2 px-5 pt-2 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {working && <p className="text-[13px] leading-[18px] text-muted">Working…</p>}
        <div className="flex items-end gap-2">
          <textarea
            ref={box}
            rows={1}
            aria-label="Ask the Copilot"
            placeholder="Ask the Copilot"
            maxLength={QUESTION_LIMIT}
            disabled={notSetUp}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              send();
            }}
            className="input min-w-0 flex-1 resize-none overflow-y-auto disabled:opacity-60"
          />
          {working ? (
            <button type="button" className="btn btn-secondary h-[38px] flex-none" onClick={() => conversation.stop()}>
              Stop
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send"
              disabled={notSetUp}
              className="btn btn-primary size-[38px] flex-none px-0"
            >
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/** One line of the conversation. Every answer is plain text, so nothing in one is read as markup (Z4). */
function LineShown({ line, conversation }: { line: Line; conversation: Conversation }) {
  switch (line.kind) {
    case "question":
      return (
        <p className="max-w-[85%] self-end rounded-card bg-page px-3 py-2 break-words whitespace-pre-wrap">
          {line.text}
        </p>
      );
    case "answer":
      return <p className="break-words whitespace-pre-wrap">{line.text}</p>;
    case "tool": {
      const Icon = line.change ? Pencil : Search;
      return (
        <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted">
          <Icon size={14} aria-hidden="true" className="mt-0.5 flex-none" />
          <span>{line.label}</span>
          {line.outcome !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="sr-only">, </span>
              <span>{line.outcome}</span>
            </>
          )}
        </p>
      );
    }
    case "card":
      return (
        <ChangeCard
          line={line}
          onPress={() => conversation.press(line.id)}
          onCancel={() => conversation.cancel(line.id)}
        />
      );
    case "problem":
      return (
        <div className="flex items-center gap-3 rounded-control bg-page px-3 py-2.5">
          <p className="min-w-0 flex-1">{line.message}</p>
          {line.retry && (
            <button
              type="button"
              className="btn h-8 flex-none bg-raised px-3 text-ink"
              onClick={() => conversation.retry()}
            >
              Try again
            </button>
          )}
        </div>
      );
  }
}
