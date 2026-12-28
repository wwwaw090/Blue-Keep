import { mutate, readGame, validToken } from "@/game/store";
import type { Action } from "@/game/engine";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ code: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  const token = req.headers.get("x-token") ?? "";
  const known = Number(new URL(req.url).searchParams.get("v") ?? 0);
  const game = await readGame(code, token, known);
  if (!game) return Response.json({ error: "not found" }, { status: 404 });
  if (game === "same") return new Response(null, { status: 204 });
  return Response.json(game);
}

export async function POST(req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  const body = await req.json().catch(() => null);
  if (!validToken(body?.token) || typeof body?.action?.t !== "string")
    return Response.json({ error: "bad request" }, { status: 400 });
  const game = await mutate(code, body.token, body.action as Action);
  if (!game) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(game);
}
