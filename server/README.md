# Session server (lockstep clock)

The first multiplayer stage from [docs/07_MULTIPLAYER.md](../docs/07_MULTIPLAYER.md): the server
owns the tick, each team laptop runs its own `Lab` and steps on server ticks. The week-2 process
beat and the milestones (ticks 120 and 240) pause everyone; teams acknowledge, only the
facilitator resumes. A read-only projector shows the teams side by side, filtered of hidden
state until the final reveal, and the console downloads the results. The game itself is **not hooked up yet** (`app.ts` still runs its own clock);
until it is, `sim_client.ts` stands in for the team laptops.

| File | Purpose |
| --- | --- |
| `server.ts` | HTTP + WebSocket server around `src/net/session.ts`, speaking `src/net/protocol.ts` |
| `store.ts` | The JSON state file (atomic write, restore) |
| `index.ts` | Entry point, configuration from the environment |
| `sim_client.ts` | Fake units and a facilitator client; also a rehearsal CLI |
| `test_integration.ts` | End-to-end test (`npm run test:server`) |
| `../src/facilitator.html`, `../src/facilitator.ts` | Facilitator console, built by `vite.facilitator.config.js` |
| `../src/projector.html`, `../src/projector.ts` | Projector page, built by the same config with `--mode projector` |
| `../src/net/console_view.ts` | The console's view of the session (pure) |
| `../src/net/projection.ts` | The projector's filtered view, incremental replay, common tick (pure) |
| `../src/net/results.ts` | Results export and Markdown summary (pure) |

## Run locally

Node ≥ 22.18 runs the TypeScript directly (type stripping); nothing is compiled.

```powershell
npm install
npm run build:facilitator
npm run server
```

`build:facilitator` builds both the console and the projector page. Open
`http://localhost:8080/`, create a session and note its code. **Open projector** opens the
projector page with its token (in the link's fragment, so it isn't sent to the server or left in
the address bar). Rehearse with fake teams
(they join in PREP, then follow the clock you start in the console):

```powershell
node server/sim_client.ts --url http://localhost:8080 --session ABC123 --units 6
```

For a quick rehearsal set `$env:TICK_MS = '300'` before `npm run server`. While editing the
console, run it from the Vite dev server instead: `npx vite --config vite.facilitator.config.js`,
open `http://localhost:5173/facilitator.html?server=http://localhost:8080`, and start the
server with `$env:ALLOWED_ORIGINS = 'http://localhost:5173'`.

Checks: `npm run typecheck` covers `server/` (`server/tsconfig.json`: Node types, no DOM), and
`npm run test:server` runs the integration test (about 6 s): start → ticks flow, auto-pause at the
beats, units can't start or resume, a crashed unit recovers from its bootstrap and catches up, a
restart comes back PAUSED at the same tick with no catch-up, and every journal replays to the
reported digest at the finish (a unit that reports a wrong digest is flagged). For the
projector: its token can't control the clock, switch views or read facilitator endpoints; view
switches reach it; the reveal is refused before the finish; no projection streamed during the
run carries hidden state; the export matches the teams' own metrics; a new projector link
disconnects the old one; a new session invalidates every token.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port (Fly and Render set it) |
| `HOST` | `0.0.0.0` | Bind address |
| `STATE_FILE` | `server/data/session.json` | Session state + journals; put it on the volume/disk |
| `TICK_MS` | `seconds_per_tick` × 1000 (3000) | Tick interval |
| `ALLOWED_ORIGINS` | (none) | Comma-separated browser origins allowed besides the server's own: where the game page is served. `null` allows `file://` pages, `*` any origin |
| `ADMIN_KEY` | (none) | If set, creating a session needs it. Set it on any public deployment |
| `CONSOLE_FILE` | `dist/facilitator/facilitator.html` | The built console served at `/` |
| `PROJECTOR_FILE` | `dist/projector/projector.html` | The built projector page served at `/projector` |

## Protocol

Envelopes and payloads are `src/net/protocol.ts`; the server adds transport and credentials.

| Endpoint | Who | What |
| --- | --- | --- |
| `GET /healthz` | anyone | `{ ok: true }` |
| `GET /` | anyone | The facilitator console |
| `GET /projector` | anyone | The projector page (useless without a projector token) |
| `POST /api/session` `{ seed?, key? }` | facilitator | Creates the session: `{ sessionId, facilitatorToken, projectorToken, seed }`. Refused (409) while a session is unfinished, unless the request carries that session's facilitator token |
| `GET /api/session` | facilitator (`Authorization: Bearer`) | The console view |
| `GET /api/report` | facilitator | Per unit: verification and the replayed final metrics |
| `GET /api/export` | facilitator | The results as a download: `ResultsExport` JSON (`src/net/results.ts`); `?format=md` a Markdown summary. Any time; labelled incomplete before the deadline |
| `POST /api/projector` | facilitator | A new projector token: `{ projectorToken }`. Projectors on the old one are disconnected (close 4003) |
| `GET /api/projection` | projector or facilitator | The current `projection` message |
| `POST /api/join` (a `join` envelope) | team | PREP only. `{ credential, bootstrap }`: a unique alias (case-insensitive) and a random credential |
| `WS /ws` | all | Subprotocols `['sdlc.1', 'auth.<token>']` |

