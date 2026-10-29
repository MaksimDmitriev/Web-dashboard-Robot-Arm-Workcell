# Robot Arm Workcell Dashboard — lesson 1

A small local application for learning full-stack development. It has two sections:

- **Crash reports:** read sample Android/iOS reports, expand stack traces, and add a test report.
- **Command results:** see three sample commands and their successful/failed totals.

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

When you add a report:

1. React prevents the form's normal page reload and reads its fields.
2. `fetch` sends a `POST /api/crashes` request with a JSON body.
3. Nest routes it to `addCrash`, which validates the fields and supplies an ID and timestamp.
4. The API returns the new report. React puts it at the top of its list and redraws the screen.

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
3. **`client/src/App.tsx`** — the page. Types describe records, `useState` remembers values, `useEffect` loads reports initially, and the two async functions talk to the API. The returned JSX describes the screen. `{...}` inside JSX inserts JavaScript values.
4. **`client/src/main.tsx`** — mounts the React component in the HTML page. `StrictMode` adds development checks; it can run the initial loading effect twice during development.
5. **`client/src/styles.css`** — appearance and the smaller-screen layout.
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
npm test        # Start an isolated API and test HTTP reads, writes, and validation
npm run build  # Type-check and compile both applications
```

The test API uses port 3101 and stops automatically. Frontend build files go to `client/dist`; backend JavaScript goes to `server/dist`. The build command compiles files; it does not set up production hosting. This first lesson is intended to run locally with `npm run dev`.

Official learning references: [React](https://react.dev/learn), [Vite](https://vite.dev/guide/), [NestJS first steps](https://docs.nestjs.com/first-steps).
