import { NextResponse } from "next/server";
import {
  creditSystemOnline,
  findSystemOnlineByToken,
  payoutSystemOnline,
  playSystemOnlineSpin,
} from "@/lib/game/engine";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** API pública do jogo online do sistema (acesso só pelo token do link). */
export async function GET(_req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const hit = findSystemOnlineByToken(token);
  if (!hit) {
    return NextResponse.json({ error: "link_invalido" }, { status: 404 });
  }
  const g = hit.game;
  return NextResponse.json({
    ok: true,
    game: {
      name: g.name,
      gameName: g.gameName,
      cover: g.cover,
      balance: g.balance,
      meters: g.meters,
      period: g.period,
      gameConfig: g.gameConfig,
    },
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const hit = findSystemOnlineByToken(token);
  if (!hit) {
    return NextResponse.json({ error: "link_invalido" }, { status: 404 });
  }
  const body = await readJson(req);
  const action = String(body.action || "");

  if (action === "credit") {
    const result = creditSystemOnline(
      hit.empresaId,
      Number(body.amount) || 0,
      body.channel === "noteiro" ? "noteiro" : "pix",
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, game: result.game });
  }

  if (action === "payout") {
    const result = payoutSystemOnline(hit.empresaId, Number(body.amount) || 0);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, game: result.game });
  }

  if (action === "spin") {
    const result = playSystemOnlineSpin(
      hit.empresaId,
      Number(body.bet) || 0,
      Number(body.win) || 0,
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, game: result.game });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
