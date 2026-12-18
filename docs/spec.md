# Spec: Accountable

What Accountable is and does today: its requirements, its design and how it's built. It's built on the stack in `docs/TECH_STACK.md` and follows the brand skill (`.claude/skills/brand/`). The spec describes the whole product, so each change updates it to describe the product as it will be once that change is merged.

This file is the summary of the whole product. The detail lives in one file per area, in `docs/specs/`, listed in the [index](#index) below. Read this file first, then the area files a change touches. A change updates this file and each area file it affects, in the same change.

## The product

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

It has five sections, each with its own area file:

- **[Dashboard](specs/dashboard.md)**, the landing page: how sales are going at a glance.
- **[Organizations](specs/organizations.md)**: the companies we do business with.
- **[Contacts](specs/contacts.md)**: the people we deal with, including leads and customers.
- **[Deals](specs/deals.md)**: the potential sales.
- **[Pipeline](specs/pipeline.md)**: the deals as cards on a board, one column per stage.

It keeps four kinds of record: [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md) and [activities](specs/activities.md). It comes with [sample data](specs/sample-data.md), so every screen looks alive the first time it starts.

### Who uses it

One salesperson, who isn't technical, uses Accountable on their own computer every day. After a year or two they'll have hundreds of records: up to about 500 organizations, 2,000 contacts and 1,000 deals. No other systems are involved.

### How it runs

- It runs locally with one command, `npm run dev`, which works on Mac, Linux and Windows and opens the dashboard in the browser by itself ([Commands](specs/tooling.md#commands)).
- Node.js 24 or later and uv are installed once by hand. The first `npm run dev` downloads the app's packages and Python 3.12, which needs an internet connection. After that, the app needs no internet connection: its fonts and icons are bundled, and it never fetches anything from another host.
- It works in Chrome and Edge. Other browsers aren't supported.
- Every change is kept. It's still there after a browser refresh, and after the app is stopped and started again.
- One command, `npm run seed`, resets the data to the sample data, once the user types yes.
- It stays fast at the sizes above ([Speed](specs/speed.md)).
- **Today** is the date on the computer running Accountable. Late deals, overdue follow-ups, the close date set by Won and Lost, and the dashboard's months all use it.

### Not in the product

- Sign-in, user accounts, several people sharing the same data, or a record of who did what.
- Using it from anywhere but the computer it runs on.
- A layout for phones.
- Following the device's own light or dark setting. The app opens in light mode until the user switches to dark ([Dark mode](specs/visual-design.md#dark-mode)).
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Changing the pipeline stages.
- Importing or exporting data.
- Adding an organization or contact from inside another form. Pickers choose from records that already exist.
- Undo, except for marking a follow-up done.
- Keyboard shortcuts beyond the standard ones (Tab, Enter, Esc), Ctrl+Enter in Log activity, and the board's keyboard drag.

## Index

One file per area, in `docs/specs/`. A new area gets its own file and a row here. Comments in the code still cite the spec's old section numbers, such as "spec 5.8" or "spec 3, Timelines", and the last column says where each one is now.

| Area file | What it describes | Old sections |
|---|---|---|
| [dashboard.md](specs/dashboard.md) | The dashboard: its figure tiles, its panels and their arrangement | 5.3 |
| [organizations.md](specs/organizations.md) | The organization record, the Organizations list and the organization page | 2 (Organization), 5.4 |
| [contacts.md](specs/contacts.md) | The contact record, the Contacts list and the contact page | 2 (Contact), 5.5 |
| [deals.md](specs/deals.md) | The deal record, stages and probability, changing a deal's stage, creating a deal at Won or Lost, late deals, expected revenue, the Deals list and the deal page | 2 (Deal), 3 (Stages and probability, Changing a deal's stage, Creating a deal at Won or Lost, Late deals, Expected revenue), 5.6 |
| [pipeline.md](specs/pipeline.md) | The board: its header, columns and cards, dragging, and the messages after a move | 5.7 |
| [activities.md](specs/activities.md) | The activity record, the timeline entries the app records, follow-ups, timelines, Log activity and how entries look | 2 (Activity, Timeline entries recorded by the app), 3 (the follow-ups in Late deals and follow-ups, Timelines), 5.9 |
| [common.md](specs/common.md) | What every area shares: the fields every record has, deleting, formats, the layout and navigation, the three main tables, forms, and messages, loading and errors | 2 (the fields every record has), 3 (Deleting), 4, 5.1, 5.2, 5.8, 5.10 |
| [visual-design.md](specs/visual-design.md) | The mockup, fonts, colours, surfaces and shapes, charts, dark mode and writing | 6 |
| [architecture.md](specs/architecture.md) | The repo's layout, the frontend, the backend, the database tables, the API and the settings | 7 (Layout of the repo, Frontend, Backend, Database tables, API, Settings) |
| [tooling.md](specs/tooling.md) | The commands, the hooks, the subagents and CI | 7 (Commands, Hooks, Subagents, CI) |
| [sample-data.md](specs/sample-data.md) | The sample data and the large data set | 8 |
| [speed.md](specs/speed.md) | The speed limits and how they're measured | 9 |
| [testing.md](specs/testing.md) | What the tests cover, and the walkthrough | 10 |
