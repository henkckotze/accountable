# Spec: Accountable

What Accountable is and does today: its requirements, its design and how it's built. It's built on the stack in `docs/TECH_STACK.md` and follows the brand skill (`.claude/skills/brand/`). The spec describes the whole product, so each change updates it to describe the product as it will be once that change is merged.

This file is the summary of the whole product. The detail lives in one file per area, in `docs/specs/`, listed in the [index](#index) below. Read this file first, then the area files a change touches. A change updates this file and each area file it affects, in the same change.

## The product

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, who share it on the web. Think of it as a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

It has five sections, each with its own area file:

- **[Dashboard](specs/dashboard.md)**, the landing page: how sales are going at a glance.
- **[Organizations](specs/organizations.md)**: the companies we do business with.
- **[Contacts](specs/contacts.md)**: the people we deal with, including leads and customers.
- **[Deals](specs/deals.md)**: the potential sales.
- **[Pipeline](specs/pipeline.md)**: the deals as cards on a board, one column per stage.

Everyone signs in first, with an email address and a password ([Sign-in and people](specs/sign-in.md)). The top bar has a search box that finds any organization, contact or deal, and a menu under your initials that holds your name, your role, the theme and signing out ([Layout and navigation](specs/common.md#layout-and-navigation)).

Each person has one of three roles: Admin, Read and write or Read only. Everyone sees every record, Read only people change nothing, and admins also manage people and their roles on the Users page, which only they see in the top bar ([Roles and users](specs/RBAC.md)).

It keeps four kinds of record: [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md) and [activities](specs/activities.md). Each one shows who added it ([Who added and changed a record](specs/common.md#who-added-and-changed-a-record)). It comes with [sample data](specs/sample-data.md), so every screen looks alive the first time it starts.

### Who uses it

A small sales team, up to about 10 people who aren't technical, uses one Accountable every day, each from their own computer. They all see the same records, and their role decides whether they can change them. One or two of them are admins, who look after who can use it. After a year or two they'll have hundreds of records: up to about 500 organizations, 2,000 contacts and 1,000 deals. Two services run it, Supabase for the data and the sign-ins and Render for the app, and no other systems are involved.

### How it runs

- The team uses it in the browser, at its `onrender.com` address. It runs on Render's free plan as one web service, and its data lives in Postgres on Supabase ([Deploying](specs/deploy.md)). On the free plan the app sleeps after 15 minutes without visits, and the first visit after that takes about a minute while it wakes.
- People sign in through Supabase Auth. There's no sign-up page: accounts are made in Supabase's dashboard, and an admin gives each person a role on the Users page. Someone no admin has added starts as Read only.
- Accountable needs an internet connection, for Supabase. Its fonts and icons are bundled, and it fetches nothing from any host but its own and Supabase.
- On a developer's computer, `npm run dev` runs it with a local database, `data/accountable.db`, and signs in through Supabase Auth. It works on Mac, Linux and Windows and opens the dashboard in the browser by itself ([Commands](specs/tooling.md#commands)). It never touches the team's database on Supabase, so working on a branch can't change the team's data. `npm start` runs the built app on the computer the way Render runs it, against Supabase.
- Node.js 24 or later and uv are installed once by hand. The first `npm run dev` downloads the app's packages and Python 3.12.
- It works in Chrome and Edge. Other browsers aren't supported.
- Every change is kept. It's still there after a browser refresh, and after the app is stopped and started again. A change one person makes shows for the others when their page next loads its data, for example when they open a page or refresh it.
- One command, `npm run seed`, resets the local database to the sample data, once the user types yes. It never touches Supabase.
- It stays fast at the sizes above ([Speed](specs/speed.md)).
- **Today** is the date on the device of the person using Accountable, which the browser sends with each request. Late deals, overdue follow-ups, the close date set by Won and Lost, and the dashboard's months all use it, so people in different time zones each see their own today. The server's date, which is UTC on Render, isn't used for them.

### Not in the product

- Roles beyond the three, permissions on single records, and hiding records from anyone: every role sees everything, and Read and write people can change other people's records.
- Making, inviting or deleting Supabase accounts from Accountable, or setting anyone's password. Accounts are made and removed in Supabase's dashboard.
- Signing up in the app, signing in with Google or a magic link, and resetting a password.
- A history of who did what. Each record keeps only who added it and who last changed it.
- Live updates: other people's changes show when the page next loads its data.
- Copying the data in a local database to Supabase.
- A layout for phones.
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
| [sign-in.md](specs/sign-in.md) | Who can sign in, the sign-in screen, staying signed in, signing out, names and initials, and the stand-in for Supabase Auth that the tests use | New |
| [RBAC.md](specs/RBAC.md) | Roles and users: the three roles, who gets which, what each role sees, how the server enforces them, keeping an admin, and the Users page | New |
| [common.md](specs/common.md) | What every area shares: the fields every record has, who added and changed a record, deleting, formats, the layout and navigation, search, your menu, the three main tables, forms, and messages, loading and errors | 2 (the fields every record has), 3 (Deleting), 4, 5.1, 5.2, 5.8, 5.10 |
| [visual-design.md](specs/visual-design.md) | The mockup, fonts, colours, surfaces and shapes, charts, dark mode and the theme, and writing | 6 |
| [architecture.md](specs/architecture.md) | The repo's layout, the frontend, the backend, signing in and today's date on the server, the database tables, the API and the settings | 7 (Layout of the repo, Frontend, Backend, Database tables, API, Settings) |
| [tooling.md](specs/tooling.md) | The commands, the hooks, the subagents and CI | 7 (Commands, Hooks, Subagents, CI) |
| [deploy.md](specs/deploy.md) | The team's Supabase project and the Render web service | New |
| [sample-data.md](specs/sample-data.md) | The sample data, its made-up teammates and the large data set | 8 |
| [speed.md](specs/speed.md) | The speed limits and how they're measured | 9 |
| [testing.md](specs/testing.md) | What the tests cover, the walkthrough and the check of the live database | 10 |
