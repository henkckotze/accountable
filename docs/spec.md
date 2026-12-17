# Spec: Accountable

What Accountable is and does today: its requirements, its design and how it's built. It's built on the stack in `docs/TECH_STACK.md` and follows the brand skill (`.claude/skills/brand/`). The spec describes the whole product, so each change updates it to describe the product as it will be once that change is merged.

## 1. The product

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

It has five sections (section 5):

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with.
- **Contacts**: the people we deal with, including leads and customers.
- **Deals**: the potential sales.
- **Pipeline**: the deals as cards on a board, one column per stage.

It keeps four kinds of record (section 2): organizations, contacts, deals and activities. It comes with sample data (section 8), so every screen looks alive the first time it starts.

### Who uses it

One salesperson, who isn't technical, uses Accountable on their own computer every day. After a year or two they'll have hundreds of records: up to about 500 organizations, 2,000 contacts and 1,000 deals. No other systems are involved.

### How it runs

- It runs locally with one command, `npm run dev`, which works on Mac, Linux and Windows and opens the dashboard in the browser by itself (section 7, Commands).
- Node.js 24 or later and uv are installed once by hand. The first `npm run dev` downloads the app's packages and Python 3.12, which needs an internet connection. After that, the app needs no internet connection: its fonts and icons are bundled, and it never fetches anything from another host.
- It works in Chrome and Edge. Other browsers aren't supported.
- Every change is kept. It's still there after a browser refresh, and after the app is stopped and started again.
- One command, `npm run seed`, resets the data to the sample data, once the user types yes.
- It stays fast at the sizes above (section 9).
- **Today** is the date on the computer running Accountable. Late deals, overdue follow-ups, the close date set by Won and Lost, and the dashboard's months all use it.

### Not in the product

- Sign-in, user accounts, several people sharing the same data, or a record of who did what.
- Using it from anywhere but the computer it runs on.
- A layout for phones.
- Following the device's own light or dark setting. The app opens in light mode until the user switches to dark (6, Dark mode).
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

## 2. Records

Every record also has `id`, `created_at` and `updated_at`, which are set by the server.

### Organization

A company we do business with. An organization has many contacts and many deals.

| Field | Required | Rules |
|---|---|---|
| Name | Yes | Up to 200 characters. Names don't have to be unique. |
| Website | No | If the user leaves out `https://`, it's added. Shown without it, as a link that opens in a new tab. |
| Industry | No | Free text. The field suggests the industries already in use, each once and A to Z, so they stay consistent. Spellings that differ only in upper and lower case count as one. |
| Notes | No | Several lines, up to 5,000 characters. |

### Contact

A person we deal with. A lead is a contact with the Lead status, so there's no separate list of leads.

| Field | Required | Rules |
|---|---|---|
| Name | Yes | One field for the full name, up to 200 characters. |
| Email | No | Must look like an email address. Shown as a `mailto:` link, on the contact's page and in the Contacts table. |
| Phone | No | Free text. Shown as a `tel:` link, on the contact's page and in the Contacts table. The link keeps only what a phone dials (digits, `+`, `*` and `#`). Text with no digits, such as "Ask at reception", is shown without a link. |
| Job title | No | Up to 200 characters. |
| Organization | No | Any organization. |
| Status | Yes | Lead, Qualified or Customer. New contacts start as Lead, or as the status the Contacts list is filtered by. |

### Deal

A potential sale.

| Field | Required | Rules |
|---|---|---|
| Name | Yes | Up to 200 characters. |
| Main contact | Yes | Any contact, from any organization. |
| Organization | No | If the field is empty when the main contact is picked, it's filled in with that contact's organization. The user can change it. |
| Stage | Yes | New, Qualified, Proposal, Negotiation, Won or Lost. Defaults to New, or to the column the deal is added from. |
| Value | Yes | Whole US dollars, from $0 to $999,999,999. |
| Probability of close | Yes | A whole percentage from 0 to 100. Defaults to the stage's usual probability. |
| Close date | Yes | The expected close date while the deal is open, and the actual one once it's won or lost. Defaults to 30 days from today for an open stage, and to today for Won or Lost. |
| Board position | Set by the app | The deal's place in its stage's column. |

### Activity

Something that happened, or needs to happen, with a contact or deal.

| Field | Required | Rules |
|---|---|---|
| Type | Yes | Note, Call or Email. Defaults to Note. |
| Relates to | Yes | One contact or one deal: the record it was logged from. It can't be changed afterwards. |
| Description | Yes | Up to 5,000 characters. |
| Happened | Yes | Date and time. It starts at now and follows the clock until the user changes it. Left unchanged, it's the moment the activity is saved, and editing an activity keeps its time. It can't be later than now: an activity records something that happened, and something planned is a follow-up date. A minute's leeway allows for the browser's clock being a little ahead of the server's. |
| Follow-up date | No | A date with no time. It can be in the past. |
| Done | Set by the user | Applies only when there's a follow-up date. Removing the follow-up date clears it. |

### Timeline entries recorded by the app

These are added automatically, and the user can't edit or delete them:

- **Stage change**, on a deal: "Moved from Proposal to Negotiation", with the time of the move.
- **Became a customer**, on a contact: "Became a customer when Brightline renewal was won". The deal's name is stored with the entry, so the entry still reads correctly if the deal is later deleted.

## 3. Rules

### Stages and probability

| Stage | Open or closed | Usual probability |
|---|---|---|
| New | Open | 10% |
| Qualified | Open | 25% |
| Proposal | Open | 50% |
| Negotiation | Open | 75% |
| Won | Closed | 100% |
| Lost | Closed | 0% |

A deal takes its new stage's usual probability when it moves. A probability set by hand is kept until the stage changes.

### Changing a deal's stage

These rules apply the same way whether the stage is changed on the board, in the edit form or through the API. A single backend function applies them, and every route that changes a stage goes through it.

