#!/bin/sh
# Run the Playwright tests in Playwright's official Linux image, the same one CI uses,
# so screenshots match the committed baselines. Arguments go to Playwright, for example
#   npm run test:e2e:docker -- --update-snapshots
# records new baselines. Keep the image tag equal to @playwright/test in package-lock.json
# and to the image in .github/workflows/ci.yml.
set -e
# The second --volume keeps the container's Linux node_modules apart from your Mac's.
exec docker run --rm --ipc=host \
  --volume "$PWD":/work --volume /work/node_modules --workdir /work \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  /bin/bash -c 'npm ci && npx playwright test "$@"' bash "$@"
