# TEAM LUDO 6

A complete, real-time multiplayer **D12 Team Ludo** web app for friends playing in private rooms — **no login, no passwords, no Firebase required!**

## Features

- **Guest Entry System**: Enter your display name, pick an avatar, and instantly Create or Join a private room with a 6-character code or `/join/:code` invite link.
- **2 Team Modes**:
  - **4-Player (`4p`)**: 2 Teams of 2 (`A1, B1, A2, B2`), 52 shared squares, 5 home columns, `+8` star safe squares.
  - **6-Player (`6p`)**: 3 Teams of 2 (`A1, B1, C1, A2, B2, C2`) on a custom hexagonal board, 78 shared squares, 5 home columns, `+12` star safe squares.
- **Authoritative D12 Rules**:
  - Server-generated D12 (`1–12`) using `crypto.randomInt(1, 13)`.
  - Exit home only on `1` or `6`. Any `1–12` moves on-board tokens.
  - Landing on a non-safe square captures all opponent tokens & grants **1 extra turn** (capture-only).
  - No blockades, no friendly fire, exact finish roll (`56`/`82`), skipped finished players, immediate 8-token team victory.
- **Host Controls**: Switch `4p`/`6p` mode, swap/assign players between teams, open/close empty slots, enable/disable player self-selection, remove players (cannot rejoin), start match, end match, rematch, and close room.
- **Real-Time Social**: Room-wide chat, **server-enforced Team-only private chat**, and floating emoji reactions.
- **Reliability & Reconnect**: Per-room serialized FIFO action queue, `stateVersion` + `actionId` idempotency, rate limiting, SHA-256 hashed session tokens, 30s server turn timer, 60s reconnect grace window + auto-play, automatic host transfer, and Supabase PostgreSQL persistence.
- **Modern Gaming UI**: Dark navy/purple theme, animated faceted D12 die, square-by-square token hopping, destination preview, stacked token picker, Web Audio SFX (mute toggle), confetti winner screen, match history, and mobile drawer chat.

## Project Structure

```text
/shared   — Pure TypeScript types, constants, Zod v4 schemas, Socket contracts, 4P/6P boards & D12 engine
/server   — Express + Socket.IO authoritative backend + Supabase PostgreSQL repository
/client   — React + TypeScript + Vite + Tailwind CSS + React Router + Zustand + Framer Motion
```

## Local Setup

```bash
npm install
npm run build:shared
```

### Supabase Setup

1. Create a project at **https://supabase.com/dashboard**.
2. Open **SQL Editor → New Query**, paste [001_guest_schema.sql](server/db/migrations/001_guest_schema.sql), and click **Run**.
3. Copy `server/.env.example` → `server/.env` and set:
   ```env
   PORT=3000
   CORS_ORIGINS=http://localhost:5173
   PERSISTENCE_MODE=supabase
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   ```
   *(Use the HTTPS Project API URL, NOT the `postgresql://` string. Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend code!)*
4. Optionally copy `client/.env.example` → `client/.env` for local Vite dev:
   ```env
   VITE_API_URL=http://localhost:3000
   VITE_SOCKET_URL=http://localhost:3000
   ```

### Run Locally

```bash
# Development (hot reload)
npm run dev

# Production build & start
npm run build
npm start

# Typecheck & Tests
npm run typecheck
npm test
```

## Deployment

### Backend on Render
1. Push this repo to GitHub and create a new **Web Service** on Render (or use `render.yaml`).
2. Build Command: `npm install && npm run build:shared && npm run build:server`
3. Start Command: `node server/dist/src/index.js`
4. Set environment variables: `NODE_ENV=production`, `PERSISTENCE_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `CORS_ORIGINS=https://your-vercel-app.vercel.app`.

### Frontend on Vercel
1. Import the repo into Vercel and set **Root Directory** to `client`.
2. Build Command: `npm run build` · Output Directory: `dist`.
3. Set environment variables:
   - `VITE_API_URL=https://your-render-service.onrender.com`
   - `VITE_SOCKET_URL=https://your-render-service.onrender.com`
4. `client/vercel.json` handles SPA routing for `/create`, `/join/:code`, and `/room/:code`.
