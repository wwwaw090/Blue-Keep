# Blue Keep

A pixel board game for 2 to 4 players (humans or bots). Build the manor, take the towers, claim the throne.

## Play

1. **Host** creates a room and shares the four-letter code, or **Play** starts a solo game against two bots.
2. Press **Start** once everyone has picked a hero.

## Rules

| Rule | Detail |
| --- | --- |
| **Roll** | 2d6, then click a glowing square to spend the steps. |
| **Doors** | You can walk between two squares when there is a doorway on either side of the shared wall. A tower or the throne only opens where a room opens onto it, so a wall facing a tower really is a wall. |
| **Blueprints** | Stepping onto an unbuilt square drafts three rooms. Pick one, rotate it with ⟳, pay its gems, and it is built under you. |
| **Loot** | Rooms carry gems, keys, swords and chests. Chests give two random items. Room effects (boots, traps, dice, portals, ghosts) trigger once per room. |
| **Towers** | Four towers hold the flags. A key captures an empty tower, and a capture ends your turn. A tower someone already holds stays theirs: heroes never duel, and you can walk straight through. |
| **Guardian** | The Stone Golem holds the top tower: a key summons it instead of claiming it. The table plays cards together — Strike (2 damage, +2 with a sword), Guard (out of its reach), or the card only your hero has: Rally (+1 to every strike), Cleave (3 damage, no sword), Ward (nobody loses an item) or Feint (its intent fizzles). The round resolves as soon as every card is down. The golem telegraphs its next move — Claw, Slam or Stomp — above its head; answer it with a guard or a ward. Kill it within six hands and the summoner takes the tower, or they are driven back out. A seat that sits out its turn clock is played by the bots, as everywhere else. |
| **Heroes** | Nothing is fought between players. They share squares freely and nobody takes anything from anyone; the only thief left is the ghost. Swords are the encounters damage resource: a strike spends one for +2. |
| **Flags** | Three flags open the throne — two in a four-player game, or once a game reaches round 13. Then walk onto the throne to win. |
| **Event wheel** | Spins at the end of every full round: gems, keys, boots, loot, ghost, quake, swap, storm. |
| **Turn clock** | 60 seconds. Miss it and a bot plays your seat until you act again. |
| **No dead ends** | The board is never allowed to become unplayable: if a player would be walled in, or a tower or the throne would be sealed off behind four rooms, the game knocks one doorway through. |

## Run locally

Needs Node 22.

    npm ci
    npm run dev

A database is optional (see [`.env.example`](.env.example)). Without one, games live in the server's memory and vanish on restart.

## Put it online (free)

1. Push this repository to GitHub. Both a `.gitignore` and a lockfile are committed, so `git add .` is safe.
2. On [Render](https://render.com): **New → Blueprint**, choose the repository, **Apply**.
3. Open the URL, press **Host**, send friends the link.

Using **New → Web Service** instead? Set these yourself:

| Setting | Value |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

The free server sleeps after 15 idle minutes and takes about a minute to wake. Unfinished games are lost when it sleeps or redeploys.

To keep them, set `DATABASE_URL` to any Postgres connection string (Neon has a free tier). There is no migration step: the table creates itself on first use, and the bootstrap is idempotent, so a redeploy never collides with an existing table.

GitHub Pages will not work: multiplayer needs a server.

## How it works

Server-authoritative and deliberately small — no websockets, no client game state.

- **One rules engine.** `src/game/engine.ts` is pure functions over a JSON `State`. The server runs every rule; the browser reuses the movement helpers to draw the glowing squares, so what you can click and what the server allows cannot drift apart.
- **Polling.** The client asks `GET /api/games/CODE?v=<version>` about twice a second (every 2.5 s while the tab is hidden). The answer is `204` when the caller is already current, a full `View` otherwise. Actions go to `POST /api/games/CODE`.
- **Events, not diffs.** Every rule emits a typed event with an id (`roll`, `move`, `flag`, `wheel`, …). Clients replay the events they have not seen as animations, then adopt the authoritative view. The server keeps the last 80.
- **Pacing.** Each event has a display duration (`DUR`), and the server schedules the next bot move after the animation queue would drain (`busy`). A game only advances while someone is polling — that is what keeps a free instance idle when nobody is playing.
- **Scheduling.** `due_at` on each row says when the current player is due to move, so a poll that has nothing to do is answered without reading the game state.
- **Storage.** `src/db/schema.ts` owns the table and the bootstrap SQL; a test fails if the two drift. Write paths take a row lock so simultaneous players cannot overwrite each other.

## Change things

| What | Where |
| --- | --- |
| Rooms, costs, odds, wheel, rules | `src/game/engine.ts` |
| Sprites, rooms, UI textures (PNG) | `public/art/` |
| Effects, music, narration (MP3) | `public/audio/` |
| Rebuild art / audio | `tools/make_art.py`, `tools/make_audio.py` |
| Pack/unpack the assets | `tools/pack_assets.mjs` (runs on `npm run assets`) |

`asset-pack/` holds the art and audio as text so a hand-upload survives anything. The build restores anything missing from `public/`, and every file records a sha256 that is checked on restore — a truncated pack fails loudly instead of shipping broken sprites. After changing art or audio:

    npm run assets

Art and audio are cached for a week, so renaming a changed sprite is the reliable way to bust a stale copy.

`art-src/` (the source sheets `tools/make_art.py` cuts up) is not tracked; regenerate from `public/art` or bring your own. Narration needs `piper-tts` and the `en_GB-alan-medium` voice, which is also not vendored.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the suite once (`npm run test:watch` to stay on it) |
| `npm run assets` | Rebuild `asset-pack/` from `public/` |

The suite covers the rules (`reach`, doors and rotations, the turn clock, `needOf`), the HTTP boundary (`parseAction`), a bot-only game driven purely by `tick` (always finishes, never walls anyone in), the store's poll/mutate loop, and schema drift. CI runs lint, types, tests and a build on every push.

## Limits

Worth knowing before you open the room to strangers:

- A player is identified by a random token in `localStorage`. Clear it and the seat is gone — a bot takes over the abandoned seat after a minute.
- Any four-letter code is readable by anyone who knows it (`me: -1` means spectator). Codes come from a 20-letter alphabet, so they are guessable in bulk. There is nothing sensitive in a game, but do not treat a code as a secret.
- Rate limits are in memory and per instance: 20 new games, 300 actions and 1200 polls a minute per IP. They are a brake on runaway clients, not a defence.
- Storage without `DATABASE_URL` is per process: a second instance, a redeploy or a free-tier sleep all drop unfinished games.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Images or sounds are missing | `public/art` and `public/audio` are gitignored and restored from `asset-pack/` at build time. Run the build, or `npm run assets` if the packs are the thing that is missing. |
| "asset-pack is corrupt" during build | A pack was edited or truncated. Restore the real bytes, then `npm run assets`. |
| Everyone is kicked after a deploy | No `DATABASE_URL`: games were in memory. |
| A player suddenly plays itself | The 60-second turn clock expired. Any action takes the seat back. |

## Credits

Font: Jersey 10 (SIL OFL, see `public/fonts/OFL.txt`). Narration: generated with Piper, voice `en_GB-alan-medium`.

Code licence: none declared yet — all rights reserved by default until one is added.
