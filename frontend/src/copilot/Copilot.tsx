import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { currentSession } from "../lib/session";
import { Conversation } from "./conversation";
import { CopilotButton } from "./CopilotButton";
import { CopilotPanel } from "./CopilotPanel";
import { takeTurn, useCopilotReady } from "./queries";
import { toolNamed } from "./tools";

/**
 * The Copilot's button and panel, which App.tsx hands the shell, and its conversation. AppShell
 * renders this under SignedIn's per-session cache, so signing out drops the conversation (Z2).
 */
export function useCopilot(): { button: ReactNode; panel: ReactNode } {
  const client = useQueryClient();
  const [conversation] = useState(
    () =>
      new Conversation({
        takeTurn,
        toolNamed,
        invalidate: () => void client.invalidateQueries(),
        currentSession,
      }),
  );
  // Leaving drops the question being worked on. Under StrictMode this also runs once on the first
  // mount, when nothing is being worked on, so it changes nothing then.
  useEffect(() => () => conversation.stop(), [conversation]);

  const [open, setOpen] = useState(false);
  const setup = useCopilotReady(open);
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  return {
    button: <CopilotButton ref={button} open={open} panelId={panelId} onToggle={() => setOpen((was) => !was)} />,
    panel: <CopilotPanel id={panelId} open={open} conversation={conversation} setup={setup.data} onClose={close} />,
  };
}