On a unit socket the server first sends `bootstrap` (seed, state, the unit's accepted journal):
the recovery snapshot. Replay it with `journal.replay(config, seed, journal, envelope.tick)` if the
Lab was lost, or upload the local journal (`journal_upload`, deduplicated by `commandId`) if not;
then `follow()` to the envelope tick. After that: `tick` on every committed tick and state change,
`command_result` per `command`, `error` for refusals. Units send `status` after stepping (the
envelope tick is their Lab's tick; `ack: true` while standing on the pause tick; `digest`). A
`control` from a unit is refused with `not_facilitator`.

The facilitator socket receives `console` messages (`ConsoleMessage` in `console_view.ts`) on
every change and every 2 s, and sends `control` (`start`, `pause`, `resume`, `finish`) and
`display` (`{ view }`: `ecosystem`, `live`, `landscape`, or `reveal`, the final reveal, refused
with `wrong_state` before the finish and permanent after).

The projector socket receives `projection` messages (`ProjectionMessage` in `projection.ts`) on
connect, at most once a second while anything changes, and at once on a view switch; anything
it sends is refused with `not_facilitator`. The server builds the projection from its own
replays of the journals: decisions already stream in as `command` messages, so no extra upload
is needed; each unit's Lab is advanced incrementally to the common tick (the lowest tick
reached by the teams keeping up). Before the reveal it carries no latent defects or anything
derived from them, no seed, journals or policies (docs/07_MULTIPLAYER.md, "Projections and
security").

**Verification.** When the session finishes (deadline or Finish), the server replays each unit's
journal with the session seed up to the unit's final reported tick and compares `digest()` with
the unit's reported digest: `match`, `mismatch` or `no_digest`. A unit that reports the final
tick later is verified then.

**Persistence.** The whole state (session, journals, verification, the projector's view and
reveal, SHA-256 of the tokens; never the tokens) is written atomically at every tick boundary and after every join, control and command;
status reports are written within 0.5 s. A restart restores it; a session that was RUNNING comes
back PAUSED at its committed tick (`reason: facilitator`) and the facilitator resumes it. Tokens
stay valid across restarts. A state file from another build is refused if its session is
unfinished (run the matching build, or move the file) and deleted if finished.
Creating a new session replaces the previous one entirely: nothing is retained between sessions.

**Limits.** Origin check on HTTP and the WebSocket upgrade (requests without `Origin`, i.e. not
from a browser, pass; they still need a credential). HTTP bodies ≤ 16 KB, WebSocket messages ≤
256 KB, journal uploads ≤ 2000 entries, aliases ≤ 32 characters, ≤ 16 units, a per-socket message
rate cap. No TLS in the process: Fly and Render terminate it.

## Deploy

One process holds the session and the clock, so run exactly **one** instance with a persistent
volume, and never let the platform stop it during a workshop. Nothing is deployed from this
repository automatically.

**Fly.io** (`fly.toml`, `Dockerfile`):

```powershell
fly launch --copy-config --no-deploy
```

```powershell
fly volumes create sdlc_data --size 1 --region fra
```

```powershell
fly secrets set ADMIN_KEY=<random> ALLOWED_ORIGINS=https://<where the game is served>
```

```powershell
fly deploy
```

Keep it at one machine (`fly scale count 1`). `auto_stop_machines` is off.

**Render** (`render.yaml`, `Dockerfile`): New → Blueprint → this repository. The disk needs a
paid instance type (`starter`) and pins the service to one instance. `ADMIN_KEY` is generated
(read it in the dashboard); set `ALLOWED_ORIGINS` there. Auto-deploy is off (`autoDeployTrigger: 'off'`): deploy with Manual Deploy, between workshops only.

Then open `https://<host>/` for the console. Deploy between sessions only: a new build refuses an
unfinished session from the previous one. Back up `/data/session.json` after each workshop if the
results matter.

## Not done yet

- Hooking the game to the clock (`app.ts`, after v0.11/v0.12; see docs/07_MULTIPLAYER.md
  "Hooking `app.ts` to the follower").
- More than one concurrent session, observers, per-IP rate limits.
- The projector's view and reveal are tested with fake teams and fixed projections only; check
  them on the real projector.
- A Docker build and the Fly/Render configs are untested against the real platforms.