1. A stage-change entry is added to the deal's timeline, timed now.
2. The probability becomes the new stage's usual probability. The exception is a save that also sets the probability: then the value from the save is kept. When the stage is changed in the edit form, the form fills in the usual probability, and the user can overwrite it before saving.
3. **Moving to Won:** the close date becomes today. If the main contact isn't a customer, they become one, and a "Became a customer" entry is added to their timeline.
4. **Moving to Lost:** the close date becomes today.
5. As with probability, a save that changes the stage to Won or Lost and also sets a close date keeps that close date. In the form, choosing Won or Lost fills in today's date, and the user can change it. The close date can be edited at any time afterwards.
6. **Moving from Won or Lost to an open stage:** only rules 1 and 2 apply. The close date and the main contact's status stay as they are. Changing them back would mean guessing what the user wants, and the contact may be a customer because of other deals. If the close date has passed, the reopened deal shows as late, which prompts the user to set a new expected date, and a message after the move says so (5.7).
7. On the board, the card goes where it was dropped. A stage changed in the edit form moves the card to the top of its new column.

Moving a card within its own column changes only its place in the column. It adds no timeline entry and doesn't change the probability. Saving a deal with the stage it already has adds nothing.

### Creating a deal at Won or Lost

A deal can be created at Won or Lost. The form fills in today as the close date, and the user can change it. A deal created at Won makes its main contact a customer and adds a "Became a customer" entry to the contact's timeline, as in rule 3. It gets no "Moved from" entry, because it didn't move.

### Late deals and follow-ups

- A deal is **late** when its stage is open and its close date is before today.
- A follow-up that isn't done is **overdue** if its date is before today, and **due soon** if its date is today or within the 7 days after it. A follow-up due today is due soon, not overdue.
- Overdue and due-soon follow-ups show on the dashboard until they're marked done. Done can be undone.

### Expected revenue

A deal's expected revenue is its value times its probability divided by 100. Totals add up the exact amounts and are rounded to whole dollars only when they're shown. The API sends exact amounts, and only the frontend rounds.

### Timelines

All timelines show the newest entries first, ordered by when each entry happened. The 50 newest are shown, and "Show more" loads 50 more at a time.

- **Deal:** its activities and its stage changes.
- **Contact:** the activities logged on the contact, everything in the timelines of the deals where the contact is currently the main contact, and the contact's "Became a customer" entries. It's put together each time it's shown, so if a deal's main contact changes, the deal's activities and stage changes move to the new main contact's timeline and leave the old one's.
- **Organization:** every entry from the timelines of its contacts and its deals, each shown once.

When an entry belongs to a record other than the page's own, it's labelled with that record, for example "on Brightline renewal" or "with Sarah Chen", and the label links to the record.

### Deleting

Every delete asks for confirmation first, and the dialog says what will happen to linked records.

| Deleting | The dialog says | What happens |
|---|---|---|
| Organization | "Delete Brightline Logistics? Its 4 contacts and 3 deals will be kept, with no organization. This can't be undone." | The organization's contacts and deals stay and are left with no organization. |
| Contact who is main contact on a deal | "Sarah Chen is the main contact on these deals. Give each one another main contact before deleting this contact." It lists the deals as links and has only a Close button. | Nothing is deleted. The API refuses the delete too. |
| Any other contact | "Delete Sarah Chen? The 6 activities logged on this contact will be deleted too. This can't be undone." | The contact, their activities and their "Became a customer" entries are deleted. |
| Deal | "Delete Brightline renewal? The 5 activities logged on this deal will be deleted too. This can't be undone." | The deal, its activities and its stage-change entries are deleted. |
| Activity | "Delete this call? This can't be undone." | Only the activity is deleted. |

When the activity count is zero, the dialog leaves out that sentence. After a record is deleted from its own page, the app goes back to that record's list.

## 4. Formats

| What | Shown as |
|---|---|
| Date | 15 Dec 2026 |
| Date and time | 15 Dec 2026, 14:30, on the 24-hour clock, in the computer's local time |
| Month | Dec 2026. Chart axes show "Dec", and add the year on the first tick and on each January. |
| Money | $12,500. Whole dollars, always with the $ sign. Chart axes can shorten it to $250K or $1.2M. |
| Percentage | 75% |
| Count | 1,204 |

Dates read this way everywhere, including in date fields (5.8). Dates are never relative, so the app never says "2 days ago". Labels such as "Late" or "Overdue" appear next to the date, never in place of it.

## 5. Screens

### 5.1 Layout and navigation

- A Midnight top bar, 64px tall, holds the wordmark in white on the left and the five sections in Sea Mist: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is a Sea Green pill with Midnight text. There's no line under the bar. Using a top bar leaves the pipeline the full width of the window for its six columns. At the right end of the bar, the mode button switches between light and dark mode (6, Dark mode).
- Each page starts with a header: the page title, the number of records where it helps, and the main button, such as "New deal".
- The app has a light mode, which is the default, and a dark mode (6, Dark mode). It's designed for a laptop or desktop screen. The screens are designed for 1440 x 900 and work well from 1280 pixels wide. In narrower windows, the board scrolls sideways.
- Addresses: `/` (dashboard), `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`. Opening an address for a record that doesn't exist shows "This deal doesn't exist. It may have been deleted.", with a link back to the list.

### 5.2 The three main tables

Organizations, Contacts and Deals are the app's tables, and they all work the same way. The short lists on a record's page, such as an organization's contacts, are plain lists with no search or pages. They're sorted as 5.4 to 5.6 say, and each item opens its record.

- **Search:** a box above the table. The search ignores upper and lower case, matches any part of the searched fields, and updates the table as the user types. When nothing matches, the table says "No contacts match 'acme'".
- **Sort:** clicking a column heading sorts by that column in ascending order, and clicking it again sorts in descending order. An arrow shows the column and direction.
- **Pages:** 25 rows per page, with "1–25 of 312" and previous, next and page-number buttons. Changing the search or the filter goes back to page 1.
- **Rows:** clicking a row opens the record. Each row ends with Edit (pencil) and Delete (bin) icon buttons, which have tooltips. Links inside a row, such as an email address, work without opening the record.
- **New:** a button at the top right opens the add form. That's how a new deal, a new lead or a new customer is added.
- **Kept in the address:** the search, sort, page and filter are kept in the page's address, so Back and a refresh return to the same view.

