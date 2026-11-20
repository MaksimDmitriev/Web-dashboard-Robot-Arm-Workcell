#!/bin/sh
# Run the Playwright tests in Playwright's official Linux image, the same one CI uses,
# so screenshots match the committed baselines. Arguments go to Playwright, for example
#   npm run test:e2e:docker -- --update-snapshots
# records new baselines. Keep the image tag equal to @playwright/test in package-lock.json
# and to the image in .github/workflows/ci.yml.
set -e
# Inside the container, 127.0.0.1 is the container itself. So it joins the Docker network of the
# PostgreSQL started by `npm run db:up`, where the database is called "db", as in CI.
db_container=$(docker compose ps -q db)
if [ -z "$db_container" ]; then
  echo 'PostgreSQL is not running. Start it with: npm run db:up' >&2
  exit 1
fi
network=$(docker inspect --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}' "$db_container")
# The second --volume keeps the container's Linux node_modules apart from your Mac's.
exec docker run --rm --ipc=host \
  --network "$network" --env TEST_DATABASE_URL=postgresql://workcell:workcell@db:5432/workcell_test \
  --volume "$PWD":/work --volume /work/node_modules --workdir /work \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  /bin/bash -c 'npm ci && npx playwright test "$@"' bash "$@"
