# Test the API with curl on macOS

These commands target the current local API in `server/main.ts`. Run each code block in macOS Terminal (zsh). No Postman, jq, Python, or additional curl installation is needed. The long-payload examples use the Node.js already required by this project.

## 1. Start the backend

In Terminal 1:

```sh
cd '/Users/maksimandpreeti/Desktop/Maksim/Robotics-Projects/Project-1-Robot-Arm-Workcell/Web-dashboard-Robot-Arm-Workcell'
npm install
npm run dev:server
```

Wait for `API listening on http://127.0.0.1:3001`. Leave this terminal running. If you already have `npm run dev` running, use that existing server.

In Terminal 2, set the URL once:

```sh
BASE_URL='http://127.0.0.1:3001'
```

Keep using Terminal 2 for the requests below. `-i` displays the HTTP status and response headers above the body; `-sS` hides the progress meter but displays connection errors. A missing newline after a JSON response is normal. We deliberately omit `--fail` so you can read error response bodies.

Successful POST requests add reports to memory. Restarting the backend resets all reports to the two samples. Invalid requests do not add reports. A source edit also restarts the development backend and resets its data.

## 2. Response codes to expect

| Code | Meaning here | How to reproduce |
| --- | --- | --- |
| `200 OK` | Read succeeded | GET either implemented collection |
| `201 Created` | Report added | POST a valid crash report |
| `400 Bad Request` | Invalid fields or unparseable JSON | Use any validation example below |
| `404 Not Found` | No matching method and path | Use an unknown path or unsupported method |
| `413 Payload Too Large` | JSON exceeds the installed parser's default 100 KB limit | Send the 110,000-character example below |
| `500 Internal Server Error` | Unexpected backend exception | Requires a temporary deliberate code fault; see section 8 |
| No HTTP response | API unreachable | Stop the backend; curl normally exits with code `7` |

The current app has no authentication, rate limiting, or conflict checks, so it has no implemented scenarios for `401`, `403`, `409`, or `429`. There is no dedicated `503` behavior. Unsupported methods return `404`, rather than `405`; the wrong-content-type example returns `400`, rather than `415`. Validation uses `400`, rather than `422`. Request headers, framework behavior, or infrastructure changes can introduce other statuses; this guide covers the current local application.

## 3. Successful requests

### GET /api/crashes → 200

```sh
curl -sS -i "$BASE_URL/api/crashes"
```

Expect a JSON array of reports. A fresh backend has two samples. New reports appear first.

### GET /api/commands → 200

```sh
curl -sS -i "$BASE_URL/api/commands"
```

Expect three sample commands: two have `"status":"success"` and one has `"status":"failure"`. That failure is recorded application data; the HTTP read itself succeeds with `200`. There is no endpoint to execute a command or change its outcome.

### POST /api/crashes: Android → 201

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":"Android curl test","stackTrace":"SocketTimeoutException: Test\n    at RobotClient.sendCommand(RobotClient.kt:42)"}'
```

`--data-binary` selects POST automatically. Expect the created object, including a generated `id` and `createdAt` timestamp.

### POST /api/crashes: iOS, empty stack trace → 201

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"iOS","message":"iOS curl test","stackTrace":""}'
```

An empty stack trace is valid, but the field must be present as a string. Check persistence with the GET request again; both new reports should be at the front.

### POST /api/crashes: exact maximum lengths → 201

```sh
node -e 'process.stdout.write(JSON.stringify({platform:"iOS",message:"m".repeat(200),stackTrace:"s".repeat(5000)}))' |
  curl -sS -i "$BASE_URL/api/crashes" \
    -H 'Content-Type: application/json' \
    --data-binary @-
```

`@-` reads the payload from the pipe. This response contains the long strings. For the length tests, ASCII characters make the limits easy to count. The message length check happens before trimming, so a 201-character message with leading/trailing spaces still fails.

The server trims message and stack-trace whitespace. Extra fields are ignored; client-provided `id` and `createdAt` do not override server-generated values.

## 4. Invalid report fields → 400

Each request below independently reproduces a validation failure. Start with the valid body from section 3, then change or remove the indicated field. The server checks platform first, then message, then stack trace, and returns the first error.

### Missing platform

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"message":"Test crash","stackTrace":""}'
```

### Unsupported platform

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Web","message":"Test crash","stackTrace":""}'
```

Both return `"message":"Platform must be Android or iOS."`. Platform is case-sensitive: `"android"`, `"IOS"`, an empty string, `null`, or a number also fail. Only `"Android"` and `"iOS"` succeed.

### Missing message

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","stackTrace":""}'
```

### Whitespace-only message

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":"   ","stackTrace":""}'
```

### Message with the wrong type

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":42,"stackTrace":""}'
```

### Message one character over the limit

```sh
node -e 'process.stdout.write(JSON.stringify({platform:"Android",message:"m".repeat(201),stackTrace:""}))' |
  curl -sS -i "$BASE_URL/api/crashes" \
    -H 'Content-Type: application/json' \
    --data-binary @-
```

All four return `"message":"Message must contain 1–200 characters."`. An empty message (`""`) or `null` also fails.

### Missing stack trace

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":"Test crash"}'
```

### Stack trace with the wrong type

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":"Test crash","stackTrace":42}'
```

### Stack trace one character over the limit

```sh
node -e 'process.stdout.write(JSON.stringify({platform:"Android",message:"Test crash",stackTrace:"s".repeat(5001)}))' |
  curl -sS -i "$BASE_URL/api/crashes" \
    -H 'Content-Type: application/json' \
    --data-binary @-
