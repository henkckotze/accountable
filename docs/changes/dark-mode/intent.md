# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice. The choice is kept in the browser's storage and read before the first paint, so the page never flashes light first. Chrome and Edge each keep their own choice, and the backend doesn't change.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Dark mode uses the brand's dark surfaces: page `#04232E`, black panels and cards. Where the brand says nothing, the plan picks the colors. It follows the brand's rule of lightening colors on dark backgrounds, and each color keeps its meaning. For example, the Negotiation stage gets a lighter Midnight so it stays visible, and Lost gets a dimmer grey so it stays quiet. The user judges the result from the screenshots.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
4. A one-off pixel comparison shows that light mode hasn't changed. Every section is screenshotted in light mode on main and on this branch, with the toggle area masked out, and the two sets match pixel for pixel. The result is saved in docs/changes/dark-mode/.
