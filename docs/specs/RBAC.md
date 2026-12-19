# Spec: Roles and users

Each person has a role that decides what they can do, and admins manage people and their roles on the Users page. Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index. Signing in is in [Sign-in and people](sign-in.md), and the tables and routes behind this file are in [Architecture](architecture.md).

## Roles

There are three roles. Everyone sees every record, whatever their role. Roles decide only what a person can change.

| Role | Shown as | Can |
|---|---|---|
| `admin` | Admin | Everything Read and write can, and manage people on the Users page: add them, change their roles and delete them |
| `read_write` | Read and write | Add, edit and delete organizations, contacts, deals and activities, move deals on the board, and mark follow-ups done or not done |
| `read_only` | Read only | See every page and record, and change nothing |

Every role can set their own name and choose a theme in their menu ([Your menu](common.md#your-menu)), because those belong to the person, not to the team's records.

## Who gets which role

- **Added on the Users page:** an admin adds a person by email address and chooses their role ([The Users page](#the-users-page)). The person's account is still made in Supabase's dashboard, as before ([The team's Supabase project](deploy.md#the-teams-supabase-project)). They get the chosen role the first time they sign in.
- **Not added on the Users page:** someone with a Supabase account whom no admin has added starts as Read only the first time they sign in. An admin can change their role afterwards.
- **When roles came to Accountable:** everyone already recorded in `users` became an Admin, so the person or people already using Accountable kept everything they could do. The made-up teammates are the exception: they have fixed roles ([Sample data](sample-data.md)).
- Email addresses are matched without regard to upper and lower case, and without spaces at either end.

## What each role sees

Read only people don't see the controls they can't use. The controls are hidden, not greyed out, so the screens stay clean.

- **The three main tables:** no "New" button above the table, and no Edit or Delete icons on the rows ([The three main tables](common.md#the-three-main-tables)). An empty table shows only its sentence, such as "No deals yet."
- **Record pages:** no Edit or Delete in the header, no "Add contact" or "Add deal" buttons, and no Log activity. Activity entries have no Edit or Delete icons.
- **Follow-ups:** the follow-up chip shows its date, the "Overdue" label and "Done" as before, with no checkbox. On the dashboard, the Follow-ups panel lists the same items without their checkboxes.
- **Pipeline:** no "New deal" button and no "+" in the column headers. Cards can't be dragged, with the mouse or the keyboard. Clicking a card, or pressing Enter on it, still opens the deal.
- **The top bar:** the Users link shows only for admins ([Layout and navigation](common.md#layout-and-navigation)).

Read and write people see everything except the Users link and the Users page.

## On the server

The server enforces every role. Hiding a control only keeps the screens tidy.

- Every route that reads is open to every role. Every route that adds, edits, deletes or moves a record, or marks a follow-up done, needs Admin or Read and write. The `/users` routes need Admin. `PATCH /me`, which sets your own name, is open to every role.
- A request the person's role doesn't allow is refused with 403, and nothing changes ([API](architecture.md#api)).
- The server reads the person's role from `users` on every request, in the same lookup that records them ([Checking sign-in](architecture.md#checking-sign-in)). So a changed role applies from the person's next request.

## When a role changes or a person is deleted

- **A changed role** applies from the person's next request, straight away. Their screen catches up when they refresh the page, or as soon as they try something their new role doesn't allow. Then "Your role doesn't allow this. Ask an admin if you need it." appears, and the app reloads their role, so the controls they can't use disappear. An admin who's made Read only or Read and write while on the Users page is taken to the dashboard.
- **A deleted person** is refused by every API route, apart from the health check. If they have the app open, their next request ends their session, and the sign-in screen shows "You no longer have access to Accountable. Ask the person who looks after Accountable for your team." above the fields. Their Supabase account isn't touched, so they can still sign in to Supabase. If they do, Accountable shows the same screen and message.
- A deleted person's row in `users` stays, so their name still shows on the records they added ([Who added and changed a record](common.md#who-added-and-changed-a-record)).

## Keeping an admin

Accountable always has at least one admin who can sign in to it, so the team is never locked out of managing people.

- An admin can't delete themselves. Another admin can delete them.
- An admin can't change their own role while they're the only admin. Once someone else is an admin, they can.
- So the only way to have no admin is for the last admin's account to be removed in Supabase's dashboard. Then nobody can manage people until someone with access to the Supabase project sets a person's role to `admin` in the `users` table, in Supabase's Table Editor ([The team's Supabase project](deploy.md#the-teams-supabase-project)).

## The Users page

At `/admin/users`, for admins only. Anyone else who opens the address is taken to the dashboard, and the address becomes `/`.

- **Header:** "Users", the number of users, and a "New user" main button.
- **Under the header**, in muted ink: "Accounts are made in Supabase's dashboard. A person's role here decides what they can do in Accountable."
- **The table**, in a white panel, lists everyone who can use Accountable and everyone added who hasn't signed in yet. Deleted people aren't listed. With about 10 people, it's a plain table with no search or pages, sorted A to Z by name, or by email address for people with no name.

| Column | Shows |
|---|---|
| Name | The person's name, or their email address until they set one. Your own row adds "You" in muted ink. Someone who hasn't signed in yet shows "Not signed in yet" in muted ink. |
| Email | Their email address |
| Role | A badge: Admin, Read and write or Read only ([Colours](visual-design.md#colours)) |
| Added | The date they were added on this page, or the date they first signed in if nobody added them |

- **Each row** ends with two icon buttons, with tooltips, as the main tables do:
  - **Change role** opens a menu with Admin, Read and write and Read only, with a tick beside the current role. Choosing one saves it straight away and shows "Sam Patel is now Read only." On your own row, while you're the only admin, the other two roles can't be chosen, and the menu says "You're the only admin, so you can't change your own role."
  - **Delete** (bin) asks first ([Deleting a user](#deleting-a-user)). On your own row it can't be pressed, and its tooltip says "You can't delete yourself."
- The page reloads the list after every change, like the rest of the app.

### Adding a user

"New user" opens a dialog titled "New user", with two fields and a note:

- **Email**, required.
- **Role**, a switch with three choices side by side, Admin, Read and write and Read only, starting at Read only.
- A note in muted ink: "Make their account in Supabase's dashboard too, with the same email address. They'll get this role the first time they sign in."

The buttons are "Add user" and "Cancel". Saving shows "User added", and the person appears in the table, marked "Not signed in yet". The field messages are "Enter an email address", "Enter a valid email address" and "This person is already a user". Adding the email address of a deleted person gives them access back, with the chosen role, and they appear in the table as before.

### Deleting a user

| Deleting | The dialog says |
|---|---|
| A person who has signed in | "Delete Sam Patel? They won't be able to use Accountable any more. Their name stays on the records they added. Remove their account in Supabase's dashboard too." |
| Someone who hasn't signed in yet | "Delete jo@example.com? They haven't signed in yet. If they have an account in Supabase, they'll start as Read only when they do." |

The buttons are "Delete user", in the delete colour, and "Cancel". Deleting shows "User deleted".
