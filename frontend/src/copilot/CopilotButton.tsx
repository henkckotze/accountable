import { BotMessageSquare } from "lucide-react";
import type { Ref } from "react";

type Props = { open: boolean; panelId: string; onToggle(): void; ref?: Ref<HTMLButtonElement> };

/** The top bar's Copilot button, in the page color, or Sea Green while its panel is open, as the current section is (Z1, Z20). */
export function CopilotButton({ open, panelId, onToggle, ref }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Copilot"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className={`inline-flex size-8 flex-none items-center justify-center rounded-full ${
        open ? "bg-sea-green text-midnight" : "bg-page text-ink"
      }`}
    >
      <BotMessageSquare size={16} aria-hidden="true" />
    </button>
  );
}