| Table | Columns | Searches | Default sort |
|---|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, industry, website | Name, A to Z |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name, email, phone, job title, organization | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Name, organization, main contact, stage | Close date, latest first |

The Contacts table has a status filter above it: All, Leads, Qualified and Customers, each with its count. The add form uses the filtered status as the new contact's status, so "New contact" while Leads is selected adds a lead.

A late deal's row shows its close date in the alert colour, with a "Late" label beside it.

### 5.3 Dashboard

How sales are going at a glance. The page header reads "Dashboard", followed by today's date. The figures cover all deals. "Last 12 months" means the current month and the 11 before it, and the current month is marked "so far".

**Figure tiles**, in one row:

| Tile | Figure | Small visual | Line below |
|---|---|---|---|
| Revenue won | Value of deals won in the last 12 months | A sparkline of revenue won each month | "From 30 deals won" |
| Open pipeline | Value of all open deals | One bar split by stage, in the stage colours, with a tooltip on each part | "30 open deals" |
| Expected revenue | Expected revenue of all open deals | A meter showing its share of the open value, which is also written beside the title ("42% of open value") | "Weighted by probability of close" |
| Win rate | Deals won as a share of deals won or lost, by close date, in the last 12 months | One bar split into won (Sea Green) and lost (Sea Mist) | "30 won, 15 lost" |

The Revenue won and Win rate tiles say "Last 12 months" beside their titles.

**Panels:**

- **Revenue won** (line chart): revenue won each month for the last 12 months. A tooltip on each point shows "Nov 2026: $84,000 from 3 deals".
- **Deals closed** (bar chart): the number of deals won and lost each month for the same 12 months, as pairs of bars.
- **Open pipeline** (the pipeline visual): one row for each open stage, showing the number of deals, the value and the expected revenue. Each row's bar is drawn in the stage's colour: a pale bar for the value, with a solid inner bar for the expected revenue. Totals for all open stages are shown at the bottom.
- **Sales funnel**: tapered bars for New, Qualified, Proposal, Negotiation and Won, each showing the value that reached that stage and its percentage of the value at New. It counts the deals created in the last 12 months. A deal counts at its current stage and at every stage before it, so each bar is no wider than the one above. A lost deal counts up to the stage it was in when it was lost, which comes from its stage history, and a deal created at Lost counts at New only. An open deal that moved back counts at its current stage and the stages before it, even if it once got further. The open value at each stage is in the Open pipeline panel.
- **Follow-ups**: two groups, "Overdue" (with a count in the alert colour), oldest first, and "Next 7 days", soonest first. Each item shows a checkbox to mark it done, the activity's type and description on one line, the contact or deal it relates to (as a link) and its date. Marking a follow-up done removes it from the panel and shows "Follow-up marked done" with an Undo button. When the panel is empty, it says "No follow-ups due in the next 7 days".
- **Recent activity**: the 10 newest timeline entries across the app, including stage changes and new customers. Each entry shows its icon, its text, the record it belongs to (as a link) and its date and time.

