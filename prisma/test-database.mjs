// The address of the test database, shared by the reset script and the tests.
// It is a separate database in the same PostgreSQL, so tests never touch the development data.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://workcell:workcell@127.0.0.1:5432/workcell_test';

const TEST_DATABASE_NAME = 'workcell_test';

/** Throws unless `url` points at the test database, so a reset can never empty the development data. */
export function assertTestDatabase(url) {
  const name = new URL(url).pathname.slice(1);
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(`Refusing to reset "${name}": only the "${TEST_DATABASE_NAME}" database may be reset.`);
  }
}
