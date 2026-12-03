import { NextResponse } from "next/server";
import { requireAcesso } from "@/lib/equipe/require-acesso";
import {
  cancelClosure,
  confirmClosure,
  createMachine,
  creditMachine,
  ensureSystemOnline,
  getPublicState,
  payoutMachine,
  regenerateSystemOnlineToken,
  resetGameStore,
  resetPeriod,
  searchCatalog,
  startClosure,
  transferMachine,
  updateGameConfig,
} from "@/lib/game/engine";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path?: string[] }> };

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/**
 * API Game isolada por empresa_id do login.
 * Dono A nunca vê máquinas/leituras do dono B.
 */
export async function GET(req: Request, ctx: Ctx) {
  const auth = await requireAcesso("pontos", "ver");
  if (!auth.ok) return auth.response;
  const empresaId = auth.profile.empresa_id;

  const parts = (await ctx.params).path ?? [];
  const joined = parts.join("/");

  if (joined === "state" || parts.length === 0) {
    // Garante que o jogo online do sistema exista (link permanente por empresa).
    ensureSystemOnline(empresaId);
    return ok(getPublicState(empresaId));
  }
  if (parts[0] === "catalog") {
    const q = new URL(req.url).searchParams.get("q") || "";
    return ok({ items: searchCatalog(empresaId, q) });
  }
  return fail("not_found", 404);
}

export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireAcesso("pontos", "editar");
  if (!auth.ok) return auth.response;
  const empresaId = auth.profile.empresa_id;

  const parts = (await ctx.params).path ?? [];
  const body = await readJson(req);

  if (parts[0] === "reset") {
    return ok(resetGameStore(empresaId));
  }

  if (parts[0] === "system-online" && parts[1] === "ensure") {
    return ok({ ok: true, game: ensureSystemOnline(empresaId) });
  }
  if (parts[0] === "system-online" && parts[1] === "regen-token") {
    return ok({ ok: true, game: regenerateSystemOnlineToken(empresaId) });
  }

  if (parts[0] === "machines" && parts.length === 1) {
    const result = createMachine(empresaId, {
      number: String(body.number || ""),
      serial: body.serial ? String(body.serial) : undefined,
      barId: String(body.barId || ""),
      gameId: body.gameId ? String(body.gameId) : null,
      gameName: body.gameName ? String(body.gameName) : null,
    });
    if ("error" in result) return fail(result.error, result.status);
    return ok(result, 201);
  }

  if (parts[0] === "machines" || parts[0] === "terminals") {
    const machineId = parts[1];
    const action = parts.slice(2).join("/");
    if (!machineId || !action) return fail("not_found", 404);

    if (action === "transfer") {
      const result = transferMachine(
        empresaId,
        machineId,
        String(body.toBarId || ""),
      );
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "period/reset") {
      const result = resetPeriod(empresaId, machineId);
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "game-config") {
      const result = updateGameConfig(empresaId, machineId, body);
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "credit") {
      const channel = body.channel === "pix" ? "pix" : "noteiro";
      const result = creditMachine(
        empresaId,
        machineId,
        channel,
        Number(body.amount) || 0,
      );
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "payout") {
      const result = payoutMachine(
        empresaId,
        machineId,
        Number(body.amount) || 0,
      );
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "closure/start") {
      const result = startClosure(empresaId, machineId);
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "closure/cancel") {
      const result = cancelClosure(empresaId, machineId);
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
    if (action === "closure/confirm") {
      const result = confirmClosure(
        empresaId,
        machineId,
        Number(body.cashCounted) || 0,
      );
      if ("error" in result) return fail(result.error, result.status);
      return ok(result);
    }
  }

  return fail("not_found", 404);
}
