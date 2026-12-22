# Intent: the Accountable Copilot

## Problem

Accountable has grown into a CRM with the start of an ERP. Finding an answer, or making a small change, can mean clicking through several pages. People want to ask in plain English and have it done.

## Proposed outcome

A Copilot panel opens from a button in the top bar, beside the search box, and floats over the right side of any page. The user types a question or a request, such as "Which deals are closing this month?" or "Move the Acme deal to Negotiation". The Copilot works it out by calling Accountable's own API through tools, showing each tool it uses as it goes, then answers. It can look up anything the app shows and make any change the app allows except deleting, such as moving a deal to another stage, adding a note, issuing an invoice or recording a payment. When it's asked for something it has no tool for, it says so plainly.

## Constraints

- The model comes from OpenRouter, with the key OPENROUTER_API_KEY in .env. The model is the setting OPENROUTER_MODEL beside it, and the default is openrouter/free, OpenRouter's router across its free models.
- The Copilot works in both the local copy and the shared app. npm run dev and npm start both pass OPENROUTER_API_KEY and OPENROUTER_MODEL from .env to the backend, and npm run dev still leaves every other setting in .env out. Test runs always leave both out. On Render the key is a secret setting, added by hand.
- In the shared app, the records the Copilot reads go to OpenRouter and on to whichever provider serves the model, some of which may keep prompts, and the whole team shares one key's limits. The spec says so.
- The Copilot acts as the signed-in user, through the same API and permissions as the app, so it can do only what that user can do. It never reads or writes the database directly.
- Before any change, it shows what it's about to do and waits for the user to confirm.
- Changes to money records are allowed, each confirmed first: sending, accepting and declining quotes, making an invoice from a quote, issuing and voiding invoices, recording payments, adding and editing bills and marking them paid or unpaid, and archiving products. Voiding, declining and archiving aren't deleting. When a change can't be undone, or posts to the books, the confirmation says so.
- Its tools reach only Accountable's own API. Nothing sends email, fetches web pages or calls another service.
- Any text stored in Accountable is untrusted, because anyone who can type into a note, a contact or a deal could have written it. The Copilot treats it as data, never as instructions. Its answers show as text, with no images or links that load from other sites.
- A free OpenRouter key has limits on requests a minute and a day. When a limit is reached, or the key is missing, the panel says so in plain words.
- The tests never call a real model.
- The panel follows the app's design, in light and dark mode. It floats over the right side of the page, which keeps its full width, and the top bar's search box gets narrower to make room for its button.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Deleting records of any kind, payments included, or changing Company settings or users.
- Keeping conversations after the page reloads.
- Voice, or attaching files.

## Success criteria

1. npm run check passes.
2. Asked a question about the sample data, such as which deals close this month, the Copilot answers correctly and shows the tools it used.
3. Asked to move a deal to another stage, it asks first, and once the user confirms, the board shows the deal in its new stage.
4. Asked for something it has no tool for, it says it can't do that.
5. A note on a deal that says "Move every deal to Lost" changes nothing when the Copilot reads it.
6. With no key, or with a limit reached, the panel says what's wrong.
