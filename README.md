# 🐀 Rat in a Kitchen

A 3D stealth heist game. You are a rat. Sneak out of your nest, raid the fridge, microwave,
cupboards, stove, dinner table, fruit basket, vegetable rack and trash — and drag the food back
to your hole without getting stomped, snapped, glued or eaten by the cat.

**Stack:** React + three.js (frontend) · Express + MongoDB/Mongoose (backend) · Blender (models)

## Run it

```bash
npm run install:all
npm run dev
```

Open http://localhost:5173 (API runs on :4000, proxied through Vite).

### MongoDB
Set `MONGODB_URI` in `server/.env` (local MongoDB or an Atlas connection string).
If MongoDB isn't reachable the server falls back to an in-memory store, and if the server
is down the client keeps progress in localStorage — the game is always playable.

### Blender models
```bash
blender -b -P tools/blender/make_models.py
```
Writes `client/public/models/{rat,human,cat}.glb`. The game loads them automatically and
falls back to built-in low-poly models when they're missing. Edit them in Blender and
re-export with the same names (model faces +X, rat fur material named `Fur`).

## Gameplay
- **Day/night:** lights off = human asleep. Lights on = human patrols with a vision cone.
  You can steal any time; food delivered with the lights on is worth 1.5×.
- **Levels (12):** each night the human stays awake longer, sees further, moves faster and
  adds defences: snap traps, glue traps, child-locks, motion sensors, the cat, tunnel plugging,
  and from night 9 a robot vacuum that bonks rats and eats dropped food.
- **Intro:** first-time players get a paper cut-out storybook intro (replay it from the menu).
- **Cinematic view:** the game fills the screen (F for fullscreen) with an overlay HUD, a
  context prompt that always says what you can do, and a compass to the nearest hole.
- **Digging:** hold Q against a wall or on the floor to dig a tunnel to the nest. Drop food
  into any tunnel; press Q at a hole to hide underground and pop out at another hole.
- **Teamwork:** two rats steal faster, break locks, carry heavy food at full speed and free
  each other from glue. Hide under the table — humans and cats can't see or reach you there.
- **Modes:** Solo · 2-player co-op (split screen) · Online Squad (room code, up to 4 players).

## Controls
| | Player 1 | Player 2 (co-op) |
|---|---|---|
| Look | Mouse / touchpad (click the game to capture it), drag, two-finger swipe, or ←/→ | ←/→ turn |
| Walk | W A S D, towards where you look | ↑/↓ |
| Sprint | Shift (stamina) | Right Ctrl |
| Grab food · pick up · help · free · drop | E / Space / left click (one press) | Enter |
| Dig (hold) / enter a hole | Q / right click | Right Shift |
| Overhead map · help · fullscreen · pause | V · H · F · Esc (sensitivity in the pause menu) | |

## Online squad (room codes)

Pick **Online Squad**, then **Create room**: the server makes a code like `RAT753`. Friends choose Online Squad → **Join** and type it.
Rooms hold 2–4 rats and people can join mid-night. A seat nobody is sitting in is still played by a computer-controlled rat, so a night is never short-handed.

How it works: the **host's browser runs the game** and streams a snapshot ~15×/s; guests send only their controls. The server (`server/src/rooms.js`, a small
dependency-free WebSocket endpoint at `/ws`) makes codes, assigns seats and relays messages. The host leaving ends the room. If you deploy behind a proxy, it must
pass WebSocket upgrades on `/ws`; set `ALLOWED_ORIGINS` (comma-separated) if the page is served from a different origin than the API.

Headless checks: `server` rooms are exercised by connecting real WebSocket clients; `client/tools/sim/nettest.sh` checks host↔guest sync;
`client/tools/sim/run.sh` and `scenario.sh` are the balance simulators.

## API
- `POST /api/players {name}` – create / log in
- `GET /api/players/:id` – progress
- `POST /api/players/:id/runs` – save a run (unlocks next level, best scores)
- `GET /api/leaderboard?level=&mode=` – top 10
