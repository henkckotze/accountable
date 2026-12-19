# Intent: Implement Role-Based Access Control (RBAC) and a User Administration system in this application. 

## Problem

Accountable only has one user.

## Proposed outcome

### 1. User Roles & Permissions
Add a `role` field to the user model/table with three strict levels. A person who first signs in without a role set for them in Add User (section 3) starts as `read_only`:
- **`admin`**: Full system access, including managing users (create, update roles, delete) and all read/write operations.  (the current logged in user should have admin access)
- **`read_write`**: Can create, edit, and delete standard application data, but cannot access user management or admin settings.
- **`read_only`**: Can view data across the app, but cannot create, modify, or delete any records.

### 2. Backend & Security Enforcement
- **Database Migration**: Create and apply the necessary schema migration to store user roles. The migration makes every real person already recorded in `users` an `admin` (today that's the one real user), so nobody is locked out. The sample data's made-up teammates are left out of that: the sample data gives them fixed roles instead (Maya Ortiz `admin`, Sam Patel `read_write`, Priya Nair and `jordan@accountable.example` `read_only`), so the tests can sign in through the stand-in for Supabase Auth as each role.
- **Middleware / Guards**: Enforce role permissions on all API routes/server actions—do not rely solely on frontend hiding. Return `403 Forbidden` when a user lacks the required role.
- **Safeguards**: Prevent an `admin` from deleting their own account or demoting themselves if they are the last remaining admin in the system.

### 3. Admin Dashboard UI (`/admin/users`)
Build a clean user management page accessible only to `admin` users (redirect non-admins):
- **User List**: Display a table of all users showing name/email, current role badge, and date created.
- **Add User**: A modal or form allowing admins to add a person by email address and assign their initial role (`admin`, `read_write`, or `read_only`). This sets the role only: the person's account is still made in Supabase's dashboard, as today, and they get that role the first time they sign in. Until then the list shows them as not signed in yet. The app holds no Supabase secret key.
- **Edit Role**: A dropdown or action menu on each user row to change their role in real time.
- **Delete User**: A delete button with a confirmation dialog. Deleting takes the person's access away: every API route refuses them and they leave the user list, but their row in `users` stays, so their name still shows on the records they added. Their Supabase account isn't touched, so the confirmation says to remove it in Supabase's dashboard too. Adding the same email address again gives them access back.

### 4. Frontend Role Awareness
- Hide or disable create/edit/delete buttons across the existing app UI when the logged-in user has the `read_only` role.
- Show the "User Management" navigation link only to `admin` users.


## Constraints

- No new dependencies unless the plan makes the case for one.

## Not in this change

- Creating, inviting or deleting Supabase accounts from Accountable, or setting anyone's password. Accounts are still made and removed in Supabase's dashboard.
- Deleting or reassigning the records a deleted person added.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the RBAC works (current user should have admin access). It signs in through the stand-in as the sample teammates, one per role.
3. Screenshots of the dashboard and the pipeline with the RBAC feature in menu (and screenshot of the RBAC UI).
