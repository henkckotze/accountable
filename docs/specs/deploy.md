# Spec: Deploying

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index. The settings are in [Settings](architecture.md#settings).

The team uses one Accountable, which runs on Render and keeps its data and sign-ins on Supabase. Both are set up by hand, once, and the repo holds no secret for either.

## The team's Supabase project

- A free Supabase project holds the team's Postgres database and the people who can sign in.
- `DATABASE_URL` is the session pooler's connection string from Supabase's Connect dialog, on port 5432. The direct connection is IPv6 only on the free plan, and Render can't reach it. The database password uses only letters and numbers, because characters such as `@ : / ? # %` would break the address.
- `SUPABASE_URL` is the project's address, and `SUPABASE_PUBLISHABLE_KEY` its publishable key.
- The project signs its tokens with its JWT signing keys, which new projects use by default, and not with the legacy JWT secret. The backend checks tokens with the public half of those keys ([Checking sign-in](architecture.md#checking-sign-in)). A project still on the legacy secret publishes no keys, so every request would be refused, and the backend's log says why. The keys are on the JWT signing keys page of the project's settings, where an older project can move to them with "Migrate JWT secret".
- Sign-ups are turned off ("Allow new users to sign up"), because the publishable key is public by design: with sign-ups on, anyone could make an account. People's accounts are made under Authentication, Users, with an email address and a password, and removed there too. An admin also adds each person on Accountable's Users page, with their role, and deletes them there when they leave ([Roles and users](RBAC.md)). If the last admin's account is ever removed here, someone with access to this project sets another person's `role` to `admin` in the `users` table, in the Table Editor ([Keeping an admin](RBAC.md#keeping-an-admin)).
- Row-level security is on for every table, so Supabase's Data API gives the publishable key nothing ([Database tables](architecture.md#database-tables)).
- The database has no tables until the built app first starts against it. Then it creates them and loads the sample data ([Sample data](sample-data.md)).
- Only the built app, through `npm start` or on Render, uses this database. `npm run dev`, `npm run seed` and the tests never do.

## Render

- Accountable runs as one web service on Render's free plan, described by `render.yaml` at the root of the repo. It answers at the service's `onrender.com` address, such as `https://accountable.onrender.com`.
- **Build:** installs the npm packages, builds the frontend, and installs the Python packages with uv.
- **Start:** runs the backend with Uvicorn on Render's port (`PORT`). The backend brings the tables up to date, loads the sample data into a new database, and serves the built frontend and the API from the one address ([The built app](architecture.md#the-built-app)).
- `render.yaml` sets:
  - the region, the Render region nearest the Supabase project, because every query crosses between the two. It can't be changed once the service exists;
  - Python 3.12, with `PYTHON_VERSION`, because Render's default is newer than the version `pyproject.toml` needs, and Node.js 24, with `NODE_VERSION`;
  - `/api/health` as the health check;
  - `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` by name only, with no values, so they're entered in Render's dashboard when the service is set up and never written in the repo.
- `render.yaml` has no `branch:` line, so the service deploys the branch chosen when it's set up, `main`. Each push to `main` deploys once CI passes on it ([CI](tooling.md#ci)), and never if CI fails.
- On the free plan, the service sleeps after 15 minutes without visits. The next visit wakes it, which takes about a minute.
