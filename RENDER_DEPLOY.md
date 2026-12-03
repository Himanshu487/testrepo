# Deploy TiA People on Render

The app runs as two Render services: a Node web service for the API and a static site for the Vite frontend. Keep the Atlas connection string on the API service only.

## 1. Create the API web service

In Render, create a **New + → Web Service** for this repository. Leave **Root Directory** blank if this repository's root contains the top-level `package.json`.

- Runtime: Node
- Build command: `npm install`
- Start command: `npm run start --workspace server`
- Health check path: `/api/health`

In the API service's **Environment** page, add:

| Key | Value |
| --- | --- |
| `MONGODB_URI` | Your MongoDB Atlas application connection string |
| `MONGODB_DB` | `tia_people` |
| `REQUIRE_MONGODB` | `true` |
| `CLIENT_ORIGIN` | The frontend's Render URL, for example `https://tia-people-ui.onrender.com` |

Render supplies `PORT` automatically. Don't set `MONGODB_URI` on the static site. Add the API service's outbound IP ranges from its **Connect → Outbound** panel to your Atlas IP access list.

## 2. Create the frontend static site

Create a **New + → Static Site** for the same repository, again leaving **Root Directory** blank:

- Build command: `npm install && npm run build --workspace client`
- Publish directory: `client/dist`

Add this environment variable to the static site:

| Key | Value |
| --- | --- |
| `VITE_API_BASE_URL` | The API service's public URL, for example `https://tia-people-api.onrender.com` |

Set the API's `CLIENT_ORIGIN` to the static site's public URL. Save environment changes and deploy both services again. Vite embeds `VITE_API_BASE_URL` into the static build, so changing it requires a new frontend build.

## 3. Confirm the deployment

Open `https://<your-api-service>.onrender.com/api/health`. It should return JSON with `"database":"connected"`. Then open the static site's URL and try signing in or creating an account.

Add environment variables in the Render Dashboard under **Service → Environment → Add Environment Variable**. Don't commit the Atlas URI to Git or paste it into `render.yaml`; the local `server/.env` is ignored by Git. Render applies environment changes on deploy. See [Render's environment-variable guide](https://render.com/docs/configure-environment-variables) and [Atlas connection guide](https://render.com/docs/connect-to-mongodb-atlas).
