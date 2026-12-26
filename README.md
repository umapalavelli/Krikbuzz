# Krikbuzz Live 🏏

A mobile-first, full-stack real-time cricket match centre. Its home schedule contains four clearly labeled simulated demo fixtures with eight unique teams: one continuously simulated live match (`demo`), a completed sample, and two upcoming matches. The later fixtures use fictional teams and player names. Only `demo` receives simulated deliveries (about every 2.5 seconds); its completed result and scorecard remain visible for 15 seconds before the same fixture starts a clean new cycle. Simulated fixtures and scores are not real cricket data.

## Stack
- **Client:** React 18 + Vite
- **API:** Node.js + Express
- **Realtime:** WebSocket (`ws`)
- **Persistence:** SQLite (`better-sqlite3`, WAL mode)
- **Auth:** bcrypt password hashing + JWT bearer tokens
- **AI:** OpenAI-compatible chat completions endpoint (optional); deterministic, data-safe fallbacks work without an API key

## Requirements
- Node.js 20+
- npm 9+

## Run locally

```bash
# from the project root
npm install
cp server/.env.example server/.env
# Set a strong JWT_SECRET and change the admin password in server/.env
npm run dev
```

Open **http://localhost:5173**. API health: **http://localhost:4000/api/health**.

The server creates `server/krikbuzz.db` (or `DB_FILE` if set) on first run and seeds the daily synthetic fixture schedule plus an admin account. The home page groups matches by Live, Upcoming, and Completed; opening the live `demo` fixture shows its score, ball feed, chat, predictions, leaderboard, and Ask the Match. Only the live demo accepts predictions and simulated deliveries.

The schedule uses UTC dates and sample slots: completed England vs Pakistan demo at 09:30, live India vs Australia demo at 12:00, Coastal Comets vs Highland Meteors at 17:00, and Desert Foxes vs Forest Guardians at 20:00. Each team and player lineup appears only once in the day's synthetic schedule. The completed sample opens a full synthetic scorecard with each batter's figures and each bowler's overs, conceded runs, wickets, and economy. These fictional teams, players, results and times are illustrative, not a real-world schedule. The fixture/source metadata keeps a future real cricket data provider separate from synthetic data.

### Demo admin
The default local-only credentials are:
- Email: `admin@krikbuzz.local`
- Password: `ChangeMe123!`

Change these in `server/.env` before exposing the app to a network. Admin-only simulator endpoint: `POST /api/matches/demo/simulate`.

### Optional AI provider
Set `LLM_API_URL`, `LLM_API_KEY` and `LLM_MODEL` in `server/.env` to an OpenAI-compatible chat-completions endpoint (for example, a compatible hosted provider). Commentary calls are asynchronous and cannot hold up delivery persistence or fan-out. Ask the match sends the question and stored match facts, including the player scorecard, to the configured model; without a configured provider or when it times out, it uses deterministic, data-based answers. Moderation has a local safety filter and can additionally call the configured model.

## API contract

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | No | `{ "status": "ok" }` |
| POST | `/api/auth/signup` | No | Create a fan account |
| POST | `/api/auth/login` | No | Login and receive `{ token, user }` |
| GET | `/api/auth/me` | Bearer | Current user |
| GET | `/api/matches?date=YYYY-MM-DD` | No | That UTC date's fixtures and scores; defaults to today |
| GET | `/api/matches/:id` | No | Match details and score |
| GET | `/api/matches/:id/balls?since=0` | No | Ordered ball replay after sequence |
| WS | `/ws?matchId=demo&since=0` | No | Replay missed balls, then live `ball` events |
| POST | `/api/matches/:id/predictions` | Bearer | One over prediction per fan |
| GET | `/api/matches/:id/leaderboard` | No | Points leaderboard |
| GET | `/api/matches/:id/chat` | No | Recent chat history |
| POST | `/api/matches/:id/chat` | Bearer | Moderated chat (5 requests / 10 seconds) |
| POST | `/api/matches/:id/ask` | Bearer | Ask a question about stored match data |
| POST | `/api/matches/:id/simulate` | Admin | Generate a demo delivery immediately |

The match score in `GET /api/matches/:id` and live ball events includes scorecards for every innings so far. Each innings includes the full synthetic XI for the batting side (runs, balls, fours, sixes, strike rate and status) and only designated bowlers or bowling all-rounders for the bowling side (overs, maidens, runs, wickets and economy), including zero figures for eligible players yet to bowl. The two batters at the crease are marked not out immediately, including a new batter before they face a delivery; each innings also exposes its overs. The innings switch batting and bowling sides. A successful chase ends as soon as the target is passed; otherwise an innings ends after 20 overs or 10 wickets. The completed result is saved to match history and displayed for 15 seconds before the live demo begins a clean new cycle.

## Realtime delivery guarantees

Every delivery is persisted with a monotonically increasing match sequence before it is broadcast. A client connects with its last seen `seq`; the WebSocket handler synchronously sends all stored rows after that sequence in ascending order before adding the socket to the live subscriber set. This avoids a live delivery overtaking the replay in the single-process hub. The client deduplicates sequence numbers and reconnects with its latest sequence.

## Prediction scoring

Predictions are accepted only before the target over begins. A unique database constraint enforces one prediction per user, match, innings and over. At the end of an over, exact bucket matches score 10 points and an adjacent bucket scores 3 points.

## Notes / next production steps

- This starter uses a single-process WebSocket hub. For horizontal scale, publish delivery events through Redis Pub/Sub and have each API instance subscribe to the match channel.
- SQLite is ideal for a self-contained assessment/demo. For production multi-instance deployment, migrate to PostgreSQL and add Redis for shared fan-out and distributed rate limiting.
- All fixture, lineup, performance and score data is simulated demo data, not a licensed live cricket data provider. Never present it as actual live cricket.
- The simulator starts the next innings on its next 2.5-second tick after 20 overs or an all-out, without a multi-second break. The 15-second completed-match pause is persisted across server restarts.
- All four fixtures use generated demo performances; the fictional Coastal Comets, Highland Meteors, Desert Foxes, and Forest Guardians are not real-world teams or official live team sheets.
- Configure HTTPS/WSS, a strong secret, secure hosting, provider-specific moderation, observability and backups before production use.
