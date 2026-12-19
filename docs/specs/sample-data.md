# Spec: Sample data

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

The sample data belongs to a generic small B2B business that sells services and equipment to other businesses. All of it is made up. The company and people names aren't real, and the websites and email addresses use the reserved `.example` domain, such as `harbourline.example`. Dates are set relative to the day the data is loaded. Everything else comes out the same every time.

| | About | Shape |
|---|---|---|
| Teammates | 4 | Made-up people on the team that sells: Maya Ortiz, Sam Patel and Priya Nair, and one, `jordan@accountable.example`, who hasn't set a name, so the app shows the email address. Their email addresses use the `accountable.example` domain. Each has a fixed role, so the tests can sign in as each one ([Roles and users](RBAC.md)): Maya is an Admin, Sam is Read and write, and Priya and Jordan are Read only. They have no Supabase account, so they can't sign in, except through the stand-in for Supabase Auth ([The stand-in for Supabase Auth](sign-in.md#the-stand-in-for-supabase-auth)). |
| Organizations | 24 | Eight industries, such as Logistics, Manufacturing, Healthcare, Retail, Construction, Professional services, Education and Software. Most have notes. |
| Contacts | 90 | 40 leads, 22 qualified and 28 customers. Most belong to an organization, and about 8 don't. |
| Deals | 75 | 30 open (New 9, Qualified 8, Proposal 7, Negotiation 6). 4 of them are late, and the rest are due to close over the next 6 months. 30 were won, spread unevenly over the last 12 months, with at least one each month. 15 were lost. Values range from $2,000 to $150,000. A few have a probability set by hand. |
| Activities | 210 | Notes, calls and emails on most contacts and every deal. 5 follow-ups are overdue, 7 are due in the next 7 days, 6 are due later and 10 are done. |
| Stage history | One entry per move | Matches each deal's stage. For example, a won deal moved from New, through some of the open stages, to Won. Each deal's main contact usually belongs to the deal's organization. |
| Who added it | Every record | Each organization, contact, deal and activity was added by one of the teammates, and about a third were last changed by another. |

The sample data follows every rule in this spec: every won deal's main contact is a customer, and every lost deal has a stage it was lost from.

The team's database on Supabase starts with the same sample data, loaded when the built app first starts against it ([Deploying](deploy.md)), so the made-up teammates are listed on its Users page too. They can't sign in there, and an admin can delete them. Putting the sample data back in the local database with `npm run seed` keeps everyone who has signed in, with their names and roles, and everyone added who hasn't signed in yet, and puts back the teammates with their fixed roles.

A separate generator builds the **large data set** for the speed tests: 500 organizations, 2,000 contacts, 1,000 deals (about 400 open) and 5,000 activities, added by the same teammates.
