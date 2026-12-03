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

Create the account through the app first, then assign a trusted manager or HR role from the project root:

```bash
npm run set-role --workspace server -- employee@example.com HR_ADMIN
```

Supported roles are `EMPLOYEE`, `MANAGER`, and `HR_ADMIN`. Sign out and back in after changing a role.

For production or CI, set `REQUIRE_MONGODB=true` so the API exits instead of using the development fallback when MongoDB is unavailable.
