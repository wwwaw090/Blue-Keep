import { createGame, validToken } from "@/game/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!validToken(body?.token)) return Response.json({ error: "token" }, { status: 400 });
  return Response.json(await createGame(body.token, body.solo === true));
}
