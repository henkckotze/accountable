# Light mode, compared with main

Success criterion 4: light mode looks exactly as it did before dark mode, apart from the mode button.

**Result: no change.** All 21 screens on this branch match main byte for byte, so every pixel is the same, on three runs in a row.

## The screens

The PNGs in this folder are the baselines, taken from main (`a56b886`), full page at 1440 x 900:

- The sections: `dashboard`, `organizations`, `contacts`, `contacts-leads` (the Leads filter), `deals`, `pipeline`.
- The records: `organization-page`, `contact-page`, `deal-page` (a late deal).
- Forms and dialogs: `deal-form`, `deal-form-picker` (Main contact picker open), `deal-form-calendar` (Close date calendar open), `delete-dialog`.
- Small states: `message` ("Deal updated"), `tooltip`, `row-hover`, `focused-button`.
- Loading: `loading-dashboard`, `loading-table`, `loading-record`, `loading-board`.

The deal form has no stage menu (its stage is a row of buttons), so the open picker stands in for a menu.

## How

`e2e/shots/light-mode.shots.ts`, run with `npx playwright test -c e2e/shots/shots.config.ts light-mode`.

- **The mode button** is hidden with `visibility: hidden` (`e2e/shots/hide-mode-button.css`). It keeps its place, so the top bar around it is still compared.
- **The same data and time on both sides:** each test starts from the sample data (the end-to-end fixture resets it), the browser's clock is stopped at 10:00 on the pinned day, and the backend runs with its clock stopped at the same moment (`e2e/shots/frozen_backend.py`), because the sample data's times are worked out from it.
- **Two comparisons per screen:** Playwright's `toHaveScreenshot` at 0 pixels and no colour tolerance, which gives a diff image when a screen differs, and a byte-for-byte check of the PNG. The second is there because `toHaveScreenshot` doesn't count pixels it takes for anti-aliasing, even at 0 pixels.
- **A steady picture:** each shot waits for every animation to end, and Chrome runs with the GPU and partial raster off and one raster thread. Without these, the corners of two fields came out one colour step different from one run to the next, on main as on the branch.
- **Main's side:** a copy of main (`git archive main`) with the screenshot files added. Its own screenshots matched these baselines byte for byte on three runs in a row before the branch was compared.
- **A check that the comparison works:** moving the page colour by one step (`#F0F4F5` to `#F0F4F6`) failed it, with 471,228 pixels changed.
