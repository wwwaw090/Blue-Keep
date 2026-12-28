# Blue Keep

A pixel board game for 2 to 4 players (humans or bots). Build the manor, take the towers, claim the throne.

- **Roll**, then click a glowing square to walk.
- **Step onto blueprint** to draft 1 of 3 rooms. Gems pay, ⟳ rotates.
- **A key captures a tower.** Rival towers need a dice duel; a sword adds +2.
- **Fill your flag slots**, then reach the throne.
- The **event wheel** spins after every round.

## Put it online (free)

1. Push this folder to a GitHub repository.
2. On [Render](https://render.com): **New → Blueprint**, choose the repository, **Apply**.
3. Open the URL, press **Host**, send friends the link.

Using **New → Web Service** instead? Set these yourself:

| Setting | Value |
| --- | --- |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |

`asset-pack/` holds the art and audio as text; the build restores anything missing from `public/`. Upload the whole folder.

The free server sleeps after 15 idle minutes and takes about a minute to wake. Unfinished games are lost when it sleeps or redeploys.
To keep them, set `DATABASE_URL` to any Postgres connection string (Neon has a free tier). The table creates itself.

GitHub Pages will not work: multiplayer needs a server.

## Run locally

Needs Node 22. A database is optional (see `.env.example`).

    npm install
    npm run dev

## Change things

| What | Where |
| --- | --- |
| Rooms, costs, odds, wheel, rules | `src/game/engine.ts` |
| Sprites, rooms, UI textures (PNG) | `public/art/` |
| Effects, music, narration (MP3) | `public/audio/` |
| Rebuild art / audio | `tools/make_art.py`, `tools/make_audio.py` |

After changing art or audio, run `node tools/pack_assets.mjs`.

Font: Jersey 10 (SIL OFL). Narration: generated with Piper, voice `en_GB-alan-medium`.
