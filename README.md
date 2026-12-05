# DELITRACK

## Deploy the backend to Railway

The backend is in the repository root so Railpack can detect the Node.js
application. Railway can use the default build and the `npm start` start
command declared in `package.json`.

Set these variables in the Railway service before deploying:

- `JWT_SECRET`: a random secret of at least 32 characters.
- `ADMIN_USER` and `ADMIN_PASS`: the initial administrator credentials.
- `DB_PATH`: the database file path (for example, `/data/delitrack.db`).

For persistent data, attach a Railway volume at `/data` and set
`DB_PATH=/data/delitrack.db`. Optional shift settings are `SHIFT_START`,
`SHIFT_END`, and `TZ_NAME`.

The service responds to `GET /` with a JSON health response. The Android app
source and build assets are in `delitrack.zip`; they are not needed to build or
run the backend.