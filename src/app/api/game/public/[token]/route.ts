import { NextResponse } from "next/server";
import {
  creditSystemOnline,
  findSystemOnlineByToken,
  flushGameStore,
  hydrateGameStore,
  payoutSystemOnline,
  playSystemOnlineSpin,
} from "@/lib/game/engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ token: string }> };

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/** API pública do jogo online do sistema (acesso só pelo token do link). */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    await hydrateGameStore();
    const { token } = await ctx.params;
    const hit = findSystemOnlineByToken(token);
    if (!hit) {
      return jsonError("link_invalido", 404);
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
  } catch (err) {
    console.error("[game/public GET]", err);
    return jsonError("server_error", 500);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    await hydrateGameStore();
    const { token } = await ctx.params;
    const hit = findSystemOnlineByToken(token);
    if (!hit) {
      return jsonError("link_invalido", 404);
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
        return jsonError(result.error, result.status);
      }
      await flushGameStore();
      return NextResponse.json({ ok: true, game: result.game });
    }

    if (action === "payout") {
      const result = payoutSystemOnline(hit.empresaId, Number(body.amount) || 0);
      if ("error" in result) {
        return jsonError(result.error, result.status);
      }
      await flushGameStore();
      return NextResponse.json({ ok: true, game: result.game });
    }

    if (action === "spin") {
      const result = playSystemOnlineSpin(
        hit.empresaId,
        Number(body.bet) || 0,
        Number(body.win) || 0,
      );
      if ("error" in result) {
        return jsonError(result.error, result.status);
      }
      await flushGameStore();
      return NextResponse.json({ ok: true, game: result.game });
    }

    return jsonError("unknown_action", 400);
  } catch (err) {
    console.error("[game/public POST]", err);
    return jsonError("server_error", 500);
  }
}
