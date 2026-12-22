import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { user } from "../test-utils";
import { PAYMENT_STAYS, POSTS_TO_THE_BOOKS, type Card } from "./cards";
import { ChangeCard } from "./ChangeCard";
import type { Line } from "./conversation";

const PAYMENT: Card = {
  sentence: "Record a payment of $500.00 on INV-0042?",
  details: [
    { label: "Amount", value: "$500.00", figure: true },
    { label: "Date", value: "Oct 31, 2026", figure: true },
    { label: "Method", value: "Bank transfer" },
  ],
  notes: [PAYMENT_STAYS, POSTS_TO_THE_BOOKS],
  button: "Record payment",
};

type CardLine = Extract<Line, { kind: "card" }>;

function show(change: Partial<CardLine> = {}) {
  const onPress = vi.fn();
  const onCancel = vi.fn();
  const line: CardLine = {
    kind: "card",
    id: 1,
    toolLine: 0,
    card: PAYMENT,
    state: "waiting",
    outcome: null,
    ...change,
  };
  const { rerender } = render(<ChangeCard line={line} onPress={onPress} onCancel={onCancel} />);
  return {
    onPress,
    onCancel,
    decide: (outcome: string) =>
      rerender(<ChangeCard line={{ ...line, state: "decided", outcome }} onPress={onPress} onCancel={onCancel} />),
  };
}

describe("a change card", () => {
  it("says what will change in the app's words, with money and dates in JetBrains Mono", () => {
    show();
    expect(screen.getByText("Record a payment of $500.00 on INV-0042?")).toBeTruthy();
    expect(screen.getByText("$500.00").className).toContain("num");
    expect(screen.getByText("Oct 31, 2026").className).toContain("num");
    expect(screen.getByText("Bank transfer").className).not.toContain("num");
    expect(screen.getByText(PAYMENT_STAYS)).toBeTruthy();
    expect(screen.getByText(POSTS_TO_THE_BOOKS)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Record payment" }).className).toContain("btn-primary");
  });

  it("puts focus on Cancel, so a stray Enter changes nothing (Z20)", async () => {
    const { onPress, onCancel } = show();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    await user().keyboard("{Enter}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("makes the change once, however quickly its button is pressed (F10)", async () => {
    const { onPress } = show();
    const button = screen.getByRole("button", { name: "Record payment" });
    await user().dblClick(button);
    await user().click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("turns both buttons off while the change is saving", () => {
    show({ state: "pressed" });
    expect(screen.getByRole("button", { name: "Record payment" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveProperty("disabled", true);
  });

  it("drops its buttons once decided, and says how it went", () => {
    const { decide } = show();
    decide("Done");
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.getByText("Done")).toBeTruthy();
  });
});
