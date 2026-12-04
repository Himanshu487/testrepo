# TiA People API

## MongoDB Compass connection

1. Start the local MongoDB service.
2. Open MongoDB Compass.
3. Use this connection string:

```text
mongodb://127.0.0.1:27017
```

The API uses the `tia_people` database. The same connection is configured in `server/.env`.

## Run

```bash
npm install
npm run seed
npm run dev
```

Check the connection at `http://localhost:5000/api/health`. A connected setup returns `"database":"connected"`.

## Manager and HR access

Self-service sign-up always creates an `EMPLOYEE` account for the employee portal. HR access is never selectable in the sign-up form. Create the account through the app first, then promote a trusted account from the project root:

```bash
npm run set-role --workspace server -- employee@example.com HR_ADMIN
```

Supported roles are `EMPLOYEE`, `MANAGER`, and `HR_ADMIN`. HR administrators see the HR administration view, the company employee directory, employee activity records, and the approval queue. HR decisions update the employee's request or document status and send a portal notification. Sign out and back in after changing a role.

To set up the company manager account, first create `manager@tangentia.com` through the employee sign-up page, then run:

```bash
npm run set-manager --workspace server -- manager@tangentia.com
```

This promotes the account to `MANAGER` and assigns the existing employee records to it. New employee sign-ups are then attached to this manager automatically. Managers can review team leave and employee goals, and the My team page lists employees currently on approved leave.

For production or CI, set `REQUIRE_MONGODB=true` so the API exits instead of using the development fallback when MongoDB is unavailable.
