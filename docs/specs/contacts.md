# Spec: Contacts

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Record

A person we deal with. A lead is a contact with the Lead status, so there's no separate list of leads.

| Field | Required | Rules |
|---|---|---|
| Name | Yes | One field for the full name, up to 200 characters. |
| Email | No | Must look like an email address. Shown as a `mailto:` link, on the contact's page and in the Contacts table. |
| Phone | No | Free text. Shown as a `tel:` link, on the contact's page and in the Contacts table. The link keeps only what a phone dials (digits, `+`, `*` and `#`). Text with no digits, such as "Ask at reception", is shown without a link. |
| Job title | No | Up to 200 characters. |
| Organization | No | Any organization. |
| Status | Yes | Lead, Qualified or Customer. New contacts start as Lead, or as the status the Contacts list is filtered by. |

## Screens

- **List:** the main table ([The three main tables](common.md#the-three-main-tables)), with the status filter.
- **Contact page:**
  - A header with the name, status badge, job title and organization (as a link), email, phone, Edit and Delete. Under it, the "Added by" line ([Who added and changed a record](common.md#who-added-and-changed-a-record)).
  - **Deals:** the deals where this contact is the main contact, with each deal's stage, value and close date. An "Add deal" button fills in this contact as the main contact, and their organization.
  - **Timeline:** in a column on the right, with Log activity at the top.
- Read only people don't see Edit, Delete, "Add deal" or Log activity ([What each role sees](RBAC.md#what-each-role-sees)).
