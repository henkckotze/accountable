# Spec: Activities and timelines

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Records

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

## Rules

### Follow-ups

- A follow-up that isn't done is **overdue** if its date is before today, and **due soon** if its date is today or within the 7 days after it. A follow-up due today is due soon, not overdue.
- Overdue and due-soon follow-ups show on the dashboard until they're marked done. Done can be undone.

### Timelines

All timelines show the newest entries first, ordered by when each entry happened. The 50 newest are shown, and "Show more" loads 50 more at a time.

- **Deal:** its activities and its stage changes.
- **Contact:** the activities logged on the contact, everything in the timelines of the deals where the contact is currently the main contact, and the contact's "Became a customer" entries. It's put together each time it's shown, so if a deal's main contact changes, the deal's activities and stage changes move to the new main contact's timeline and leave the old one's.
- **Organization:** every entry from the timelines of its contacts and its deals, each shown once.

When an entry belongs to a record other than the page's own, it's labelled with that record, for example "on Brightline renewal" or "with Sarah Chen", and the label links to the record.

## Screens

- **Log activity** sits at the top of a contact's or deal's timeline. It has a Note, Call or Email switch, a description box, Happened (now, unless changed) and an optional "Follow up on" date. In the description box, Enter starts a new line and Ctrl+Enter (Cmd+Enter on a Mac) saves. Saving adds the entry at its place in the timeline.
- **An activity entry** shows the type icon, the description, the date and time, who logged it, such as "Logged by Maya Ortiz" ([Who added and changed a record](common.md#who-added-and-changed-a-record)), and the record label where needed (see [Timelines](#timelines)). If it has a follow-up, it also shows a follow-up chip with its date and a checkbox to mark it done. When the follow-up is overdue, its date turns to the alert colour with the "Overdue" label beside it. When it's done, the chip reads "Done" with a tick, and unticking it undoes that. Edit and Delete icons appear on hover and on keyboard focus.
- **App entries** (stage changes and new customers) are shown smaller. A stage change has a dot in the new stage's colour.
- **Read only:** no Log activity, no Edit or Delete icons, and the follow-up chip has no checkbox ([What each role sees](RBAC.md#what-each-role-sees)).