The arrangement follows the mockup (see [The mockup](#the-mockup)):

1. The four tiles.
2. Open pipeline, three fifths of the width, beside Sales funnel.
3. Revenue won beside Deals closed, at equal widths. The Revenue won panel shows the 12-month total at its top right.
4. Follow-ups, three fifths of the width, with Overdue and Next 7 days side by side, beside Recent activity.

The dashboard reloads its figures after any change made in the app, and whenever the browser tab is brought back into view.

### 5.4 Organizations

- **List:** the main table (5.2).
- **Organization page:**
  - A header with the name, industry, website, Edit and Delete, and three figures: open value, expected revenue and revenue won (all time).
  - Notes, if there are any.
  - **Contacts:** each contact's name, job title, status and email, sorted by name, with an "Add contact" button that fills in this organization.
  - **Deals:** each deal's name, stage, value and close date, with open deals first and then by close date. An "Add deal" button fills in this organization.
  - **Timeline:** in a column on the right, newest first, across the organization's contacts and deals. There's no Log activity button here, because activities are logged on a contact or a deal.

### 5.5 Contacts

- **List:** the main table (5.2), with the status filter.
- **Contact page:**
  - A header with the name, status badge, job title and organization (as a link), email, phone, Edit and Delete.
  - **Deals:** the deals where this contact is the main contact, with each deal's stage, value and close date. An "Add deal" button fills in this contact as the main contact, and their organization.
  - **Timeline:** in a column on the right, with Log activity at the top.

### 5.6 Deals

- **List:** the main table (5.2).
- **Deal page:**
  - A header with the name, stage badge, "Late" label if the deal is late, Edit and Delete.
  - A stage track showing New, Qualified, Proposal, Negotiation, then Won or Lost, with the current stage marked. It's for display only. The stage is changed on the board or in the edit form.
  - Figures: value, probability, expected revenue and close date.
  - The organization and main contact, as links.
  - **Timeline:** with Log activity at the top.

### 5.7 Pipeline

- **Header:** "Pipeline", then the open value, expected revenue and number of open deals, each in a white pill, then a "New deal" button at the right.
- **Columns:** one for each of the six stages, in order, filling the width of the window. Each column is headed by a white panel showing a dot in the stage's colour, the stage name, the number of deals, and their total value in 18px figures. Open columns also show "Expected" with their expected revenue, and a meter: a pale bar in the stage's colour, filled solid for the expected revenue's share of the value. The Won and Lost columns say "All deals won" and "All deals lost" in its place. A "+" button in each header opens the deal form with that stage filled in. The cards sit on the page background under the header. The board shows every deal, including every won and lost one, and each column scrolls on its own.
- **Cards:** each card leads with the value, in 16px figures, and the probability, in a pill tinted with the stage's colour. Below them are the deal name (up to two lines), the organization and the main contact, then, under a faint line, the close date. A late card shows its close date in the alert colour, with a "Late" label at the right. Clicking a card opens the deal.
- **Dragging:** a card can be dropped anywhere in any column, including higher or lower in its own column and in the empty space below a column's last card, and it stays where it was dropped. The board's and the columns' figures change the moment the card lands. The move is then saved in the background. If saving fails, the card goes back and "Couldn't move the deal. Try again." appears. If two moves are saving at once and one fails, only that card goes back. The columns scroll by themselves when a card is dragged near their top or bottom edge. Keyboard users can move cards too: Space picks up a card, the arrow keys move it, Space drops it and Escape cancels. Enter opens the card's deal.
- **After a move**, on the board:
  - To Won: "Marked as won. Close date set to 15 Dec 2026. Sarah Chen is now a customer." The last sentence appears only if the contact wasn't a customer already.
  - To Lost: "Marked as lost. Close date set to 15 Dec 2026."
  - Out of Won or Lost, when the close date has passed: "Brightline renewal is open again, and its close date has passed.", with an "Edit deal" button.

  A stage changed in the edit form shows "Deal updated", as any other edit does.
- **New deals** go to the top of their column.

### 5.8 Forms

- Adding and editing use the same form, in a dialog. The add form's title is "New deal", and the edit form's is "Edit deal".
- **Field order:**
  - Organization: Name, Website, Industry, Notes.
  - Contact: Name, Email, Phone, Job title, Organization, Status.
  - Deal: Name, Main contact, Organization, Stage, Value, Probability, Close date.
  - Activity: Type, Description, Happened, Follow-up date.
- The organization and contact pickers can be searched by typing, and they show the first 50 matches. Each picker has a "None" option where the field is optional.
- Date fields are buttons that show "15 Dec 2026" and open a calendar. The browser's own date field isn't used, because Chrome shows it in the computer's regional format, such as 12/15/2026. The Happened field has a calendar for the date and a text field for the time ("14:30").
- Value fields have a $ before the number, and the probability field has a % after it.
- When a field is wrong, a message appears under it when the user tries to save, for example "Enter a name", "Enter a valid email address", "Choose a main contact", "Enter a value of $0 or more", "Enter a probability from 0% to 100%" or "The time can't be in the future". The API returns the same messages.
- The buttons are "Add deal" (or "Save changes" when editing) and "Cancel". Enter saves (except in a text box with several lines) and Esc closes the dialog.

### 5.9 Activities and timelines

- **Log activity** sits at the top of a contact's or deal's timeline. It has a Note, Call or Email switch, a description box, Happened (now, unless changed) and an optional "Follow up on" date. In the description box, Enter starts a new line and Ctrl+Enter (Cmd+Enter on a Mac) saves. Saving adds the entry at its place in the timeline.
- **An activity entry** shows the type icon, the description, the date and time, and the record label where needed (see 3, Timelines). If it has a follow-up, it also shows a follow-up chip with its date and a checkbox to mark it done. When the follow-up is overdue, its date turns to the alert colour with the "Overdue" label beside it. When it's done, the chip reads "Done" with a tick, and unticking it undoes that. Edit and Delete icons appear on hover and on keyboard focus.
- **App entries** (stage changes and new customers) are shown smaller. A stage change has a dot in the new stage's colour.

### 5.10 Messages, loading and errors

- **Messages** appear briefly at the bottom right, for example "Organization added", "Deal deleted" or "Couldn't save the deal. Try again." Messages never use exclamation marks.
- **Loading:** grey placeholder shapes in the layout of the content, never a blank screen. With the app running locally, they should rarely be seen.
- **Server not responding:** a banner across the top says "Accountable isn't responding. Check that npm run dev is still running." It goes away once the server answers again.
- **Empty states:** a short sentence and the add button, for example "No deals yet." with "New deal".
- **Browser console:** no errors or warnings in normal use.

## 6. Visual design

The brand skill comes first, ahead of any general design guidance. This section applies it to these screens.

### The mockup

The app looks like mockup 2, Midnight, one of the three in `docs/mockups/`. Its files are `2-midnight.html`, `2-midnight-dashboard.png` and `2-midnight-pipeline.png`. Sections 5.1, 5.3 and 5.7 describe its layout. The mockup is in light mode. Dark mode has no mockup of its own: it's the same layout in the dark colours (Dark mode, below).

It was chosen for the board's layout. Each column is headed by a white panel with its total value, its expected revenue and a meter, and each card leads with the deal's value and probability. The rest of the mockup comes with it: the Midnight top bar, a small visual in each figure tile, and the open pipeline first on the dashboard. It has no Instrument Serif accent, which the rule below allows.

The mockup shows the look, not every behaviour. Where it and this spec differ, the spec wins. For example, the app bundles its fonts, saves each move and lets keyboard users move cards, and its sales funnel counts only the deals created in the last 12 months.

### Fonts

- **Instrument Sans:** headings, body text, labels and controls. Page titles are 28px semibold, panel titles 16px semibold, body text 14px and small text 12px.
- **JetBrains Mono:** money, percentages, counts and figures, with tabular digits so columns of numbers line up. Dashboard tile figures are 32px.
- **Instrument Serif:** at most one accent per screen, such as a tagline next to the wordmark. It's never used for figures, labels or controls.

All three are bundled with the app (the Fontsource packages, which contain the same files as Google Fonts) and are never fetched from Google, so the app works without an internet connection.

### Colours

These are light mode's colours. Dark mode swaps some of them for its own (Dark mode, below).

| Name | Fill | Text on it | Small text on white | Used for |
|---|---|---|---|---|
| Midnight | `#073B4C` | White | `#073B4C` (12.1:1) | Ink, the Negotiation stage |
| Sea Green | `#06D6A0` | Midnight (6.4:1) | `#037A5B` (5.3:1) | Main buttons, the Won stage, revenue won, customers |
| Marigold | `#FFC145` | Midnight (7.5:1) | `#8A5A00` (5.9:1) | The Qualified stage and status |
| Coral | `#F78C6B` | Midnight (5.1:1) | `#B4461F` (5.5:1) | The Proposal stage |
| Cerulean | `#118AB2` | Large text only | `#0D6E8E` (5.8:1) | The New stage, leads, links, focus rings |
| Raspberry | `#EF476F` | Large text only | `#C8264F` (5.5:1) | Late, overdue, delete |
| Sea Mist | `#CDD8DB` | Midnight (8.3:1) | n/a | The Lost stage, lost bars, quiet fills |
| Muted ink | n/a | n/a | `#4F6D78` (5.5:1, 5.0:1 on the page) | Secondary text, axis labels |

- **Contrast:** the bright colours fill large areas, dots, bars and chart lines. Small text uses the darker shade in the "Small text on white" column, and every one of those measures 4.5:1 or better. Several bright pairs fall short of that: white on Cerulean is 3.96:1, white on Raspberry 3.62:1, Sea Green on white 1.89:1 and Marigold on white 1.62:1.
- **Stages:** New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green and Lost Sea Mist. There are six stages and five brand colours, and Raspberry is kept for alerts so late deals and overdue follow-ups stand out, so Lost is grey. Sea Green means "won" everywhere: on the board, in the charts and for customers.
- **Contact status:** Lead Cerulean, Qualified Marigold and Customer Sea Green, matching the stages they correspond to.
- **Activity types:** Note, Call and Email use different icons in muted ink, on a square of the page colour. They don't have colours of their own, so colour keeps its meanings of stage, status and alert.
- **Badges:** a pill in a pale tint of the colour, with a solid dot and Midnight text.
- **The Late and Overdue labels:** solid `#C8264F` with white text, so they stand out from the stage badges.
- **Buttons:**
  - The main button is Sea Green with Midnight text.
  - Other buttons are white or pale grey with Midnight text.
  - A button that deletes is `#C8264F` with white text.
- **Focus:** a 2px Cerulean ring on everything that can take keyboard focus.

### Surfaces and shapes

- **Page and panels:** the page background is `#F0F4F5`. Panels and cards are white, with rounded corners (16px for panels, 12px for cards and 8px for controls) and no outline.
- **Borders:** no border on just one edge of a panel or card, such as a coloured stripe on a late card, and no single line across the top of the page. Inside a table, rows can be separated by a faint line.
- **Shadows:** only on dialogs, menus and the card being dragged.
- **Gradients:** at most one, the faint fill under the revenue line.
- **Spacing:** an 8px grid. Panels have 24px of padding, with 24px gaps between them.
- **Motion:** short transitions of about 150 ms. Dropped cards settle into place, and there's nothing that moves for decoration.

### Charts

- Horizontal gridlines are light, and there are no vertical gridlines or chart borders.
- Axis labels are 12px muted ink, and the figures are in JetBrains Mono. Value axes use clean steps, such as 0, $50K, $100K and $150K.
- Every chart has a tooltip, and a legend wherever there's more than one series.
- Colours follow the meanings above: revenue and won in Sea Green, lost in Sea Mist, and stages in their own colours. No colour is left to speak alone: the stage rows are named, and every shape has a tooltip.
- Charts don't animate, and each one has a table for screen readers.

### Dark mode

The app has two modes: light mode, the default, which the rest of this spec describes, and dark mode, for people who prefer a dark screen.

**Switching**

- The mode button is at the right end of the top bar, on every page. In light mode it shows a moon and is labelled "Switch to dark mode". In dark mode it shows a sun and is labelled "Switch to light mode". The label is also its tooltip. Like the section links, it's a 36px round button with a Sea Mist icon that turns white on hover.
- A click switches the whole app at once, without a reload: every section, chart, dialog, menu, tooltip and message. Colours don't fade from one mode to the other.
- The choice is kept in the browser's local storage, under `accountable-mode`, as `light` or `dark`. It survives a refresh, closing the browser and restarting the app. Chrome and Edge each keep their own choice. It isn't stored with the data, so `npm run seed` leaves it alone. A tab that's already open keeps its mode until it's reloaded.
- The app opens in light mode when nothing is stored, when anything other than `dark` is stored, or when the storage can't be read, with no error in the console. It doesn't follow the device's own light or dark setting.
- A small script in `index.html` reads the choice and sets the mode before the page is first painted, so a page in dark mode never flashes light while it loads.

**Colours**

Sections 5 and 6 name light mode's colours. In dark mode, each colour in this table is swapped for its dark counterpart. Where the spec says a surface is white, as for the pipeline's column headers and pills, dark mode uses black. White text stays white. Only colours change: the layout, fonts, sizes, spacing and shapes are the same in both modes.

| Used for | Light mode | Dark mode | Dark mode text contrast on black, the page and Midnight |
|---|---|---|---|
| Page background, and fills in the page colour, such as quiet buttons and the activity icons' squares | `#F0F4F5` | `#04232E` | |
| Panels, cards, pills, fields and other buttons | White | Black `#000000` | |
| Dialogs, menus, popovers, pickers, calendars and messages | White | Midnight `#073B4C` | |
| Top bar and tooltips | Midnight | Midnight | |
| Ink | Midnight | Sea Mist `#CDD8DB` | 14.4:1, 11.2:1, 8.3:1 |
| Secondary text, axis labels | Muted ink `#4F6D78` | `#93ABB4` | 8.7:1, 6.8:1, 5.0:1 |
| Sea Green small text | `#037A5B` | `#5CE6C0` | 13.5:1, 10.5:1, 7.8:1 |
| Marigold small text | `#8A5A00` | `#FFD27A` | 14.8:1, 11.5:1, 8.5:1 |
| Coral small text | `#B4461F` | `#FFA88C` | 11.2:1, 8.7:1, 6.5:1 |
| Cerulean small text, links, focus rings | `#0D6E8E` (rings `#118AB2`) | `#5EC4E8` | 10.5:1, 8.2:1, 6.1:1 |
| Raspberry small text: late, overdue, field errors | `#C8264F` | `#FF7A98` | 8.5:1, 6.6:1, 4.9:1 |
| The Negotiation stage | Midnight `#073B4C` | Light Midnight `#8FB8C8` | |
| The Lost stage, lost bars | Sea Mist `#CDD8DB` | Dim grey `#4D6168` | |

- **The same in both modes:** the fills for New (Cerulean), Qualified (Marigold), Proposal (Coral) and Won (Sea Green); the top bar, with its white wordmark, Sea Mist sections and Sea Green pill; the logo; the main button, Sea Green with Midnight text; and the delete button and the Late and Overdue labels, `#C8264F` with white text (5.5:1). Text on a bright fill stays Midnight.
- **Stages:** in light mode Negotiation is drawn in the ink colour, so in dark mode it takes a light Midnight that stays clear on black (9.9:1). Lost stays the quiet stage: a dim grey (3.2:1 on black) takes the place of Sea Mist, which would otherwise be the brightest stage on a dark page. The contact statuses keep their colours, because none of them uses Midnight or Sea Mist.
- **Contrast:** the rules under Colours apply unchanged. In dark mode, small text measures 4.5:1 or better on every surface it can sit on: black, the page and Midnight. Field borders and checkbox outlines measure 3:1 or better against their surface.
- **Midnight as a fill:** where light mode fills a shape with Midnight rather than writing text in it, as for the Expected revenue tile's meter and a table's current page button, dark mode fills it with Sea Mist, following the ink colour, and text on it is Midnight (8.3:1).
- **Raised surfaces:** a shadow barely shows on a dark page, so dialogs, menus, popovers, the pickers, the calendars and messages are Midnight rather than black, which keeps them apart from the black panels behind them. They keep their shadows, in black, and gain a faint 1px edge, `#235F73` (1.7:1 on Midnight), so a menu, picker or calendar that opens inside a dialog stays apart from it. Light mode has no edge. The backdrop behind a dialog darkens the page with black instead of Midnight.
- **Tints:** badges, the probability pills and the pale bars of the meters and the pipeline visual are tints of their colour. In light mode the colour is mixed with white. In dark mode it's mixed with black, at about 22% for badges and pills and 40% for pale bars, and the text on a tint is Sea Mist, at 9.5:1 or better.
- **Lines and quiet fills:** gridlines, row separators, the stage track's steps not yet reached, hover fills and loading placeholders are dark greys in dark mode, as faint against black as the light ones are against white. The page declares its colour scheme (`color-scheme`), so the browser's own scrollbars turn dark too.
- **Charts** use the same swaps: revenue and won in Sea Green, lost in the dim grey, stages in their dark-mode colours, axis labels in the dark secondary text colour, and Midnight tooltips. The faint fill under the revenue line stays the only gradient.

### Writing

The app's text is plain business English with short labels, such as "New deal", "Log activity" and "Save changes". It has no exclamation marks and no jargon. Messages say what happened and, if something went wrong, what to do next.

## 7. Architecture

### Layout of the repo

```
package.json          npm scripts and workspaces (frontend)
pyproject.toml        Python project (backend), with uv.lock
backend/              FastAPI app, database tables, migrations, rules, sample data, tests
frontend/             React app (Vite), with its unit tests
e2e/                  Playwright tests, including the speed tests
scripts/              the dev launcher, the test runner and Claude Code's hooks, with their tests
shared/               calculation examples that the backend and frontend tests both check
docs/                 this spec, the stack, the status, the mockups and docs/changes/
.claude/              Claude Code's settings, the brand skill and the subagents
data/accountable.db   the user's database (created on first start; not in git)
```

### Frontend

| For | Library |
|---|---|
| App | React 19, TypeScript and Vite |
| Pages and addresses | React Router |
| Loading and saving data, caching, instant updates on the board | TanStack Query |
| Tables (search, sort, pages) | TanStack Table |
| Charts | Recharts |
| Drag and drop on the board | dnd-kit (core and sortable), with its keyboard support |
| Styling | Tailwind CSS 4, with the brand colours and fonts as theme tokens. Each colour token has a light and a dark value. |
| Dialogs, menus, popovers, selects, tooltips | shadcn/ui (built on Radix), with cmdk for searchable pickers |
| Forms and validation | React Hook Form and Zod |
| Calendar | react-day-picker |
| Date formatting and date arithmetic | date-fns |
| Messages | Sonner |
| Icons | Lucide |
| Fonts | Fontsource |

The main tables load the whole list once, then search, sort and page it in the browser. That's fast at the sizes in section 1: 2,000 contacts is about 300 KB of JSON, sent over the computer's own network connection.

After every change, the app reloads the data on screen, and the dashboard is always included. Moves on the board are shown immediately, before the server has saved them, and are put back if saving fails.

**Colours and modes.** Every colour is a token in `frontend/src/index.css`, defined once with its light value and its dark value. Dark mode is a `dark` class on the `<html>` element, which switches every token to its dark value. Components, charts and messages name tokens: as Tailwind classes, as CSS variables such as `var(--grid)` in Recharts props, and, for the messages, in `index.css`, which sets Sonner's own colour variables from the tokens. No other file holds a colour value or a `dark:` class of its own. The script in `index.html` sets the class from local storage before the first paint, and the mode button changes both the class and the stored choice. None of this needs another library.

### Backend

| For | Library |
|---|---|
| API | FastAPI and Uvicorn |
| Database | SQLite through SQLAlchemy Core, with tables defined in Python and no raw SQL |
| Schema changes | Alembic, so a later version can change the tables without losing the user's data |
| Request and response shapes | Pydantic |
| Tests | pytest and FastAPI's TestClient |

Uvicorn runs the app from a factory (`backend.main:create_app`), so importing the backend never creates a database.

The business rules live in the backend, in plain functions that don't depend on the API layer: stage changes, Won and Lost, board positions, the delete rules, timelines, follow-ups and the dashboard's figures. The frontend calculates expected revenue, lateness and the board totals itself, so the screen changes the moment something moves. Unit tests on both sides check these calculations against the same examples, in `shared/calculation-examples.json`.

The backend answers only requests addressed to `127.0.0.1` or `localhost`, and refuses any other with a 400, so a web page can't reach the data by pointing its own domain at this computer (DNS rebinding).

### Database tables

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `organization_id` (null when deleted: SET NULL), `status`, `created_at`, `updated_at` |
| `deals` | `id`, `name`, `organization_id` (SET NULL), `main_contact_id` (required, RESTRICT), `stage`, `value` (whole dollars), `probability`, `close_date`, `position`, `created_at`, `updated_at` |
| `activities` | `id`, `type`, `contact_id` (CASCADE), `deal_id` (CASCADE), `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `created_at`, `updated_at`. Exactly one of `contact_id` and `deal_id` is set. |
| `events` | `id`, `kind` (`stage_changed` or `became_customer`), `deal_id` (CASCADE), `contact_id` (CASCADE), `from_stage`, `to_stage`, `deal_name`, `occurred_at`. Exactly one of `deal_id` and `contact_id` is set. |

- Check constraints guard the fixed lists (stages, statuses, types), the value and probability ranges, and the "exactly one of" rules.
- There are indexes on every foreign key, on `(stage, position)`, on `follow_up_date` and on `occurred_at`.
- Dates are stored as plain dates. Times are stored in UTC and shown in the computer's local time.
- SQLite runs with foreign keys turned on (they're off by default in SQLite), write-ahead logging and a busy timeout, so a reset while the app is running doesn't fail.

### API

All addresses start with `/api`, and all bodies are JSON. Field names are `snake_case`, dates are `YYYY-MM-DD`, and times are ISO 8601 in UTC, ending in `Z`.

| Method and path | Does |
|---|---|
| `GET /health` | Answers `{"status": "ok"}` |
| `GET /dashboard` | Everything the dashboard shows, in one response |
| `GET /organizations` | All organizations, each with its contact count, open deal count and open value |
| `POST /organizations` | Adds one |
| `GET /organizations/{id}` | One organization, with its contacts and deals |
| `PATCH /organizations/{id}` | Edits one. Only the fields sent are changed. |
| `DELETE /organizations/{id}` | Deletes one |
| `GET /organizations/{id}/timeline` | Its timeline entries |
| `GET /organizations/{id}/delete-impact` | The number of contacts and deals that will be kept |
| `GET /contacts`, `POST /contacts`, `GET`, `PATCH`, `DELETE /contacts/{id}`, `GET /contacts/{id}/timeline` | As above. The list includes each contact's organization. A contact's record includes the deals where they're the main contact. |
| `GET /contacts/{id}/delete-impact` | The number of activities that will be deleted, and any deals that block the delete |
| `GET /deals`, `POST /deals`, `GET`, `PATCH`, `DELETE /deals/{id}`, `GET /deals/{id}/timeline` | As above. The list includes each deal's organization, main contact and board position. |
| `GET /deals/{id}/delete-impact` | The number of activities that will be deleted |
| `POST /deals/{id}/move` | `{"stage": "proposal", "index": 2}` moves the deal to that place in that column and applies the stage-change rules. The response has the deal, the stage it moved from, and whether its main contact became a customer. |
| `POST /activities` | Adds an activity on a contact or a deal. Sent without a time, it's timed at the moment it's saved. |
| `PATCH /activities/{id}` | Edits one, including marking its follow-up done or not done |
| `DELETE /activities/{id}` | Deletes one |

- **Errors:** field errors return 422 as `{"errors": {"name": "Enter a name"}}`, with the same messages the forms show. A missing record returns 404. A blocked contact delete returns 409 with the deals that block it.
- **Timelines in pages:** `GET .../timeline?limit=50&offset=0` returns `{"entries": [...], "has_more": true}`. Each entry says which deal and contact it belongs to.
- **Positions on the board:** each deal has a whole-number `position` within its stage's column. A move's `index` is the card's place in its new column after the move, counted from 0, and an index past the end puts the card last. A move takes the card out of its old column, puts it at `index` in the new one, and renumbers both columns from 0, all in one transaction. With at most about 1,000 deals, renumbering is quick. Cards with the same position are ordered oldest first, on the board and on the server.
- **Test endpoint:** in test mode only (`ACCOUNTABLE_TEST_MODE=1`), `POST /test/reset` with `{"dataset": "sample"}` or `{"dataset": "large"}` loads the sample data or the large data set. The endpoint doesn't exist otherwise.

### Settings

| Setting | Default | Purpose |
|---|---|---|
| `ACCOUNTABLE_DB_PATH` | `data/accountable.db` | Where the database is |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port. The frontend sends `/api` requests on to the backend. |
| `ACCOUNTABLE_TODAY` | unset | Tests only: fixes "today" so results don't depend on the day the tests run |
| `ACCOUNTABLE_TEST_MODE` | unset | Tests only: turns on the test endpoint |

### Commands

- **`npm run dev`** starts a small launcher written with Node's built-in modules, so it works before anything is installed. The launcher:
  1. checks that Node.js 24 or later and uv are installed, and if not, says what to install and points to `docs/STATUS.md`;
  2. installs the npm packages and runs `uv sync` if either is missing or out of date;
  3. starts the backend, offline, which creates the database, brings its tables up to date and loads the sample data if the database is new;
  4. starts the frontend and opens the dashboard in the default browser (this works under WSL too).

  Ctrl+C stops both. If either server stops by itself, the launcher stops the other and says which one stopped. If a port is in use, the launcher stops and says which one is in use and how to choose another.
- **`npm run seed`** shows what's in the database ("This deletes your 24 organizations, 90 contacts, 75 deals and 210 activities, and puts back the sample data."), then asks "Type yes to continue:". Only `yes` goes ahead, in any case and ignoring spaces. Anything else, including no answer, prints "Nothing changed." The reset runs in one transaction, so it's safe while the app is running, and it ends by saying to refresh the browser. If no database exists yet, the command creates one with the sample data without asking, because nothing can be lost.
- **`npm test`** runs the backend tests, the frontend unit tests, the launcher tests and the end-to-end tests, in that order. The backend, frontend unit and launcher tests measure their coverage, and each of those parts fails if its tests cover less than 80% of its code. It runs every part even after one fails, ends with a summary that names the parts that failed, and fails if any test fails or a `test.only` is left in. One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e`, or `npm run test:unit` for the frontend and launcher tests together.
- **`npm run check`** runs every check, in this order: Prettier and ESLint for the frontend, with the recommended JavaScript, TypeScript, React Hooks and accessibility rules; ruff format and ruff check for the backend; tsc for the frontend's types and ty for the backend's; gitleaks across the git history and the repo folder, which allows the git-ignored `.env`; then `npm test`. ESLint and ruff allow a cyclomatic complexity of at most 15 per function. Like `npm test`, it runs every check even after one fails, ends with a summary that names the checks that failed, and fails if any check fails. `npm run check:quick` runs the same checks without the end-to-end tests.
- **`npm run format`** fixes the formatting: Prettier for the frontend, and ruff's import order and formatter for the backend.

### Hooks

- **Before each commit**, a git hook formats the staged files (Prettier for the frontend, ruff's import order and formatter for the backend) and stages the result. Then it lints them (ESLint, ruff check), checks the types (tsc, ty) and runs gitleaks on the staged changes. If any of these fails, the commit doesn't happen. Only what's staged is formatted and committed: changes that aren't staged stay as they were. The tests are left to `npm run check`, so that committing stays quick. lefthook runs the hook (`lefthook.yml`), and `npm install` sets it up.
- **Claude Code** has two hooks, in `.claude/settings.json`:
  - When Claude finishes a turn, `npm run check:quick` runs. If it fails, the hook stops Claude from finishing and sends it the output of the checks that failed, to fix. It does this once a turn: the next time Claude finishes, it lets it, so it can't loop. It skips the check when nothing has changed since the check last passed. The whole output is in `logs/stop-check.log`.
  - Before Claude edits or writes a file or runs a shell command, the hook refuses any change to a `.env` file, in any folder. It refuses a shell command that names a `.env` file even if the command only reads it, because a command's text can't show whether it changes the file.

### Subagents

Claude Code has two subagents for this project, in `.claude/agents/`. Both run on Sonnet, report what they find and change no code.

- **reviewer** reviews the changes on a branch against `docs/REVIEW.md`: the commits since `main` and the work not yet committed. It reports its findings by severity, Important first, then at most five nits. It reads files and runs only shell commands that read, such as `git diff`, `git log`, `git show` and `grep`. A hook of its own (`scripts/claude-read-only-bash.mjs`) refuses any other command: a program not on its list, a git command that changes the repo, a redirect to a file or a command run inside another.
- **ui-check** checks the running app (`npm run dev`) in the browser with the Playwright MCP server in `.mcp.json`. It opens each address in 5.1, and a deal that doesn't exist, at 1440 x 900 in light and dark mode. For each one it takes a screenshot and checks it against the brand skill and this spec, and it reports anything broken, off-brand or different from the spec. Its screenshots go in `.playwright-mcp/`, which git ignores. It has no shell and can't edit files, and it doesn't save, delete or move any record.

### CI

GitHub Actions runs one job, `check` (`.github/workflows/ci.yml`), on each push to any branch. It installs gitleaks and scans the git history and the repo folder first, so that a leaked secret fails the run straight away. Then it installs Node 24 and the latest uv, and runs `npm ci` and `npm run check`, with the end-to-end tests in the Google Chrome that GitHub's Ubuntu runner already has. It fails if `uv.lock` is out of date, as `npm ci` does for `package-lock.json`. When the run fails, it uploads the Playwright HTML report, which the end-to-end tests write only on CI. It uses no secrets.

## 8. Sample data

The sample data belongs to a generic small B2B business that sells services and equipment to other businesses. All of it is made up. The company and people names aren't real, and the websites and email addresses use the reserved `.example` domain, such as `harbourline.example`. Dates are set relative to the day the data is loaded. Everything else comes out the same every time.

| | About | Shape |
|---|---|---|
| Organizations | 24 | Eight industries, such as Logistics, Manufacturing, Healthcare, Retail, Construction, Professional services, Education and Software. Most have notes. |
| Contacts | 90 | 40 leads, 22 qualified and 28 customers. Most belong to an organization, and about 8 don't. |
| Deals | 75 | 30 open (New 9, Qualified 8, Proposal 7, Negotiation 6). 4 of them are late, and the rest are due to close over the next 6 months. 30 were won, spread unevenly over the last 12 months, with at least one each month. 15 were lost. Values range from $2,000 to $150,000. A few have a probability set by hand. |
| Activities | 210 | Notes, calls and emails on most contacts and every deal. 5 follow-ups are overdue, 7 are due in the next 7 days, 6 are due later and 10 are done. |
| Stage history | One entry per move | Matches each deal's stage. For example, a won deal moved from New, through some of the open stages, to Won. Each deal's main contact usually belongs to the deal's organization. |

The sample data follows every rule in this spec: every won deal's main contact is a customer, and every lost deal has a stage it was lost from.

A separate generator builds the **large data set** for the speed tests: 500 organizations, 2,000 contacts, 1,000 deals (about 400 open) and 5,000 activities.

## 9. Speed

With the large data set loaded:

- Each screen shows its data within 500 ms of being opened.
- Search, sort, filter and page changes show their results within 300 ms.
- A card dropped on the board updates the figures within 100 ms.
- Every API call answers within 200 ms.

The speed tests measure each of these and fail if a measurement goes over its limit. The browser's times run from the click, key press or mouse release to the first frame painted with the result. Each screen is opened from a fresh page with nothing loaded, so its time includes fetching its data.

## 10. Testing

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
- **Speed:** the checks in section 9, run against the large data set.
- **The walkthrough:** passing tests don't replace using the app. Someone uses it in Chrome the way a salesperson would, through every section and action a change touches, in light mode and in dark mode, with the console open. They check each screen by eye against the mockup and the brand, and the console shows no errors.
