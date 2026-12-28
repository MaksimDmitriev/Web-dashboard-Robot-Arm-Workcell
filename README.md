# Robot Arm Workcell Dashboard

This project lets you control a Hiwonder MasterPi robot arm from an Android
phone. The app sends commands to a server running on the robot, so you can move
the arm manually or run an automated pick-and-place cycle. The app also sends
events and crash reports to a web dashboard for troubleshooting.

This repository contains the web dashboard and the API that receives and stores
app reports. An iOS app is planned.

Related repositories

- [Android app](https://github.com/MaksimDmitriev/Mobile-Robot-Arm-Workcell)
- [Robot server](https://github.com/MaksimDmitriev/MasterPi-Hiwonder-Robot-Arm-Workcell)

The dashboard has two sections.

- **Events:** activity reported by the mobile apps, with a `params` column for event-specific key-value pairs.
- **Crashes:** crash reports from the Android/iOS apps. Send test reports through the API (see [API reference](#api-reference)).

Each section shows its database columns except for the client ID (`clientEventId` or `clientReportId`).

The page starts in your operating system's light or dark mode; the moon/sun button in the header switches theme and remembers your choice in the browser. It adapts to desktop, tablet, and phone widths.

The data lives in a PostgreSQL database, which starts empty and keeps its rows when the backend or your computer restarts.

## Run it

Install **Node.js 24** (the version CI uses) and **Docker Desktop**, then open a terminal in this folder:

```sh
npm install              # Also generates the Prisma client
cp .env.example .env     # The database address; .env is not committed
npm run db:up            # Start PostgreSQL in Docker. Docker must be launched before this step
npm run db:migrate       # Create the tables
npm run dev
```

Open **http://127.0.0.1:5173**. Keep the terminal running; press **Ctrl+C** to stop both processes. Next time, start Docker Desktop, then run `npm run db:up` and `npm run dev`.

The frontend uses port **5173**, the backend **3001**, and PostgreSQL **5432**. If a port is occupied, stop the other application first. Reports reload on page load or when you click **Refresh**; there is no live feed yet.

### Who can reach it

Vite's development server listens on port **5173** and forwards `/api/*` to NestJS. Run it on a trusted network during development. NestJS and PostgreSQL bind to `127.0.0.1` by default. For home Wi-Fi use, stop Vite and serve the built dashboard through Nginx as described below.

After changing `prisma/schema.prisma`, run `npm run db:migrate -- --name describe-your-change` to create and apply a named migration, then run `npx prisma generate` to refresh the client. To start over with an empty database, run `docker compose down -v` (this deletes all rows), then `npm run db:up` and `npm run db:migrate`.

To delete all rows but keep the tables, execute this command in a terminal while PostgreSQL is running in Docker:
```sh
docker compose exec db psql -U workcell -d workcell -c "TRUNCATE crashes, events;"
```

## Run over HTTPS on your home Wi-Fi

Nginx serves the built React files at `/` and forwards `/api/*` to NestJS on `127.0.0.1:3001`. The browser and Android app use the same HTTPS address. Reserve the dashboard computer's LAN IP in your router. The example below uses `192.168.1.100` and port `8443`, which a regular macOS user can bind.

1. From the [certificate repository](https://github.com/MaksimDmitriev/Self-signed-TLS-SSL-Certificate), run `./issue_cert.sh 192.168.1.100` with the dashboard computer's actual IP. This uses the existing CA and creates `robot.crt` and `robot.key` under that IP's directory. Keep the key outside this repository and readable only by the Nginx user. Keep the CA signing key on the issuing computer.
2. With Docker running, build the dashboard and start NestJS on loopback. Stop `npm run dev` first if it is running.

   ```sh
   [ -f .env ] || cp .env.example .env
   npm ci
   npm run build
   npm run db:up
   npx prisma migrate deploy
   API_HOST=127.0.0.1 PORT=3001 node --env-file=.env server/dist/main.js
   ```

3. In another terminal install Nginx (`brew install nginx` on macOS). Copy the example configuration and edit the copy.

   ```sh
   mkdir -p "$HOME/.workcell-dashboard"
   cp deploy/nginx.conf.example "$HOME/.workcell-dashboard/nginx.conf"
   ```

   Replace `DASHBOARD_IP` with the IP in the certificate, `DASHBOARD_DIST_PATH` with the absolute path to this repository's `client/dist`, and `CERTIFICATE_PATH` and `PRIVATE_KEY_PATH` with the two issued file paths. Replace `MIME_TYPES_PATH` with the path to Nginx's `mime.types` file, usually `$(brew --prefix)/etc/nginx/mime.types` on macOS or `/etc/nginx/mime.types` on Linux.

   ```sh
   nginx -t -p "$HOME/.workcell-dashboard/" -c nginx.conf
   nginx -p "$HOME/.workcell-dashboard/" -c nginx.conf -g 'daemon off;'
   ```

### Restore the Nginx configuration

A backup of `~/.workcell-dashboard/nginx.conf` is in the `.workcell-dashboard` subfolder of the [project’s Google Drive folder](https://drive.google.com/drive/folders/1swx2Kdf8nzsvWqeWB_8O44uJwS3p4XQ3). Restore the file to `~/.workcell-dashboard/nginx.conf`, check the LAN IP and local paths, and run the configuration test above before starting Nginx. The TLS certificate and private key must be available separately at the configured paths.

### Verify from another LAN device

- Trust the CA's public `root.crt` in the browser's trust store. Open `https://192.168.1.100:8443/` and check that both Events and Crashes load without a certificate warning. For a command-line check, run `curl --cacert /path/to/root.crt https://192.168.1.100:8443/api/crashes`.
- In Android, use the app build that trusts the existing CA for the dashboard IP and sends both kinds of telemetry over HTTPS. Set the dashboard IP and port to `192.168.1.100` and `8443` in Settings, including when upgrading from a saved port of `3001`. Send a test crash and an event from the phone, then refresh the corresponding dashboard pages and check for both records.
- From that other LAN device, `curl --connect-timeout 3 http://192.168.1.100:3001/api/crashes` should fail to connect. The dashboard API has no login, so keep port `8443` on your trusted LAN.

### Renew the dashboard certificate

Before expiry, move the existing IP output directory to a private location and run `./issue_cert.sh` again with the same IP and CA. Install the new certificate and key at the configured paths, validate with `nginx -t -p "$HOME/.workcell-dashboard/" -c nginx.conf`, then reload with `nginx -p "$HOME/.workcell-dashboard/" -c nginx.conf -s reload`. Clients can keep trusting the same `root.crt`.

## The architecture

```text
Browser: React page
    │ fetch('/api/crashes') or fetch('/api/events')
    ▼
Vite development server (5173) forwards /api requests
    ▼
NestJS HTTP API (3001)
    │ Prisma turns method calls into SQL
    ▼
PostgreSQL in Docker (5432)
```

The **frontend** runs in the browser and displays data. The **backend** runs separately in Node.js, validates input, and stores data in the **database**. They communicate with HTTP requests containing JSON (plain text representing objects and arrays).

When you add a report with `curl`:

1. `curl` sends a `POST /api/crashes` request with a JSON array of crashes.
2. Nest routes it to `addCrashes`, which checks every crash. If any crash breaks a rule, it answers 400 and saves nothing.
3. Prisma inserts the crashes in one SQL statement. A crash whose `clientReportId` is already stored is skipped.
4. When you click **Refresh**, React fetches `/api/crashes` again; Prisma reads the rows newest first and the table is redrawn.

The proxy forwards browser requests to the backend. This keeps the frontend code using `/api/...` without requiring cross-origin configuration.

### The home network

The diagram shows how the Android app connects to the robot and the dashboard API. The devices share the same home Wi-Fi, and your router assigns their addresses. The IP addresses shown are examples.

```text
                                   Shared home Wi-Fi

Robot 192.168.1.107           Phone                                  Dashboard computer 192.168.1.100
┌─────────────────────┐       ┌───────────────┐                      ┌────────────────────────────────────────┐
│                     │       │               │  Crashes and events  │   ┌────────────────────────────────┐   │
│ Robot API           │◀──────│ Android app   │─────────────────────────▶│ Nginx · HTTPS :8443            │   │
│ HTTPS :8000         │       │               │                      │   │                                │   │
└─────────────────────┘       └───────────────┘                      │   │ / serves the React dashboard   │   │
  HTTPS robot commands        ┌───────────────┐  Dashboard and data  │   │ /api/* → NestJS over loopback  │   │
                              │ Browser       │─────────────────────────▶│                                │   │
                              │               │                      │   └────────────────────────────────┘   │
                              │               │                      │                   ▼                    │
                              └───────────────┘                      │   ┌────────────────────────────────┐   │
                                                                     │   │ NestJS · 127.0.0.1:3001        │   │
                                                                     │   └────────────────────────────────┘   │
                                                                     │                   ▼                    │
                                                                     │   ┌────────────────────────────────┐   │
                                                                     │   │ PostgreSQL · 127.0.0.1:5432    │   │
                                                                     │   └────────────────────────────────┘   │
                                                                     └────────────────────────────────────────┘
```

Nginx, NestJS, and PostgreSQL run on the dashboard computer.

| From | To | Example address |
|---|---|---|
| Android app | Robot HTTPS API | `https://192.168.1.107:8000` |
| Browser | Nginx dashboard | `https://192.168.1.100:8443/` |
| Browser and Android app | Telemetry API through Nginx | `https://192.168.1.100:8443/api/…` |
| Nginx | NestJS on the dashboard computer | `http://127.0.0.1:3001/api/…` |
| NestJS | PostgreSQL on the dashboard computer | `127.0.0.1:5432` |

## Why these tools?

| Tool | Its role in the project |
| --- | --- |
| React | Build the page using components and state. |
| TypeScript | Check data shapes and catch coding mistakes before running. |
| Vite | Run the frontend development server and build browser files. |
| Node.js | Run JavaScript outside the browser, including our API. |
| NestJS | Match HTTP requests to controller methods. It runs on Node.js. |
| PostgreSQL | Store the rows in tables, so they survive restarts. |
| Prisma | Describe the tables in one schema file, create SQL migrations from it, and query the database with typed TypeScript methods. |
| Docker | Run PostgreSQL in a container, without installing it on your computer. |
| Plain CSS | Style the page without adding a UI library to learn. |

Authentication and live updates are deferred.

## Read the code in this order

1. **`prisma/schema.prisma`** — the tables. Each `model` is a table, each line a column; `@id` marks the primary key and `@map` names the column in SQL. `prisma/migrations` holds the SQL that Prisma created from it.
2. **`server/main.ts`** — the API. `@Get` reads data, `@Post` accepts data, `@Controller` groups routes, and `@Module` registers the controller and the database service. The final function starts the server.
3. **`server/crash-validation.ts`** — the rules for crash reports sent to `POST /api/crashes`.
4. **`client/src/App.tsx`** — the page. Types describe records, `useState` remembers values, `useEffect` loads reports initially, and `loadReports` talks to the API. The returned JSX describes the screen. `{...}` inside JSX inserts JavaScript values.
5. **`client/src/theme.ts`** — the theme switch. A custom hook (`useTheme`) picks the starting theme, saves the person's choice in `localStorage`, and sets `data-theme` on the page so the CSS can follow it.
6. **`client/src/main.tsx`** — mounts the React component in the HTML page. `StrictMode` adds development checks; it can run the initial loading effect twice during development.
7. **`client/src/styles.css`** — colors for light and dark mode (`light-dark()` picks one of each pair), the desktop layout, and the tablet and phone layouts. The icons in `client/src/assets/icons` come from the Figma design; the theme icons are Material Symbols.
8. **`client/vite.config.mts`**, both **`tsconfig.json`** files, **`prisma.config.ts`**, **`docker-compose.yml`**, and **`package.json`** — development tooling, compiler options, the database container, and terminal commands.

We keep the routes together in one backend file for now. `DatabaseService` is the Prisma client that Nest shares between requests and closes when the server stops. The browser types describe the API's expected response; TypeScript does not validate network responses at runtime. The server explicitly validates incoming reports.

## API reference

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/crashes` | Every crash without a cursor, or one page with a cursor |
| POST | `/api/crashes` | Save 1–10 crashes; returns `{ "saved": 2, "skipped": 0 }` (HTTP 201) |
| GET | `/api/events` | Every event without a cursor, or one page with a cursor |
| POST | `/api/events` | Save 1–10 events and return `{ "saved": 2, "skipped": 0 }` (HTTP 201) |

Both GET endpoints return rows newest `occurredAt` first. Omit `cursor` for a JSON array of all rows. For pagination, send `?cursor=` for the first page. The response is `{ items, nextCursor }`, with up to 10 rows in `items`. Pass the URL-encoded `nextCursor` as `cursor` to fetch the next page. A `null` cursor means there are no more pages.

The crash POST body is a JSON array of 1–10 crashes, even for one crash. Every field is required, and text fields must contain at least one non-whitespace character.

| Field | Rule |
| --- | --- |
| `clientReportId` | A UUID created by the app. It is the primary key: a crash that is already stored is skipped, so a batch can be sent again safely. |
| `platform` | `Android` or `iOS` |
| `buildType` | `debug` or `release` |
| `appId`, `thread` | Text, at most 255 characters |
| `appVersion`, `osVersion` | Text, at most 50 characters |
| `deviceModel` | Text, at most 100 characters |
| `stackTrace` | Text, at most 5,000 characters |
| `occurredAt` | ISO 8601 date and time with a time zone, for example `2026-11-19T01:10:14.123Z` |

If any crash breaks a rule, the server answers HTTP 400, lists every problem (for example `crashes[0].buildType must be debug or release.`), and saves nothing.

Try the API directly while `npm run dev` is running:

```sh
curl http://127.0.0.1:3001/api/crashes
curl -X POST http://127.0.0.1:3001/api/crashes \
  -H 'Content-Type: application/json' \
  -d '[{"clientReportId":"3f6c0d2e-8b1a-4c5d-9e7f-0a1b2c3d4e5f","platform":"Android","appId":"sg.maksim.robot.workcell","appVersion":"1.0","buildType":"debug","deviceModel":"Google Pixel 8","osVersion":"Android 16 (SDK 36)","thread":"main","stackTrace":"java.lang.IllegalStateException: My first test crash","occurredAt":"2026-11-19T01:10:14.123Z"}]'
```

### Event payloads

Send a JSON array of 1–10 events, even for one event. Each event needs a UUID in `clientEventId`, an ISO 8601 timestamp with a time zone in `occurredAt`, a nonblank `event` name up to 255 characters, and a `params` JSON object. Use `{}` for an event with no additional values. Each event can define its own keys and use numbers, strings, nested objects, arrays, booleans, or null as values.

The API skips duplicate `clientEventId` values so clients can retry a request. If an event fails validation, the API returns HTTP 400 and saves none of the batch. The migration preserves existing rows and gives them empty `params` objects.

```sh
api=http://127.0.0.1:3001/api
curl -sS "$api/events" -H 'Content-Type: application/json' \
  -d '[{"clientEventId":"c93f94a4-3a7c-4d20-8d0f-8f3d1ed88c01","occurredAt":"2026-11-21T09:00:00+08:00","event":"Joint angle confirmed","params":{"angle":-90}}]'
curl -sS "$api/events" -H 'Content-Type: application/json' \
  -d '[{"clientEventId":"c93f94a4-3a7c-4d20-8d0f-8f3d1ed88c02","occurredAt":"2026-11-21T09:01:00+08:00","event":"Send position to robot","params":{"position":{"x":1,"y":2,"z":3},"source":"manual"}}]'
curl -sS "$api/events"
```

These requests log activity in the dashboard. Open **Events** and click **Refresh** to see the new rows. Each POST saves one row the first time and reports it as skipped on a retry.

#### Push 35 sample events

With `npm run dev` running, paste this into a second terminal. It sends four batches of 10, 10, 10, and 5 events. Each run generates fresh UUIDs and adds 35 rows when all four requests succeed.

```sh
node --input-type=module <<'NODE'
import { randomUUID } from 'node:crypto';

const now = Date.now();
const events = Array.from({ length: 35 }, (_, index) => ({
  clientEventId: randomUUID(),
  occurredAt: new Date(now - (34 - index) * 1000).toISOString(),
  event: 'Joint angle confirmed',
  params: { angle: -90 + index * 5 },
}));

for (let offset = 0; offset < events.length; offset += 10) {
  const batch = events.slice(offset, offset + 10);
  const response = await fetch('http://127.0.0.1:3001/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch),
  });
  const result = await response.text();
  if (!response.ok) {
    throw new Error(`Events ${offset + 1}–${offset + batch.length}: HTTP ${response.status} ${result}`);
  }
  console.log(result);
}
NODE
```

Open **Events** and click **Refresh** to see the sample rows.

#### Push 35 sample crashes

With `npm run dev` running, paste this into a second terminal. It sends four batches of 10, 10, 10, and 5 crash reports. Each report gets a fresh UUID and a randomly chosen short or long stack trace.

```sh
node --input-type=module <<'NODE'
import { randomInt, randomUUID } from 'node:crypto';

const now = Date.now();
const crashes = Array.from({ length: 35 }, (_, index) => {
  const frameCount = randomInt(2) === 0 ? randomInt(1, 4) : randomInt(20, 46);
  const frames = Array.from({ length: frameCount }, (_, frame) =>
    `\tat sg.maksim.robot.workcell.SampleCrash.step${frame + 1}(SampleCrash.kt:${frame + 10})`,
  );

  return {
    clientReportId: randomUUID(),
    occurredAt: new Date(now - (34 - index) * 1000).toISOString(),
    platform: 'Android',
    appId: 'sg.maksim.robot.workcell',
    appVersion: '1.0',
    buildType: 'debug',
    deviceModel: 'Google Pixel 8',
    osVersion: 'Android 16 (SDK 36)',
    thread: 'main',
    stackTrace: [`java.lang.IllegalStateException: Sample crash ${index + 1}`, ...frames].join('\n'),
  };
});

for (let offset = 0; offset < crashes.length; offset += 10) {
  const batch = crashes.slice(offset, offset + 10);
  const response = await fetch('http://127.0.0.1:3001/api/crashes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch),
  });
  const result = await response.text();
  if (!response.ok) {
    throw new Error(`Crashes ${offset + 1}–${offset + batch.length}: HTTP ${response.status} ${result}`);
  }
  console.log(result);
}
NODE
```

Open **Crashes** and click **Refresh** to see the sample rows.

## Check your changes

```sh
npm run check   # Type-check frontend and backend
npm test        # Run the API tests, then the React component tests
npm run build  # Type-check and compile both applications
```

| Suite | Tests | Command | Data |
|---|---|---|---|
| API tests | the server | `npm run test:api` | real test database with fixed rows |
| React unit tests | the page alone | `npm run test:client` | fake API with fixed JSON |
| Playwright: screenshots | how the page looks, pixel by pixel, in both themes | `npm run test:e2e:docker -- e2e/dashboard.spec.ts` | real test database with fixed rows |
| Playwright: accessibility | contrast, labels, headings, keyboard focus | `npm run test:e2e:docker -- e2e/accessibility.spec.ts` | real test database with fixed rows |
| Playwright: theme | the dark/light switch and that the choice is kept | `npm run test:e2e:docker -- e2e/theme.spec.ts` | real test database with fixed rows |

Start PostgreSQL first (`npm run db:up`) for the API and Playwright tests, and Docker Desktop for Playwright. `npm run test:e2e:docker` without a file name runs all three Playwright files.

`npm test` runs two suites; each also runs on its own:

- `npm run test:api` first resets the separate `workcell_test` database (`npm run db:test:reset`): it creates the database and tables if needed and replaces every row with the fixed records in `prisma/test-seed.json`. It then starts an isolated API on port 3101 against that database and tests HTTP reads, writes, and validation. Run `npm run db:up` first. The reset refuses any database other than `workcell_test`, so your development data is never touched.
- `npm run test:client` renders the React page in jsdom (a simulated browser) with Vitest and React Testing Library. A fake `fetch` answers instead of the API, so the tests check behaviour such as the table columns, switching tabs, copying a stack trace, the error message, and **Refresh**. They are in `client/src/App.test.tsx`.

### End-to-end tests and screenshots

`e2e/dashboard.spec.ts` uses Playwright to open the real app (Vite and the API) in Chromium at the three Figma sizes (390, 1024 and 1440 px wide), in light and dark mode. It checks both pages and compares a full-page screenshot of each with the baselines in `e2e/screenshots`. A changed pixel fails the test, so unintended layout changes are caught.

Playwright starts its own API (port 3102) and page (port 5174), so it never reuses your development servers. Before the API starts, `npm run db:test:reset` fills the `workcell_test` database with `prisma/test-seed.json`, so the screenshots always show the same rows. In Docker, the tests reach PostgreSQL by joining its Docker network, where the database is called `db`; CI does the same with a PostgreSQL service container.

Fonts render slightly differently on macOS and Linux, so screenshots are recorded and compared in Playwright's official Linux image, the same one CI uses. Start Docker Desktop, then:

```sh
npm run test:e2e:docker                         # Compare with the baselines
npm run test:e2e:docker -- --update-snapshots   # Record new baselines after an intended change
```

`e2e/accessibility.spec.ts` runs the same Playwright setup with [axe-core](https://github.com/dequelabs/axe-core), the engine behind the accessibility checks in Chrome DevTools and Lighthouse. It audits both pages at every size and theme against WCAG 2.2 A and AA plus axe's best practices, and fails on any violation. Automated tools can't judge everything, so it also checks by hand-written test that **Refresh** keeps keyboard focus while it loads. The audit found two problems, both fixed: the cyan focus ring had too little contrast on white (2.4:1, below the 3:1 minimum), and a `disabled` Refresh button dropped keyboard focus to the page.

Review new screenshots before committing them. When a test fails, open `test-results` to see the expected, actual and difference images. The image tag in `e2e/docker.sh` and `.github/workflows/ci.yml` must match the installed `@playwright/test` version.

## GitHub Actions — the small CI pipeline

**CI (continuous integration)** means GitHub automatically checks the code on a temporary computer. Our entire pipeline is in `.github/workflows/ci.yml`, with two jobs and the same checks for every trigger:

- Every push to any branch, and every opened or updated pull request.
- Nightly, scheduled for **02:17 Singapore time**. GitHub uses UTC here, so the cron expression is `17 18 * * *`. Scheduled runs use the default branch and may start later when GitHub is busy.
- Manually: open the repository's **Actions → CI → Run workflow** on GitHub.

| Workflow part | What it means |
| --- | --- |
| `on` | Events that start the workflow. `workflow_dispatch` enables the manual button. |
| `permissions: contents: read` | The job can read the repository; it does not need write access. |
| `jobs.check` | The first job, a sequence of steps on one computer. |
| `runs-on: ubuntu-latest` | GitHub supplies a fresh Linux runner. |
| `timeout-minutes: 10` | Stop the job if it gets stuck for ten minutes. |
| `uses: actions/checkout@v7` | A reusable action downloads our source code. Credentials are not kept after checkout. |
| `uses: actions/setup-node@v7` | Another action installs Node 24 and caches npm downloads to speed up later runs. |
| `run: npm ci` | Install the exact dependency versions from `package-lock.json`, without rewriting it. |
| `git show --format= --check HEAD` | Check the checked-out commit for whitespace mistakes such as trailing spaces. |
| `run: npm run build` | First run the existing TypeScript static analysis for both apps, then compile them. |
| `run: npm test` | Start a separate API and test real HTTP requests, then run the React component tests. |
| `jobs.e2e` | The second job, which runs at the same time as the first. |
| `container: mcr.microsoft.com/playwright:…` | Run the steps inside Playwright's Linux image, which includes Chromium, so screenshots match the baselines. |
| `run: npx playwright test` | Start the app and run the end-to-end tests and screenshot comparisons. |
| `uses: actions/upload-artifact@v7` | When a test fails, keep the report and the screenshot differences for seven days. Download them from the run's page. |

**Static analysis** checks code without running the application: here it is TypeScript's strict type checking through `npm run check`, which `npm run build` already runs. There is no separate ESLint or formatting framework in this first setup.

Steps run from top to bottom. A failed step makes the job fail and skips later steps (except steps marked `if: failure()`). Open a run in the **Actions** tab and click the failed step to see its error. Pushes to a branch with an open pull request can create both a push run and a pull-request run.

The nightly run repeats these same checks against the locked dependencies; it does not update packages. This workflow checks the project but does not deploy it. Requiring a passing check before merging is a separate repository setting, not something this file enables.

To run the application checks yourself:

```sh
npm ci
npm run db:up
npm run build
npm test
```

GitHub's reference: [workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

Official learning references: [React](https://react.dev/learn), [Vite](https://vite.dev/guide/), [NestJS first steps](https://docs.nestjs.com/first-steps).
