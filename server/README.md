# MovieMint API

Run `npm run dev:api` from the repository root. The API serves public demo playback fixtures
by default. Production requires a real `PLAYBACK_SIGNING_SECRET` and a deployment-specific
`server/config/playback.sources.json` or `PLAYBACK_SOURCES_FILE`.

No database credentials or private media provider keys are included in this package.
