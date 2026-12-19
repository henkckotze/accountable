# Spec: Deals

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Record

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

## Rules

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
6. **Moving from Won or Lost to an open stage:** only rules 1 and 2 apply. The close date and the main contact's status stay as they are. Changing them back would mean guessing what the user wants, and the contact may be a customer because of other deals. If the close date has passed, the reopened deal shows as late, which prompts the user to set a new expected date, and a message after the move says so ([Pipeline](pipeline.md)).
7. On the board, the card goes where it was dropped. A stage changed in the edit form moves the card to the top of its new column.

Moving a card within its own column changes only its place in the column. It adds no timeline entry and doesn't change the probability. Saving a deal with the stage it already has adds nothing.

### Creating a deal at Won or Lost

A deal can be created at Won or Lost. The form fills in today as the close date, and the user can change it. A deal created at Won makes its main contact a customer and adds a "Became a customer" entry to the contact's timeline, as in rule 3. It gets no "Moved from" entry, because it didn't move.

### Late deals

- A deal is **late** when its stage is open and its close date is before today.

### Expected revenue

A deal's expected revenue is its value times its probability divided by 100. Totals add up the exact amounts and are rounded to whole dollars only when they're shown. The API sends exact amounts, and only the frontend rounds.

## Screens

- **List:** the main table ([The three main tables](common.md#the-three-main-tables)).
- **Deal page:**
  - A header with the name, stage badge, "Late" label if the deal is late, Edit and Delete. Under it, the "Added by" line ([Who added and changed a record](common.md#who-added-and-changed-a-record)).
  - A stage track showing New, Qualified, Proposal, Negotiation, then Won or Lost, with the current stage marked. It's for display only. The stage is changed on the board or in the edit form.
  - Figures: value, probability, expected revenue and close date.
  - The organization and main contact, as links.
  - **Timeline:** with Log activity at the top.
- Read only people don't see Edit, Delete or Log activity ([What each role sees](RBAC.md#what-each-role-sees)).
