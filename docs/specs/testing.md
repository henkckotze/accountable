# Spec: Testing

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

The tests use a database of their own in a temporary folder, and their own ports (8100 and 5180), so running them never touches the user's data or a running app. The end-to-end tests pin "today" both in the backend (`ACCOUNTABLE_TODAY`) and in the browser (Playwright's clock), so dates don't depend on the day the tests run.

- **Backend (pytest):**
  - every stage-change rule, including moving out of Won or Lost, a probability set by hand, a close date sent with the stage, and a deal created at Won;
  - the delete rules, including the blocked contact;
  - the order of each timeline and what it contains, including an activity logged right after a stage change;
  - overdue and due-soon follow-ups at the edges (today, day 7 and day 8);
  - each dashboard figure against data built by hand;
  - board positions after moves within and between columns;
  - validation errors;
  - requests addressed to another host being refused;
  - the sample data following every rule;
  - `npm run seed` with "no" (nothing changes) and with "yes" (the sample data is back).
- **Frontend (Vitest):**
  - the date, money and percentage formats; expected revenue and totals; lateness; board moves, including two saving at once; table search and sort; phone links; and the form rules, such as the stage filling in the probability, the main contact filling in the organization and the industry suggestions;
  - the stored mode, which is light unless `dark` is stored and the storage can be read;
  - the contrast of each dark-mode text colour on black, the page and Midnight, read from the tokens in `index.css`;
  - that no frontend file other than `index.css` and the tests holds a colour value or a `dark:` class.
- **Launcher (Node's test runner):** the command that opens the browser on each system, when the packages need installing, the port settings, and the port-in-use message. The same runner tests Claude Code's hooks: the `.env` guard, the check when Claude stops, and the reviewer's read-only shell, with the commands it lets through and those it refuses.
- **End to end (Playwright with the installed Google Chrome):** tests that work through the screens as a user would:
  - add, search, sort, page, edit and delete each record, then reload and check the result;
  - the three delete rules;
  - the status filter and the record pages;
  - dragging cards between columns and within a column, with the mouse and the keyboard, checking the figures before and after a reload;
  - Won and Lost;
  - logging activities and follow-ups, and seeing them in the timelines and on the dashboard;
  - the dashboard figures after a win and after a new follow-up;
  - dark mode: the app opens in light mode, the mode button switches it to dark, the choice is kept after a reload, and switching back to light is kept too.

  Every test fails on an error or warning in the browser's console, an uncaught error in the page, or any request that leaves the computer.
- **Speed:** the checks in [Speed](speed.md), run against the large data set.
- **The walkthrough:** passing tests don't replace using the app. Someone uses it in Chrome the way a salesperson would, through every section and action a change touches, in light mode and in dark mode, with the console open. They check each screen by eye against the mockup and the brand, and the console shows no errors.
