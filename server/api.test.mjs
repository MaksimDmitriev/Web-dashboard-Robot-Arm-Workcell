// Exercise the real HTTP API using Node's built-in test runner.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

const port = 3101;
const baseUrl = `http://127.0.0.1:${port}/api`;
let server;

before(async () => {
  server = spawn(process.execPath, ['server/dist/main.js'], {
    env: { ...process.env, PORT: String(port) },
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

test('lists sample reports and both command outcomes', async () => {
  const crashes = await fetch(`${baseUrl}/crashes`);
  assert.equal(crashes.status, 200);
  assert.equal((await crashes.json()).length, 4);
  const commands = await fetch(`${baseUrl}/commands`);
  assert.equal(commands.status, 200);
  const records = await commands.json();
  assert.deepEqual(records.map((command) => command.status), ['success', 'failure', 'success', 'success', 'success', 'failure']);
  assert.ok(records.every((command) => Number.isFinite(Date.parse(command.createdAt))));
});

test('creates a crash and returns it on the next read', async () => {
  const response = await fetch(`${baseUrl}/crashes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'Android', message: ' Test crash ', stackTrace: '', id: 'untrusted' }),
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(created.message, 'Test crash');
  assert.notEqual(created.id, 'untrusted');
  assert.ok(Number.isFinite(Date.parse(created.createdAt)));
  const reports = await (await fetch(`${baseUrl}/crashes`)).json();
  assert.deepEqual(reports[0], created);
});

test('rejects invalid reports without storing them', async () => {
  const initial = await (await fetch(`${baseUrl}/crashes`)).json();
  for (const invalid of [
    {},
    { platform: 'Web', message: 'Oops', stackTrace: '' },
    { platform: 'Android', message: '  ', stackTrace: '' },
    { platform: 'iOS', message: 'x'.repeat(201), stackTrace: '' },
    { platform: 'iOS', message: 'Oops', stackTrace: 42 },
    { platform: 'iOS', message: 'Oops', stackTrace: 'x'.repeat(5001) },
  ]) {
    const response = await fetch(`${baseUrl}/crashes`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(invalid),
    });
    assert.equal(response.status, 400);
  }
  assert.equal((await (await fetch(`${baseUrl}/crashes`)).json()).length, initial.length);
});
