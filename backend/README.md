# RealityLens API

Node 22+ web service for Render with a dedicated Neon Postgres database. The static frontend runs on the existing RealityLens Site. The browser performs all inference. Only opted-in notes, timestamps, stars, and opaque file identifiers reach the API.

## Running backend

The RealityLens Neon project has the review table and role on its production and review-api-checks branches. The deployed reviews function uses index.mjs with the same handler and queries as the Render service. The browser talks directly to its HTTPS endpoint. The public endpoint is recorded in frontend/dist/cloud-config.js. The cloud key is per browser profile. Sync is off until enabled.

To rebuild the function package, run `npm ci` then `python3 package-function.py /tmp/reviews.zip`. Deploy that zip as the reviews function with the Node 24 runtime and APP_ORIGIN set to the exact frontend origin. Use the branch-specific review_app Neon connection string for the write-only REVIEW_DATABASE_URL secret. No credentials are packaged.

## Moving to Render

The live API currently runs on Neon Functions. A Render deployment can use the same production table. No data transfer or separate PostgreSQL instance is needed. Keep the current endpoint active until the new service passes verification.


1. Use only the isolated Neon project **RealityLens** in AWS Ohio, database `realitylens`. For a new installation only, run `001_reviews.sql` on `review-api-checks` first. Create the `review_app` role with database-scoped read/write access. Use that role for runtime queries. Apply the same migration and role on `production` after testing.
2. Connect this repository to Render and set the service root to `backend`. No database URL or browser access key belongs in source control.
3. In the new Render **RealityLens** workspace use the [root Blueprint](../render.yaml), or create a free Ohio Node web service with `npm ci --omit=dev`, `npm start`, and health path `/healthz`. Set `DATABASE_URL` in Render using the production review_app connection string from Neon. Keep `APP_ORIGIN` equal to the exact HTTPS frontend origin in render.yaml with no trailing slash.
4. Check `GET /healthz` for process health and `GET /readyz` for database and schema readiness. Verify the browser origin can preflight `/v1/reviews` with authorization and content-type. The service can take a minute to start after idling.
5. In the frontend, set `apiOrigin` in dist/cloud-config.js to the verified HTTPS Render origin without a trailing slash. Run `node tests/probe-cloud.mjs https://example.onrender.com` from the frontend against the actual service URL to verify the API, then publish dist. An empty origin disables all sync calls and hides the control.
6. Enable Cloud sync, add a note, wait for Synced, reload the page, and verify the restored note. For imported media reimport the original file with the same name, size and modification time.

## Verification

Run `npm ci` and `npm test`. Tests use temporary loopback ports and in-memory PostgreSQL. Only when REVIEW_TEST_URL is explicitly provided does the suite also write a synthetic review and remove it on the supplied test database. The separate check-db.mjs accepts a connection string via secure stdin. Without the test argument it only checks the database name.

## Data and access

A random 256-bit browser key grants access to one browser's reviews. The server stores its SHA-256 digest. Browser keys are not account logins. Anyone with access to that browser profile can use its cloud space. Use **Delete cloud copy** before clearing site data. Clearing the browser key alone loses access without removing the data. Turning sync off keeps the cloud copy. Notes are stored in Postgres as readable text. Avoid sensitive content. There is no video, thumbnail or inference upload.

GET /v1/reviews reads the current document. PUT includes the previous revision and a reviews object. DELETE includes only the revision. Each request requires a bearer key. Concurrent stale saves return 409. Unsaved changes stay in the tab. Export them before reloading. The API limits requests to 256 KiB, 256 files and 500 notes per file, and includes a process-local rate limit. This is an anonymous demo service. For a public high-volume rollout add account-based authentication, persistent abuse controls, and a retention policy.