```

All three return `"message":"Stack trace must be text, up to 5,000 characters."`. A `null` stack trace also fails; `""` succeeds.

A typical validation response has this shape:

```json
{"message":"Platform must be Android or iOS.","error":"Bad Request","statusCode":400}
```

## 5. Invalid request format → 400

### Malformed JSON

The body deliberately ends before the object is complete:

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":'
```

The JSON parser rejects this before report validation. The exact parser message can vary with Node.js/dependency versions.

### JSON null instead of an object

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary 'null'
```

The installed JSON parser rejects this top-level primitive with `400`. An array (`[]`) also returns `400`, but currently reaches platform validation instead.

### No request body

```sh
curl -sS -i -X POST "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json'
```

The empty body fails validation with `400`.

### JSON text sent with the wrong content type

```sh
curl -sS -i "$BASE_URL/api/crashes" \
  -H 'Content-Type: text/plain' \
  --data-binary '{"platform":"Android","message":"Test crash","stackTrace":""}'
```

The server does not parse this as JSON and returns `400` with `"message":"Send a JSON object."`. Use `Content-Type: application/json` for a successful request. Omitting that header with curl's data flags defaults to a form content type and also fails this JSON report example.

## 6. Unknown paths and unsupported methods → 404

### Unknown path (failure scenario for a GET)

```sh
curl -sS -i "$BASE_URL/api/does-not-exist"
```

Expect `"message":"Cannot GET /api/does-not-exist"` and `"statusCode":404`.

### Fetching a single report is not implemented

Even this sample ID does not have a detail route:

```sh
curl -sS -i "$BASE_URL/api/crashes/demo-crash-1"
```

### Command creation is not implemented

```sh
curl -sS -i "$BASE_URL/api/commands" \
  -H 'Content-Type: application/json' \
  --data-binary '{"name":"Move to home","platform":"Android","status":"success"}'
```

### Report updates and deletes are not implemented

```sh
curl -sS -i -X PUT "$BASE_URL/api/crashes" \
  -H 'Content-Type: application/json' \
  --data-binary '{"platform":"Android","message":"Update test","stackTrace":""}'

curl -sS -i -X DELETE "$BASE_URL/api/crashes"
```

These all return `404`. PATCH is also unimplemented. HEAD is automatically supported for the two GET routes and returns `200` with headers and no body; use `curl -sS -I "$BASE_URL/api/crashes"` to inspect it. OPTIONS currently returns `404`:

```sh
curl -sS -i -X OPTIONS "$BASE_URL/api/crashes"
```

There is no normal request-input failure for either GET collection route: they return in-memory arrays without accepting required parameters. An empty array would still be `200`. Use an unknown path, the stopped-server scenario, or the deliberate backend fault to explore failures.

## 7. JSON body too large → 413

Send about 110 KB of JSON to exceed the current default parser limit:

```sh
node -e 'process.stdout.write(JSON.stringify({platform:"Android",message:"Oversized request test",stackTrace:"s".repeat(110000)}))' |
  curl -sS -i "$BASE_URL/api/crashes" \
    -H 'Content-Type: application/json' \
    --data-binary @-
```

Expect `413` and `{"statusCode":413,"message":"request entity too large"}`. This fails in the request parser before field validation. The 5,001-character stack-trace example fits within the parser limit and therefore returns `400` instead.

## 8. Deliberate backend exception → 500 (optional code edit)

The current handlers have no intentional `500` branch. Invalid input produces `400`; curl alone cannot reliably force an unexpected backend exception in these handlers.

To reproduce a `500` locally:

1. In `server/main.ts`, temporarily insert this line as the first statement inside `getCommands()`, above `return commands;`:

   ```ts
   throw new Error('Intentional HTTP 500 test');
   ```

2. Wait for `npm run dev:server` to restart and print its listening message.
3. Run:

   ```sh
   curl -sS -i "$BASE_URL/api/commands"
   ```

4. Expect `500` and `{"statusCode":500,"message":"Internal server error"}`. Terminal 1 shows the exception details.
5. Remove only the temporary throw line, wait for the restart, then rerun the same curl command. It should return `200` again.

You can reproduce `500` for GET crashes or POST crashes by temporarily putting the same throw at the beginning of `getCrashes()` or `addCrash()`, respectively, and calling that route with the corresponding valid request. Restore each edit after testing. These edits are instructions only; this guide does not change the application handlers.

## 9. Backend stopped → connection error, no HTTP status

1. In Terminal 1, press **Ctrl+C** to stop the backend (or both processes if using `npm run dev`).
2. In Terminal 2, run:

   ```sh
   curl -sS -i --connect-timeout 3 --max-time 5 \
     -w '\nHTTP status: %{http_code}\n' \
     "$BASE_URL/api/crashes"
   echo "curl exit code: $?"
   ```

3. With nothing listening on port 3001, expect a curl connection error, `HTTP status: 000`, and exit code `7`. Run `echo` immediately after curl to capture its exit code.
4. Restart with `npm run dev:server` in Terminal 1 and repeat the GET. Expect `200` again.

`000` is curl's indication that it received no HTTP response; it is not a server response code. A network timeout may instead produce curl exit code `28`. The stopped backend cannot return `500` or `503` because it is not accepting requests.

With plain curl (without `--fail`), HTTP errors such as `400` or `404` normally still have curl exit code `0`: curl successfully exchanged HTTP messages. Read the HTTP status to decide whether the API request succeeded.

## Verification

The existing `npm test` suite passed. The success cases, field-validation branches, malformed/empty/null bodies, wrong content type, unsupported routes/methods, HEAD, and oversized-body responses were also exercised with macOS `/usr/bin/curl` against an isolated backend on port 3102. The optional deliberate `500` edit and manual stopped-server procedure are not part of that verification; no deliberate fault was added to the app.
