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

const postEvents = (body) =>
  fetch(`${baseUrl}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const getEvents = async () => (await fetch(`${baseUrl}/events`)).json();

test('lists the seeded crashes and events, newest first', async () => {
  const crashes = await fetch(`${baseUrl}/crashes`);
  assert.equal(crashes.status, 200);
  assert.deepEqual(await crashes.json(), seed.crashes);

  const events = await fetch(`${baseUrl}/events`);
  assert.equal(events.status, 200);
  assert.deepEqual(await events.json(), seed.events);
});

test('stores event parameters as JSON and keeps the first copy when retried', async () => {
  const angle = {
    clientEventId: '4fad8d4c-7a5e-41c2-9e95-b3605ca13e06',
    occurredAt: '2026-11-20T01:00:00.000Z',
    event: 'Joint angle confirmed',
    params: { angle: -90 },
  };
  const position = {
    clientEventId: '4fad8d4c-7a5e-41c2-9e95-b3605ca13e07',
    occurredAt: '2026-11-20T01:01:00.000Z',
    event: 'Send position to robot',
    params: { position: { x: 1, y: 2, z: 3 }, source: 'manual' },
  };
  const first = await postEvents([angle, position]);
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { saved: 2, skipped: 0 });

  const retry = await postEvents([{ ...angle, params: {} }]);
  assert.equal(retry.status, 201);
  assert.deepEqual(await retry.json(), { saved: 0, skipped: 1 });
  assert.deepEqual(await getEvents(), [position, angle, ...seed.events]);
});

test('rejects invalid event params without saving any event in the batch', async () => {
  const before = await getEvents();
  const event = { ...seed.events[0], clientEventId: '4fad8d4c-7a5e-41c2-9e95-b3605ca13e08', params: {} };
  for (const params of [undefined, null, [], 'angle=-90']) {
    const response = await postEvents([event, { ...event, params }]);
    assert.equal(response.status, 400);
    assert.deepEqual((await response.json()).message, ['events[1].params must be a JSON object.']);
  }
  assert.deepEqual(await getEvents(), before);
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

for (const [type, idKey, post, template] of [
  ['crashes', 'clientReportId', postCrashes, seed.crashes[0]],
  ['events', 'clientEventId', postEvents, seed.events[0]],
]) {
  test(`paginates ${type} across a timestamp tie after a newer record arrives`, async () => {
    const url = `${baseUrl}/${type}?cursor=`;
    const records = Array.from({ length: 12 }, (_, index) => ({
      ...template,
      [idKey]: `bbbbbbbb-0000-4000-8000-${String(index).padStart(12, '0')}`,
      occurredAt: '2026-11-21T12:00:00.000Z',
    }));
    assert.equal((await post(records.slice(0, 10))).status, 201);
    assert.equal((await post(records.slice(10))).status, 201);

    const first = await (await fetch(url)).json();
    const expectedIds = records.map((record) => record[idKey]).reverse();
    assert.deepEqual(first.items.map((record) => record[idKey]), expectedIds.slice(0, 10));
    assert.ok(first.nextCursor);

    const newest = { ...records[0], [idKey]: 'bbbbbbbb-0000-4000-8000-000000000012', occurredAt: '2026-11-21T13:00:00.000Z' };
    assert.equal((await post([newest])).status, 201);

    const second = await (await fetch(url + encodeURIComponent(first.nextCursor))).json();
    assert.deepEqual(second.items.slice(0, 2).map((record) => record[idKey]), expectedIds.slice(10));
    assert.ok(second.items.every((record) => record[idKey] !== newest[idKey] && !expectedIds.slice(0, 10).includes(record[idKey])));
    assert.equal(second.nextCursor, null);
    assert.equal((await fetch(url + 'invalid')).status, 400);
  });
}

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
