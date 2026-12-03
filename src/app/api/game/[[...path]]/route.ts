import { NextResponse } from "next/server";
import { requireAcesso } from "@/lib/equipe/require-acesso";
import {
  cancelClosure,
  confirmClosure,
  createMachine,
  creditMachine,
  ensureSystemOnline,
  flushGameStore,
  getPublicState,
  hydrateGameStore,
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
export const runtime = "nodejs";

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

async function withStore<T>(
  mutate: boolean,
  fn: () => T | Promise<T>,
): Promise<T> {
  await hydrateGameStore();
  const result = await fn();
  if (mutate) await flushGameStore();
  return result;
}

/**
 * API Game isolada por empresa_id do login.
 * Dono A nunca vê máquinas/leituras do dono B.
 */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const auth = await requireAcesso("pontos", "ver");
    if (!auth.ok) return auth.response;
    const empresaId = auth.profile.empresa_id;

    const parts = (await ctx.params).path ?? [];
    const joined = parts.join("/");

    if (joined === "state" || parts.length === 0) {
      return ok(
        await withStore(true, () => {
          ensureSystemOnline(empresaId);
          return getPublicState(empresaId);
        }),
      );
    }
    if (parts[0] === "catalog") {
      const q = new URL(req.url).searchParams.get("q") || "";
      return ok(
        await withStore(false, () => ({ items: searchCatalog(empresaId, q) })),
      );
    }
    return fail("not_found", 404);
  } catch (err) {
    console.error("[game GET]", err);
    return fail("server_error", 500);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const auth = await requireAcesso("pontos", "editar");
    if (!auth.ok) return auth.response;
    const empresaId = auth.profile.empresa_id;

    const parts = (await ctx.params).path ?? [];
    const body = await readJson(req);

    if (parts[0] === "reset") {
      return ok(await withStore(true, () => resetGameStore(empresaId)));
    }

    if (parts[0] === "system-online" && parts[1] === "ensure") {
      return ok(
        await withStore(true, () => ({
          ok: true,
          game: ensureSystemOnline(empresaId),
        })),
      );
    }
    if (parts[0] === "system-online" && parts[1] === "regen-token") {
      return ok(
        await withStore(true, () => ({
          ok: true,
          game: regenerateSystemOnlineToken(empresaId),
        })),
      );
    }

    if (parts[0] === "machines" && parts.length === 1) {
      const result = await withStore(true, () =>
        createMachine(empresaId, {
          number: String(body.number || ""),
          serial: body.serial ? String(body.serial) : undefined,
          barId: String(body.barId || ""),
          gameId: body.gameId ? String(body.gameId) : null,
          gameName: body.gameName ? String(body.gameName) : null,
        }),
      );
      if ("error" in result) return fail(result.error, result.status);
      return ok(result, 201);
    }

    if (parts[0] === "machines" || parts[0] === "terminals") {
      const machineId = parts[1];
      const action = parts.slice(2).join("/");
      if (!machineId || !action) return fail("not_found", 404);

      if (action === "transfer") {
        const result = await withStore(true, () =>
          transferMachine(empresaId, machineId, String(body.toBarId || "")),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "period/reset") {
        const result = await withStore(true, () =>
          resetPeriod(empresaId, machineId),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "game-config") {
        const result = await withStore(true, () =>
          updateGameConfig(empresaId, machineId, body),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "credit") {
        const channel = body.channel === "pix" ? "pix" : "noteiro";
        const result = await withStore(true, () =>
          creditMachine(empresaId, machineId, channel, Number(body.amount) || 0),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "payout") {
        const result = await withStore(true, () =>
          payoutMachine(empresaId, machineId, Number(body.amount) || 0),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "closure/start") {
        const result = await withStore(true, () =>
          startClosure(empresaId, machineId),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "closure/cancel") {
        const result = await withStore(true, () =>
          cancelClosure(empresaId, machineId),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
      if (action === "closure/confirm") {
        const result = await withStore(true, () =>
          confirmClosure(
            empresaId,
            machineId,
            Number(body.cashCounted) || 0,
          ),
        );
        if ("error" in result) return fail(result.error, result.status);
        return ok(result);
      }
    }

    return fail("not_found", 404);
  } catch (err) {
    console.error("[game POST]", err);
    return fail("server_error", 500);
  }
}
