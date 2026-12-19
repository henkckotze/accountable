# Spec: Common to every area

What every area shares: the fields every record has, who added and changed a record, deleting, formats, the layout and navigation, search, your menu, the three main tables, forms, and messages, loading and errors. Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Fields every record has

Every record also has `id`, `created_at` and `updated_at`, which are set by the server, and who added it and who last changed it ([below](#who-added-and-changed-a-record)).

## Who added and changed a record

Each organization, contact, deal and activity records who added it and who last changed it. The server takes the person from their sign-in, never from what the request sends ([Checking sign-in](architecture.md#checking-sign-in)).

- Adding a record sets both to the person adding it.
- These are changes, and set who last changed the record and when: saving its form, moving a deal on the board, marking a follow-up done or not done, and winning a deal that makes its main contact a customer, which counts as a change to the contact by the person who won the deal.
- These aren't: board positions renumbered because another card moved, and links cleared because a linked record was deleted.
- A person is shown by the name they set in their menu, or by their email address until they set one ([Names and initials](sign-in.md#names-and-initials)).
- On an organization's, contact's or deal's page, a line under the header, in 12px muted ink, reads "Added by Maya Ortiz on 3 Dec 2026." Once the record has been changed, it goes on: "Last changed by Sam Patel on 15 Dec 2026." An activity shows who logged it ([Activities and timelines](activities.md#screens)).
- Records already in a local database before sign-in came to Accountable have no one recorded, and show no "Added by" line.

## Deleting

Every delete asks for confirmation first, and the dialog says what will happen to linked records.

| Deleting | The dialog says | What happens |
|---|---|---|
| Organization | "Delete Brightline Logistics? Its 4 contacts and 3 deals will be kept, with no organization. This can't be undone." | The organization's contacts and deals stay and are left with no organization. |
| Contact who is main contact on a deal | "Sarah Chen is the main contact on these deals. Give each one another main contact before deleting this contact." It lists the deals as links and has only a Close button. | Nothing is deleted. The API refuses the delete too. |
| Any other contact | "Delete Sarah Chen? The 6 activities logged on this contact will be deleted too. This can't be undone." | The contact, their activities and their "Became a customer" entries are deleted. |
| Deal | "Delete Brightline renewal? The 5 activities logged on this deal will be deleted too. This can't be undone." | The deal, its activities and its stage-change entries are deleted. |
| Activity | "Delete this call? This can't be undone." | Only the activity is deleted. |

When the activity count is zero, the dialog leaves out that sentence. After a record is deleted from its own page, the app goes back to that record's list.

Only Admin and Read and write people can delete records. Deleting a user is on the Users page ([Deleting a user](RBAC.md#deleting-a-user)).

## Formats

| What | Shown as |
|---|---|
| Date | 15 Dec 2026 |
| Date and time | 15 Dec 2026, 14:30, on the 24-hour clock, in the device's local time |
| Month | Dec 2026. Chart axes show "Dec", and add the year on the first tick and on each January. |
| Money | $12,500. Whole dollars, always with the $ sign. Chart axes can shorten it to $250K or $1.2M. |
| Percentage | 75% |
| Count | 1,204 |

Dates read this way everywhere, including in date fields ([Forms](#forms)). Dates are never relative, so the app never says "2 days ago". Labels such as "Late" or "Overdue" appear next to the date, never in place of it.

## Layout and navigation

- A Midnight top bar, 64px tall, holds the wordmark in white on the left and the five sections in Sea Mist: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is a Sea Green pill with Midnight text. There's no line under the bar. Using a top bar leaves the pipeline the full width of the window for its six columns. Admins see a sixth link after Pipeline, Users, which opens the Users page and looks like the sections ([The Users page](RBAC.md#the-users-page)). Nobody else sees it. To the right of the sections is the search box ([Search](#search)), and at the right end of the bar is the button for your menu, showing your initials ([Your menu](#your-menu)).
- Each page starts with a header: the page title, the number of records where it helps, and the main button, such as "New deal". Read only people don't see buttons that add, change or delete ([What each role sees](RBAC.md#what-each-role-sees)).
- The app has a light mode, which is the default, and a dark mode, and it can follow the device's setting ([Dark mode](visual-design.md#dark-mode)). It's designed for a laptop or desktop screen. The screens are designed for 1440 x 900 and work well from 1280 pixels wide. In narrower windows, the board scrolls sideways.
- Addresses: `/` (dashboard), `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline` and, for admins, `/admin/users`. Opening an address for a record that doesn't exist shows "This deal doesn't exist. It may have been deleted.", with a link back to the list.
- Signed out, every address shows the sign-in screen instead ([The sign-in screen](sign-in.md#the-sign-in-screen)).

## Search

The search box in the top bar finds any organization, contact or deal by part of its name.

- **The box:** 280px wide, with a magnifier icon and "Search" as its placeholder. When the top bar runs short of room it narrows, down to 200px, so an admin's top bar, with Users, still fits at 1280 pixels wide.
- **What it matches:** any part of an organization's, contact's or deal's name, and nothing else. It ignores upper and lower case, in letters with accents too, so "é" finds "É". Characters such as `%` and `_` match only themselves. It gives the same results, in the same order, on SQLite and Postgres.
- **Results** appear in a list below the box as the user types, from the first character, in three groups: Organizations, Contacts and Deals. Each group shows its number of matches and up to 5 of them. Names that start with the typed text come first, then the rest, each A to Z. Each result shows the name and, in muted ink, an organization's industry, a contact's organization, or a deal's organization and stage. A group with no matches is left out. When more than 5 match, the group ends with a link such as "Show all 23 contacts", which opens that table with the same text in its search. When nothing matches, the list says "No organizations, contacts or deals match 'acme'".
- **Choosing a result:** clicking it, or moving to it with the arrow keys and pressing Enter, opens the record and empties the box. Esc closes the list.

## Your menu

The round button at the right end of the top bar shows your initials ([Names and initials](sign-in.md#names-and-initials)). Its label and tooltip are "Your menu", and it opens a menu that holds, from the top:

1. Your name, in semibold, with your email address and then your role under it in muted ink, such as "Read only". Until you set a name, your email address takes its place.
2. **Set your name**, or **Change your name** once it's set. It opens a dialog titled "Your name" with one field, Name, and the buttons "Save name" and "Cancel". Saving shows "Name saved", and your initials and the records you added show the new name.
3. **Theme**, with three choices, Light, Dark and System, and a tick beside the current one ([Dark mode](visual-design.md#dark-mode)).
4. **Sign out** ([Signing out](sign-in.md#signing-out)).

## The three main tables

Organizations, Contacts and Deals are the app's tables, and they all work the same way. The short lists on a record's page, such as an organization's contacts, are plain lists with no search or pages. They're sorted as [Organizations](organizations.md#screens), [Contacts](contacts.md#screens) and [Deals](deals.md#screens) say, and each item opens its record.

- **Search:** a box above the table. The search ignores upper and lower case, matches any part of the searched fields, and updates the table as the user types. When nothing matches, the table says "No contacts match 'acme'".
- **Sort:** clicking a column heading sorts by that column in ascending order, and clicking it again sorts in descending order. An arrow shows the column and direction.
- **Pages:** 25 rows per page, with "1–25 of 312" and previous, next and page-number buttons. Changing the search or the filter goes back to page 1.
- **Rows:** clicking a row opens the record. Each row ends with Edit (pencil) and Delete (bin) icon buttons, which have tooltips. Links inside a row, such as an email address, work without opening the record.
- **New:** a button at the top right opens the add form. That's how a new deal, a new lead or a new customer is added.
- **Read only:** the New button and the Edit and Delete icons are hidden ([What each role sees](RBAC.md#what-each-role-sees)).
- **Kept in the address:** the search, sort, page and filter are kept in the page's address, so Back and a refresh return to the same view.

| Table | Columns | Searches | Default sort |
|---|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, industry, website | Name, A to Z |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name, email, phone, job title, organization | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Name, organization, main contact, stage | Close date, latest first |

The Contacts table has a status filter above it: All, Leads, Qualified and Customers, each with its count. The add form uses the filtered status as the new contact's status, so "New contact" while Leads is selected adds a lead.

A late deal's row shows its close date in the alert colour, with a "Late" label beside it.

## Forms

- Adding and editing use the same form, in a dialog. The add form's title is "New deal", and the edit form's is "Edit deal".
- **Field order:**
  - Organization: Name, Website, Industry, Notes.
  - Contact: Name, Email, Phone, Job title, Organization, Status.
  - Deal: Name, Main contact, Organization, Stage, Value, Probability, Close date.
  - Activity: Type, Description, Happened, Follow-up date.
- The organization and contact pickers can be searched by typing, and they show the first 50 matches. Each picker has a "None" option where the field is optional.
- Date fields are buttons that show "15 Dec 2026" and open a calendar. The browser's own date field isn't used, because Chrome shows it in the computer's regional format, such as 12/15/2026. The Happened field has a calendar for the date and a text field for the time ("14:30").
- Value fields have a $ before the number, and the probability field has a % after it.
- When a field is wrong, a message appears under it when the user tries to save, for example "Enter a name", "Enter a valid email address", "Choose a main contact", "Enter a value of $0 or more", "Enter a probability from 0% to 100%", "The time can't be in the future" or "Enter your name". The API returns the same messages.
- The buttons are "Add deal" (or "Save changes" when editing) and "Cancel". Enter saves (except in a text box with several lines) and Esc closes the dialog.

## Messages, loading and errors

- **Messages** appear briefly at the bottom right, for example "Organization added", "Deal deleted" or "Couldn't save the deal. Try again." Messages never use exclamation marks.
- **Not allowed:** when the server refuses something the person's role doesn't allow, the message is "Your role doesn't allow this. Ask an admin if you need it." ([When a role changes or a person is deleted](RBAC.md#when-a-role-changes-or-a-person-is-deleted)).
- **Loading:** grey placeholder shapes in the layout of the content, never a blank screen. They show while data comes over the internet, usually only for a moment.
- **Server not responding:** a banner across the top says "Accountable isn't responding. Check your internet connection, or try again in a minute." With `npm run dev`, it says "Accountable isn't responding. Check that npm run dev is still running." It goes away once the server answers again.
- **Empty states:** a short sentence and the add button, for example "No deals yet." with "New deal".
- **Browser console:** no errors or warnings in normal use.
