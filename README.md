# Krikbuzz Live 🏏

A mobile-first, full-stack real-time cricket match centre. The `demo` match is simulated automatically by the backend, with a new delivery every 2.5 seconds, including innings transitions.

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

The server creates `server/krikbuzz.db` (or `DB_FILE` if set) on first run and seeds the `demo` match plus an admin account.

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
| GET | `/api/matches` | No | Match list and score |
| GET | `/api/matches/:id` | No | Match details and score |
| GET | `/api/matches/:id/balls?since=0` | No | Ordered ball replay after sequence |
| WS | `/ws?matchId=demo&since=0` | No | Replay missed balls, then live `ball` events |
| POST | `/api/matches/:id/predictions` | Bearer | One over prediction per fan |
| GET | `/api/matches/:id/leaderboard` | No | Points leaderboard |
| GET | `/api/matches/:id/chat` | No | Recent chat history |
| POST | `/api/matches/:id/chat` | Bearer | Moderated chat (5 requests / 10 seconds) |
| POST | `/api/matches/:id/ask` | Bearer | Ask a question about stored match data |
| POST | `/api/matches/:id/simulate` | Admin | Generate a demo delivery immediately |

The match score in `GET /api/matches/:id` and live ball events includes `scorecards` for every innings so far. Each innings includes the full synthetic XI for the batting side (runs, balls, fours, sixes, strike rate and status) and all 11 players for the bowling side (overs, maidens, runs, wickets and economy), including zero figures for players yet to participate. Innings one is India batting and Australia bowling; innings two reverses those sides. The client shows the familiar batting and bowling tables for each innings.

## Realtime delivery guarantees

Every delivery is persisted with a monotonically increasing match sequence before it is broadcast. A client connects with its last seen `seq`; the WebSocket handler synchronously sends all stored rows after that sequence in ascending order before adding the socket to the live subscriber set. This avoids a live delivery overtaking the replay in the single-process hub. The client deduplicates sequence numbers and reconnects with its latest sequence.

## Prediction scoring

Predictions are accepted only before the target over begins. A unique database constraint enforces one prediction per user, match, innings and over. At the end of an over, exact bucket matches score 10 points and an adjacent bucket scores 3 points.

## Notes / next production steps

- This starter uses a single-process WebSocket hub. For horizontal scale, publish delivery events through Redis Pub/Sub and have each API instance subscribe to the match channel.
- SQLite is ideal for a self-contained assessment/demo. For production multi-instance deployment, migrate to PostgreSQL and add Redis for shared fan-out and distributed rate limiting.
- The demo simulator is intentionally a synthetic feed, not a licensed live cricket data provider.
- The simulator starts the next innings on its next 2.5-second tick after 20 overs, without the previous multi-second break.
- The scorecard uses full 11-player synthetic demo lineups for India and Australia; names and generated performances are not official live team sheets or a licensed score feed.
- Configure HTTPS/WSS, a strong secret, secure hosting, provider-specific moderation, observability and backups before production use.
