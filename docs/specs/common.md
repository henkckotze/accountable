# Spec: Common to every area

What every area shares: the fields every record has, deleting, formats, the layout and navigation, the three main tables, forms, and messages, loading and errors. Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Fields every record has

Every record also has `id`, `created_at` and `updated_at`, which are set by the server.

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

## Formats

| What | Shown as |
|---|---|
| Date | 15 Dec 2026 |
| Date and time | 15 Dec 2026, 14:30, on the 24-hour clock, in the computer's local time |
| Month | Dec 2026. Chart axes show "Dec", and add the year on the first tick and on each January. |
| Money | $12,500. Whole dollars, always with the $ sign. Chart axes can shorten it to $250K or $1.2M. |
| Percentage | 75% |
| Count | 1,204 |

Dates read this way everywhere, including in date fields ([Forms](#forms)). Dates are never relative, so the app never says "2 days ago". Labels such as "Late" or "Overdue" appear next to the date, never in place of it.

## Layout and navigation

- A Midnight top bar, 64px tall, holds the wordmark in white on the left and the five sections in Sea Mist: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is a Sea Green pill with Midnight text. There's no line under the bar. Using a top bar leaves the pipeline the full width of the window for its six columns. At the right end of the bar, the mode button switches between light and dark mode ([Dark mode](visual-design.md#dark-mode)).
- Each page starts with a header: the page title, the number of records where it helps, and the main button, such as "New deal".
- The app has a light mode, which is the default, and a dark mode ([Dark mode](visual-design.md#dark-mode)). It's designed for a laptop or desktop screen. The screens are designed for 1440 x 900 and work well from 1280 pixels wide. In narrower windows, the board scrolls sideways.
- Addresses: `/` (dashboard), `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`. Opening an address for a record that doesn't exist shows "This deal doesn't exist. It may have been deleted.", with a link back to the list.

## The three main tables

Organizations, Contacts and Deals are the app's tables, and they all work the same way. The short lists on a record's page, such as an organization's contacts, are plain lists with no search or pages. They're sorted as [Organizations](organizations.md#screens), [Contacts](contacts.md#screens) and [Deals](deals.md#screens) say, and each item opens its record.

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
- When a field is wrong, a message appears under it when the user tries to save, for example "Enter a name", "Enter a valid email address", "Choose a main contact", "Enter a value of $0 or more", "Enter a probability from 0% to 100%" or "The time can't be in the future". The API returns the same messages.
- The buttons are "Add deal" (or "Save changes" when editing) and "Cancel". Enter saves (except in a text box with several lines) and Esc closes the dialog.

## Messages, loading and errors

- **Messages** appear briefly at the bottom right, for example "Organization added", "Deal deleted" or "Couldn't save the deal. Try again." Messages never use exclamation marks.
- **Loading:** grey placeholder shapes in the layout of the content, never a blank screen. With the app running locally, they should rarely be seen.
- **Server not responding:** a banner across the top says "Accountable isn't responding. Check that npm run dev is still running." It goes away once the server answers again.
- **Empty states:** a short sentence and the add button, for example "No deals yet." with "New deal".
- **Browser console:** no errors or warnings in normal use.
