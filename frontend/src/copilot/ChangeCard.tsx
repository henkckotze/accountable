import { Fragment, useEffect, useRef } from "react";

import type { Line } from "./conversation";

type CardLine = Extract<Line, { kind: "card" }>;

type Props = { line: CardLine; onPress(): void; onCancel(): void };

/**
 * A change the Copilot asks to make, in the app's words, with the change's own button and Cancel
 * (Z10). Focus starts on Cancel, so a stray Enter never confirms it, and the button goes off as it's
 * pressed, so a second press makes no second change (F10). Once decided, a line says how it went.
 */
export function ChangeCard({ line, onPress, onCancel }: Props) {
  const { card, state, outcome } = line;
  const cancel = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);

  useEffect(() => {
    if (state === "waiting") cancel.current?.focus();
  }, [state]);

  function press() {
    if (pressed.current) return;
    pressed.current = true;
    onPress();
  }

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-card bg-page p-3.5">
      <p>{card.sentence}</p>
      {card.details.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {card.details.map(({ label, value, figure }) => (
            <Fragment key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className={`min-w-0 break-words ${figure ? "num" : ""}`}>{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      {card.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {state === "decided" ? (
        <p className="font-semibold">{outcome}</p>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" disabled={state === "pressed"} onClick={press}>
            {card.button}
          </button>
          <button
            ref={cancel}
            type="button"
            className="btn bg-panel text-ink"
            disabled={state === "pressed"}
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
