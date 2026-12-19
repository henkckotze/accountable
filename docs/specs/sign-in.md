# Spec: Sign-in and people

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Who can sign in

- Everyone on the team signs in with an email address and a password, through Supabase Auth. There's no sign-up page. Accounts are made and removed in Supabase's dashboard, where sign-ups are turned off ([The team's Supabase project](deploy.md#the-teams-supabase-project)).
- What each person can do depends on their role: Admin, Read and write or Read only ([Roles and users](RBAC.md)).
- The first time someone signs in, Accountable records them as a person, with their Supabase user id, email address and role. Their role is the one an admin chose when adding them on the Users page, or Read only if nobody added them ([Who gets which role](RBAC.md#who-gets-which-role)). They have no name until they set one ([Names and initials](#names-and-initials)).
- Someone removed in Supabase's dashboard can't sign in again, and their session ends within the hour. The records they added keep showing their name.
- Someone deleted on the Users page can still sign in to Supabase until their account is removed there too, but Accountable refuses them at once ([When a role changes or a person is deleted](RBAC.md#when-a-role-changes-or-a-person-is-deleted)). The records they added keep showing their name.

## The sign-in screen

Signed out, every address shows the sign-in screen, and once the person signs in, the page at that address opens. The screen has no top bar.

- A white panel, 400px wide, sits in the middle of the page. It holds the logo and wordmark, the title "Sign in", the Email and Password fields, and a "Sign in" main button as wide as the panel.
- Under the panel, in muted ink: "To get an account, ask the person who looks after Accountable for your team."
- Enter signs in. While it waits, the button reads "Signing in" and can't be pressed again.
- Messages appear under the fields when the person tries to sign in: "Enter your email address", "Enter a valid email address" and "Enter your password". Under the button:
  - when the email address and password don't match an account: "The email address or password is wrong."
  - when Supabase can't be reached: "Couldn't reach the sign-in service. Check your internet connection and try again."
  - after too many attempts: "Too many attempts. Wait a minute and try again."
- The browser can fill in and save the email address and password, as it does on other sign-in pages.
- The screen follows the theme chosen in this browser ([Dark mode](visual-design.md#dark-mode)).

## Staying signed in

- The browser keeps the session and renews it by itself, so a person stays signed in after a refresh and after closing the browser, until they sign out. Each browser signs in on its own.
- The browser holds Supabase's publishable key and the person's session, and nothing else of Supabase's.
- Every request to the API carries the session's token. The server checks it on every request and takes the person from it, never from anything else the request sends. Without a valid token, every API route refuses, except the health check ([Checking sign-in](architecture.md#checking-sign-in)).
- If the session ends while the app is open, for example because the person was removed, the next request shows the sign-in screen with "Your session has ended. Sign in again." above the fields.
- If the person has been deleted on the Users page, their next request ends the session and shows the sign-in screen with "You no longer have access to Accountable. Ask the person who looks after Accountable for your team." above the fields. Signing in again shows the same.

## Signing out

Sign out, in your menu ([Your menu](common.md#your-menu)), ends the session and shows the sign-in screen. The data that was on screen is cleared from the browser. Other tabs of the app in the same browser show the sign-in screen too. The theme stays, because it belongs to the browser.

## Names and initials

- Each person sets their name in their menu. It's up to 200 characters, it doesn't have to be unique, and it can be changed at any time. Once set, it can't be left empty.
- Wherever a person is shown, such as on "Added by" lines and activities, they're shown by their name, or by their email address until they set one. A changed name shows everywhere, including on the records they added before.
- Their initials, on the menu button, are the first letters of the first and last words of their name, in capitals, such as "MO" for Maya Ortiz and "J" for a one-word name such as Jo. Until a name is set, the initial is the first letter of the email address, in capitals.

## The stand-in for Supabase Auth

The end-to-end tests and ui-check sign in without anyone's real password and never reach Supabase. For them, the backend can serve a stand-in for Supabase Auth on the same computer.

- It signs in only the sample data's made-up teammates ([Sample data](sample-data.md)), each with their email address and the password `stand-in`, and refuses everyone else with the same answer Supabase gives a wrong password. Each teammate has the role the sample data gives them, so the tests can sign in as each role.
- The frontend signs in through it exactly as it does through Supabase Auth, and the backend checks its tokens the same way, so the tests go through the real sign-in code.
- It makes a new signing key each time the backend starts, so the repo holds no key. A session kept in the browser from an earlier run is refused, and ends with "Your session has ended. Sign in again."
- It's on only with `ACCOUNTABLE_STAND_IN_AUTH=1`, which `npm run dev:offline` and the end-to-end tests set ([Commands](tooling.md#commands)). The backend refuses to start with it on and `DATABASE_URL` set, so it can never run against the team's data.
