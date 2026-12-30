import { validToken } from "@/game/action";
import { allow, clientKey } from "@/game/limit";
import { createGame } from "@/game/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!allow(`create:${clientKey(req)}`, 20, 60_000)) return Response.json({ error: "slow down" }, { status: 429 });

  const body = await req.json().catch(() => null);
  if (!validToken(body?.token)) return Response.json({ error: "token" }, { status: 400 });

  try {
    return Response.json(await createGame(body.token, body.solo === true));
  } catch (e) {
    console.error("could not create a game", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
