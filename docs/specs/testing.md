# Spec: Testing

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

The tests use a database of their own in a temporary folder, and their own ports (8100 and 5180), so running them never touches the user's data or a running app. They never reach Supabase either, with or without the Supabase settings in `.env`: they run on SQLite, and the end-to-end tests sign in through the stand-in for Supabase Auth ([Commands](tooling.md#commands)). The end-to-end tests pin "today" both in the backend (`ACCOUNTABLE_TODAY`) and in the browser (Playwright's clock), so dates don't depend on the day the tests run. Every unit test runs in under a second on the developer's computer.

- **Backend (pytest):**
  - every stage-change rule, including moving out of Won or Lost, a probability set by hand, a close date sent with the stage, and a deal created at Won;
  - the delete rules, including the blocked contact;
  - the order of each timeline and what it contains, including an activity logged right after a stage change;
  - overdue and due-soon follow-ups at the edges (today, day 7 and day 8);
  - each dashboard figure against data built by hand;
  - board positions after moves within and between columns;
  - validation errors;
  - requests addressed to another host being refused, the Render address being allowed, and `/api/health` answering on any address;
  - every route under `/api` except `/api/health` refusing a request with no token, an expired token, a token signed by another key and a token for another project. The test walks every route the app has, so a new route can't be left open;
  - the person coming from the token: a request that sends `created_by` or `updated_by` changes nothing, a new person is added to `users`, and a changed email address is kept up to date;
  - who added and changed a record: adding, editing, moving a deal, marking a follow-up done, and a win that makes a contact a customer, while renumbered positions and cleared links leave it alone;
  - setting a name through `/me`, including an empty name and one of 200 characters, with every role;
  - roles: every route walked for each role, so each route that changes a record refuses Read only with 403 and changes nothing, each `/users` route refuses Read and write and Read only, and every route refuses a deleted person. A route that declares no role is refused;
  - who gets which role: a new person with a `pending_users` entry takes its role, matched by email address in any case, and the entry goes; a new person without one is Read only; adding a deleted person's email address gives them access back;
  - keeping an admin: an admin can't delete themselves or change their own role while they're the only admin, and can once there's another admin;
  - adding a user: a missing or invalid email address, and one that's already a user;
  - the migration that adds roles making the people already in `users` admins and giving the teammates their fixed roles;
  - search: part of a name in any case, accented letters, `%` and `_`, the counts and the first 5 of each kind, their order, and an empty search;
  - today's date from `X-Today`, a day ahead of the server's date and a day behind it: late deals, overdue follow-ups, the close date Won sets and the dashboard's months follow it. `ACCOUNTABLE_TODAY` comes first, and a missing or invalid `X-Today` uses the server's date;
  - the backend refusing to start in test mode, or with the stand-in on, when `DATABASE_URL` is set;
  - the stand-in signing in each teammate and refusing a wrong password and anyone else;
  - the built app: an address outside `/api` gets `index.html`;
  - the sample data following every rule;
  - `npm run seed` with "no" (nothing changes) and with "yes" (the sample data is back, and the people who signed in are kept).
- **Frontend (Vitest):**
  - the date, money and percentage formats; expected revenue and totals; lateness; board moves, including two saving at once; table search and sort; phone links; and the form rules, such as the stage filling in the probability, the main contact filling in the organization and the industry suggestions;
  - the stored theme, which is Light unless `dark` or `system` is stored and the storage can be read, and System following the device's setting and its changes;
  - initials, and a person shown by name or, until they set one, by email address;
  - every API request carrying the token and `X-Today`, a 401 showing the sign-in screen, and signing out emptying the cache;
  - the sign-in screen's messages;
  - the search list: its groups and counts, "Show all", no matches, and the arrow keys, Enter and Esc;
  - the "Added by" line, with and without a change;
  - which controls each role sees, and a 403 for a role reloading the role, and one for a deleted person showing the sign-in screen with its message;
  - the contrast of each dark-mode text colour on black, the page and Midnight, read from the tokens in `index.css`;
  - that no frontend file other than `index.css` and the tests holds a colour value or a `dark:` class.
- **Launcher (Node's test runner):** the command that opens the browser on each system, when the packages need installing, the port settings, and the port-in-use message. The settings each command needs from `.env`, and the message when one is missing. `npm run dev` and `npm run seed` never passing `DATABASE_URL` on, `npm start` asking before it updates the team's database, and the test runner taking the Supabase settings out of the environment. The same runner tests Claude Code's hooks: the `.env` guard, the check when Claude stops, and the reviewer's read-only shell, with the commands it lets through and those it refuses.
- **End to end (Playwright with the installed Google Chrome):** tests that work through the screens as a user would. Each one signs in first, as a made-up teammate, through the stand-in.
  - signed out, every address showing the sign-in screen and opening once signed in; a wrong password; and signing out, in this tab and another;
  - add, search, sort, page, edit and delete each record, then reload and check the result;
  - the three delete rules;
  - the status filter and the record pages;
  - dragging cards between columns and within a column, with the mouse and the keyboard, checking the figures before and after a reload;
  - Won and Lost;
  - logging activities and follow-ups, and seeing them in the timelines and on the dashboard;
  - the dashboard figures after a win and after a new follow-up;
  - the top bar's search finding an organization, a contact and a deal by part of a name, in any case, and opening each one;
  - setting a name in the menu, and seeing the initials and the "Added by" lines change; a teammate with no name shown by email address;
  - who added and changed a record, with one teammate adding it and another changing it;
  - the theme: the app opens in Light, Dark in the menu switches it and is kept after a reload, System follows the device's setting as Playwright sets it, and Light is kept too;
  - roles: Maya, an Admin, sees the Users link, adds a user, changes Sam's role and back, and can't delete herself; Sam, Read and write, edits a record and moves a deal, has no Users link, and is taken to the dashboard from `/admin/users`; Priya, Read only, sees every page with no New, Edit, Delete or Log activity, can't drag a card and can still set her name; after Maya deletes Jordan, Jordan's next request shows the sign-in screen with "You no longer have access to Accountable."

  Every test fails on an error or warning in the browser's console, an uncaught error in the page, or any request that leaves the computer.
- **Speed:** the checks in [Speed](speed.md), run against the large data set.
- **The walkthrough:** passing tests don't replace using the app. Someone uses it in Chrome the way a salesperson would, through every section and action a change touches, in light mode and in dark mode, with the console open. For a change to sign-in, the database or the deploy, they do it twice: with `npm run dev`, signed in through Supabase Auth, and with `npm start`, against the team's database on Supabase. They check each screen by eye against the mockup and the brand, and the console shows no errors.
- **The live database:** the tests run on SQLite only, so whatever could differ on Postgres is checked by hand. After `npm start` has run against the team's database, and again after a deploy, the agent checks it through the Supabase MCP server, which only reads: the tables are at the latest migration, row-level security is on for every table, the sample data is there, the people who signed in are in `users`, and a search in the app gives the same results as with `npm run dev`.
