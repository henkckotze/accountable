# Spec: Organizations

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Record

A company we do business with. An organization has many contacts and many deals.

| Field | Required | Rules |
|---|---|---|
| Name | Yes | Up to 200 characters. Names don't have to be unique. |
| Website | No | If the user leaves out `https://`, it's added. Shown without it, as a link that opens in a new tab. |
| Industry | No | Free text. The field suggests the industries already in use, each once and A to Z, so they stay consistent. Spellings that differ only in upper and lower case count as one. |
| Notes | No | Several lines, up to 5,000 characters. |

## Screens

- **List:** the main table ([The three main tables](common.md#the-three-main-tables)).
- **Organization page:**
  - A header with the name, industry, website, Edit and Delete, and three figures: open value, expected revenue and revenue won (all time). Under it, the "Added by" line ([Who added and changed a record](common.md#who-added-and-changed-a-record)).
  - Notes, if there are any.
  - **Contacts:** each contact's name, job title, status and email, sorted by name, with an "Add contact" button that fills in this organization.
  - **Deals:** each deal's name, stage, value and close date, with open deals first and then by close date. An "Add deal" button fills in this organization.
  - **Timeline:** in a column on the right, newest first, across the organization's contacts and deals. There's no Log activity button here, because activities are logged on a contact or a deal.
- Read only people don't see Edit, Delete, "Add contact" or "Add deal" ([What each role sees](RBAC.md#what-each-role-sees)).
