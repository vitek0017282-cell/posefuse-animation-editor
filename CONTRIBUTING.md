# Contributing

Use Node 22.16+. Run npm ci, npx playwright install chromium, npm run build, npm test, then npm run test:alpha. Tests use ports 5196 and 5198 and generate local QA artifacts. Run npm run test:delivery separately on port 5197 for video. Run npm run pack -- --dir for the wrapper. Describe reproducible steps, expected behavior, OS, GPU and test results. Include negative tests for permission changes. Do not submit personal projects, credentials or unlicensed assets.
