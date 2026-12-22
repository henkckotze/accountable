import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { mockApi, renderApp, startSignedIn, user } from "../test-utils";
import { useCopilot } from "./Copilot";

const NO_KEY = "The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then restart Accountable.";

/** The button and the panel, as the shell places them. */
function Harness() {
  const { button, panel } = useCopilot();
  return (
    <>
      <header>{button}</header>
      {panel}
    </>
  );
}

function theButton() {
  return screen.getByRole("button", { name: "Copilot" });
}

let calls: ReturnType<typeof mockApi>;

beforeEach(() => {
  startSignedIn();
  calls = mockApi({ "GET /copilot": { ready: true, model: "openrouter/free", problem: null } });
});

describe("the Copilot button", () => {
  it("says whether the panel is open, and points to it (Z20)", async () => {
    renderApp(<Harness />);
    expect(theButton().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();

    await user().click(theButton());
    const panel = screen.getByRole("region", { name: "Copilot" });
    expect(theButton().getAttribute("aria-expanded")).toBe("true");
    expect(theButton().getAttribute("aria-controls")).toBe(panel.id);
    expect(theButton().className).toContain("bg-sea-green");

    await user().click(theButton());
    expect(theButton().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();
  });

  it("asks whether the Copilot is set up only once the panel opens", async () => {
    renderApp(<Harness />);
    expect(calls).toEqual([]);
    await user().click(theButton());
    await screen.findByText(/Ask about your records/);
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual(["GET /copilot"]);
  });

  it("puts focus in the box as the panel opens, and back on the button with Escape or Close (Z20)", async () => {
    renderApp(<Harness />);
    await user().click(theButton());
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Ask the Copilot" }));

    await user().keyboard("{Escape}");
    expect(document.activeElement).toBe(theButton());
    expect(theButton().getAttribute("aria-expanded")).toBe("false");

    await user().click(theButton());
    await user().click(screen.getByRole("button", { name: "Close Copilot" }));
    expect(document.activeElement).toBe(theButton());
  });

  it("keeps a half-typed question while the panel is closed", async () => {
    renderApp(<Harness />);
    await user().click(theButton());
    await user().type(screen.getByRole("textbox", { name: "Ask the Copilot" }), "Which deals");
    await user().keyboard("{Escape}");
    await user().click(theButton());
    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Ask the Copilot" }).value).toBe("Which deals");
  });

  it("says the key is missing as the panel opens, with the box off (Z18)", async () => {
    mockApi({ "GET /copilot": { ready: false, model: "openrouter/free", problem: NO_KEY } });
    renderApp(<Harness />);
    await user().click(theButton());
    expect(await screen.findByText(NO_KEY)).toBeTruthy();
    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Ask the Copilot" }).disabled).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close Copilot" }));
  });
});
