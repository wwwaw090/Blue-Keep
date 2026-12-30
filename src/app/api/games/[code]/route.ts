import { parseAction, validCode, validToken } from "@/game/action";
import { allow, clientKey } from "@/game/limit";
import { mutate, readGame } from "@/game/store";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ code: string }> };

export async function GET(req: Request, { params }: Ctx) {
  // polling is ~2 requests a second per player, so this is only a runaway brake
  if (!allow(`read:${clientKey(req)}`, 1200, 60_000)) return new Response(null, { status: 429 });

  const code = (await params).code.toUpperCase();
  const token = req.headers.get("x-token") ?? "";
  const known = Number(new URL(req.url).searchParams.get("v") ?? 0);
  try {
    const game = await readGame(code, token, known);
    if (!game) return Response.json({ error: "not found" }, { status: 404 });
    if (game === "same") return new Response(null, { status: 204 });
    return Response.json(game);
  } catch (e) {
    console.error(`could not read game ${code}`, e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  if (!allow(`act:${clientKey(req)}`, 300, 60_000)) return Response.json({ error: "slow down" }, { status: 429 });

  const code = (await params).code.toUpperCase();
  const body = await req.json().catch(() => null);
  if (!validCode(code) || !validToken(body?.token)) return Response.json({ error: "bad request" }, { status: 400 });
  const action = parseAction(body?.action);
  if (!action) return Response.json({ error: "bad request" }, { status: 400 });

  try {
    const game = await mutate(code, body.token, action);
    if (!game) return Response.json({ error: "not found" }, { status: 404 });
    return Response.json(game);
  } catch (e) {
    console.error(`could not apply ${action.t} to game ${code}`, e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
