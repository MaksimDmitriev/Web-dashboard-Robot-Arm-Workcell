// Exercise the real HTTP API using Node's built-in test runner.
// `npm run test:api` first resets the workcell_test database to the records in prisma/test-seed.json.
// The tests run in order and build on each other's data.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import seed from '../prisma/test-seed.json' with { type: 'json' };
import { TEST_DATABASE_URL } from '../prisma/test-database.mjs';

const port = 3101;
const baseUrl = `http://127.0.0.1:${port}/api`;
let server;

before(async () => {
  server = spawn(process.execPath, ['server/dist/main.js'], {
    env: { ...process.env, PORT: String(port), DATABASE_URL: TEST_DATABASE_URL },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Wait for Nest's ready message instead of guessing a startup delay.
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('API did not start')), 10_000);
    let output = '';
    server.stderr.on('data', (chunk) => { output += chunk; });
    server.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('API listening on')) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.once('error', reject);
    server.once('exit', () => {
      clearTimeout(timer);
      reject(new Error(`API exited before tests finished: ${output}`));
    });
  });
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
});

// A valid crash with a fresh ID. `changes` replaces or adds fields.
let nextId = 0;
function crash(changes = {}) {
  nextId += 1;
  return {
    clientReportId: `aaaaaaaa-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
    platform: 'Android',
    appId: 'sg.maksim.robot.workcell',
    appVersion: '1.0',
    buildType: 'debug',
    deviceModel: 'Google Pixel 9',
    osVersion: 'Android 16 (SDK 36)',
    thread: 'main (state=RUNNABLE, daemon=false)',
    stackTrace: 'java.lang.IllegalStateException: Test crash',
    occurredAt: '2026-11-20T01:00:00.000Z',
    ...changes,
  };
}

const postCrashes = (body) =>
  fetch(`${baseUrl}/crashes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const getCrashes = async () => (await fetch(`${baseUrl}/crashes`)).json();

test('lists the seeded crashes and commands, newest first', async () => {
  const crashes = await fetch(`${baseUrl}/crashes`);
  assert.equal(crashes.status, 200);
  assert.deepEqual(await crashes.json(), seed.crashes);

  const commands = await fetch(`${baseUrl}/commands`);
  assert.equal(commands.status, 200);
  assert.deepEqual(await commands.json(), seed.commands);
});

test('saves a batch of crashes and returns them newest first', async () => {
  const older = crash({ occurredAt: '2026-11-20T01:00:00.000Z' });
  // A time in another zone is stored as the same moment in UTC; unknown fields are ignored.
  const newer = crash({ occurredAt: '2026-11-20T09:30:00.123+08:00', message: 'not a column' });

  const response = await postCrashes([older, newer]);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { saved: 2, skipped: 0 });

  const [first, second, ...rest] = await getCrashes();
  const { message, ...newerWithoutMessage } = newer;
  assert.deepEqual(first, { ...newerWithoutMessage, occurredAt: '2026-11-20T01:30:00.123Z' });
  assert.deepEqual(second, older);
  assert.deepEqual(rest, seed.crashes);
});

test('skips crashes whose clientReportId is already stored', async () => {
  const stored = seed.crashes[0];
  const fresh = crash();

  const response = await postCrashes([{ ...stored, deviceModel: 'Changed' }, fresh]);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { saved: 1, skipped: 1 });

  const crashes = await getCrashes();
  // The first copy is kept unchanged.
  assert.deepEqual(crashes.find((c) => c.clientReportId === stored.clientReportId), stored);
  assert.ok(crashes.some((c) => c.clientReportId === fresh.clientReportId));
});

test('rejects a body that is not a JSON array of 1–10 crashes', async () => {
  const before = await getCrashes();
  for (const body of [{}, crash(), [], Array.from({ length: 11 }, () => crash())]) {
    const response = await postCrashes(body);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).message, 'Send a JSON array of 1–10 crashes.');
  }
  assert.deepEqual(await getCrashes(), before);
});

test('rejects the whole batch when one crash breaks a rule, listing every problem', async () => {
  const before = await getCrashes();
  const valid = crash();
  const invalid = crash({
    clientReportId: 'not-a-uuid',
    platform: 'Web',
    buildType: 'Debug',
    deviceModel: '  ',
    stackTrace: 'x'.repeat(5001),
    occurredAt: '2026-11-20T01:00:00',
  });

  const response = await postCrashes([valid, invalid, 'not an object']);
  assert.equal(response.status, 400);
  assert.deepEqual((await response.json()).message, [
    'crashes[1].clientReportId must be a UUID.',
    'crashes[1].platform must be Android or iOS.',
    'crashes[1].buildType must be debug or release.',
    'crashes[1].deviceModel must be text of 1–100 characters.',
    'crashes[1].stackTrace must be text of 1–5000 characters.',
    'crashes[1].occurredAt must be an ISO 8601 date and time with a time zone, for example 2026-11-19T01:10:14.123Z.',
    'crashes[2] must be a JSON object.',
  ]);
  // The valid crash in the batch is not saved either.
  assert.deepEqual(await getCrashes(), before);
});
