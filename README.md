# Robot Arm Workcell Dashboard — lesson 1

A small local application for learning full-stack development. It has two sections:

- **Command history:** see six sample commands with their time, source, and result.
- **Crashes:** see sample Android/iOS crash reports. Add a test report through the API (see [API reference](#api-reference)).

The page follows your operating system's light or dark mode and adapts to desktop, tablet, and phone widths.

All initial records are fictional. New reports live in backend memory: refreshing the browser retains them, but restarting the backend resets them. There is no robot connection or automatic mobile crash collection yet.

## Run it

Install **Node.js 22.12+** (Node 24 works), then open a terminal in this folder:

```sh
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. Keep the terminal running; press **Ctrl+C** to stop both processes. After the first installation, just use `npm run dev`.

The frontend uses port **5173** and the backend uses **3001**. Both bind to your own computer. If either port is occupied, stop the other application first. A backend source edit restarts the API and resets its in-memory reports. Reports reload on page load or when you click **Refresh**; there is no live feed yet.

## The architecture

```text
Browser: React page
    │ fetch('/api/crashes') or fetch('/api/commands')
    ▼
Vite development server (5173) forwards /api requests
    ▼
NestJS HTTP API (3001)
    ▼
TypeScript arrays in backend memory
```

The **frontend** runs in the browser and displays data. The **backend** runs separately in Node.js, validates input, and stores data. They communicate with HTTP requests containing JSON (plain text representing objects and arrays).

When you add a report with `curl`:

1. `curl` sends a `POST /api/crashes` request with a JSON body.
2. Nest routes it to `addCrash`, which validates the fields and supplies an ID and timestamp.
3. The API puts the new report at the top of its list and returns it.
4. When you click **Refresh**, React fetches `/api/crashes` again and redraws the table.

The proxy forwards browser requests to the backend. This keeps the frontend code using `/api/...` without requiring cross-origin configuration for this local lesson.

## Why these tools?

| Tool | Its job in this lesson |
| --- | --- |
| React | Build the page using components and state. |
| TypeScript | Check data shapes and catch coding mistakes before running. |
| Vite | Run the frontend development server and build browser files. |
| Node.js | Run JavaScript outside the browser, including our API. |
| NestJS | Match HTTP requests to controller methods. It runs on Node.js. |
| Plain CSS | Style the page without adding a UI library to learn. |

PostgreSQL, Prisma, Docker, authentication, and live updates are deferred. The next useful lesson is replacing the arrays with database storage. Keeping the initial implementation small lets us understand the browser → API → data flow first.

## Read the code in this order

1. **`server/sample-data.ts`** — the data shapes and sample records.
2. **`server/main.ts`** — the API. `@Get` reads data, `@Post` accepts data, `@Controller` groups routes, and `@Module` registers the controller. The final function starts the server.
3. **`client/src/App.tsx`** — the page. Types describe records, `useState` remembers values, `useEffect` loads reports initially, and `loadReports` talks to the API. The returned JSX describes the screen. `{...}` inside JSX inserts JavaScript values.
4. **`client/src/main.tsx`** — mounts the React component in the HTML page. `StrictMode` adds development checks; it can run the initial loading effect twice during development.
5. **`client/src/styles.css`** — colors for light and dark mode, the desktop layout, and the tablet and phone layouts. The icons in `client/src/assets/icons` come from the Figma design.
6. **`client/vite.config.mts`**, both **`tsconfig.json`** files, and **`package.json`** — development tooling, compiler options, and terminal commands.

We keep the routes together in one backend file for now. There is no separate service layer because the methods only manipulate small arrays. We can introduce a service when database logic gives it a clear purpose. The browser types describe the API's expected response; TypeScript does not validate network responses at runtime. The server explicitly validates incoming reports.

## API reference

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/crashes` | Crash reports, newest additions first |
| POST | `/api/crashes` | Add and return a report (HTTP 201) |
| GET | `/api/commands` | Sample commands; currently read-only |

The POST body is `{ "platform": "Android", "message": "Test crash", "stackTrace": "" }`. Platform must be `Android` or `iOS`; message must contain non-whitespace text and be at most 200 characters; stack trace must be a string of at most 5,000 characters (use an empty string if absent). Invalid fields return HTTP 400. The server creates the ID and timestamp.

Try the API directly while `npm run dev` is running:

```sh
curl http://127.0.0.1:3001/api/crashes
curl -X POST http://127.0.0.1:3001/api/crashes \
  -H 'Content-Type: application/json' \
  -d '{"platform":"Android","message":"My first test crash","stackTrace":""}'
```

Click **Refresh** in the page to see a report added through `curl`.

## Check your changes

```sh
npm run check   # Type-check frontend and backend
npm test        # Run the API tests, then the React component tests
npm run build  # Type-check and compile both applications
```

`npm test` runs two suites; each also runs on its own:

- `npm run test:api` starts an isolated API and tests HTTP reads, writes, and validation. The test API uses port 3101 and stops automatically.
- `npm run test:client` renders the React page in jsdom (a simulated browser) with Vitest and React Testing Library. A fake `fetch` answers instead of the API, so the tests check behaviour such as switching tabs, the error message, and **Refresh**. They are in `client/src/App.test.tsx`.

Frontend build files go to `client/dist`; backend JavaScript goes to `server/dist`. The build command compiles files; it does not set up production hosting. This first lesson is intended to run locally with `npm run dev`.

## GitHub Actions — the small CI pipeline

**CI (continuous integration)** means GitHub automatically checks the code on a temporary computer. Our entire pipeline is in `.github/workflows/ci.yml`, with one job and the same checks for every trigger:

- Every push to any branch, and every opened or updated pull request.
- Nightly, scheduled for **02:17 Singapore time**. GitHub uses UTC here, so the cron expression is `17 18 * * *`. Scheduled runs use the default branch and may start later when GitHub is busy.
- Manually: open the repository's **Actions → CI → Run workflow** on GitHub.

| Workflow part | What it means |
| --- | --- |
| `on` | Events that start the workflow. `workflow_dispatch` enables the manual button. |
| `permissions: contents: read` | The job can read the repository; it does not need write access. |
| `jobs.check` | Our single job, a sequence of steps on one computer. |
| `runs-on: ubuntu-latest` | GitHub supplies a fresh Linux runner. |
| `timeout-minutes: 10` | Stop the job if it gets stuck for ten minutes. |
| `uses: actions/checkout@v7` | A reusable action downloads our source code. Credentials are not kept after checkout. |
| `uses: actions/setup-node@v7` | Another action installs Node 24 and caches npm downloads to speed up later runs. |
| `run: npm ci` | Install the exact dependency versions from `package-lock.json`, without rewriting it. |
| `git show --format= --check HEAD` | Check the checked-out commit for whitespace mistakes such as trailing spaces. |
| `run: npm run build` | First run the existing TypeScript static analysis for both apps, then compile them. |
| `run: npm test` | Start a separate API and test real HTTP requests, then run the React component tests. |

**Static analysis** checks code without running the application: here it is TypeScript's strict type checking through `npm run check`, which `npm run build` already runs. There is no separate ESLint or formatting framework in this first setup.

Steps run from top to bottom. A failed step makes the job fail and skips later steps. Open a run in the **Actions** tab and click the failed step to see its error. Pushes to a branch with an open pull request can create both a push run and a pull-request run.

The nightly run repeats these same checks against the locked dependencies; it does not update packages. This workflow checks the project but does not deploy it. Requiring a passing check before merging is a separate repository setting, not something this file enables.

To run the application checks yourself:

```sh
npm ci
npm run build
npm test
```

GitHub's reference: [workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

Official learning references: [React](https://react.dev/learn), [Vite](https://vite.dev/guide/), [NestJS first steps](https://docs.nestjs.com/first-steps).
