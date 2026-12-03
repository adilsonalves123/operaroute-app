"use client";

import { useCallback, useEffect, useState } from "react";
import { formatCredits } from "@/lib/game/format";

type PublicGame = {
  name: string;
  gameName: string;
  cover: string;
  balance: number;
  meters: { entrada: number; saida: number };
  gameConfig: { payPercent: number; holdPercent: number };
};

export function OnlinePlayClient({ token }: { token: string }) {
  const [game, setGame] = useState<PublicGame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastWin, setLastWin] = useState(0);
  const [bet, setBet] = useState(10);
  const [flash, setFlash] = useState<string | null>(null);

  const readJson = async (res: Response) => {
    const text = await res.text();
    if (!text) {
      throw new Error(
        res.ok ? "Resposta vazia do servidor" : `Erro ${res.status}`,
      );
    }
    try {
      return JSON.parse(text) as Record<string, unknown> & {
        error?: string;
        game?: PublicGame;
      };
    } catch {
      throw new Error(`Resposta inválida (${res.status})`);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/game/public/${token}`, { cache: "no-store" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error || "Link inválido");
      if (!json.game) throw new Error("Jogo não encontrado");
      setGame(json.game);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha");
      setGame(null);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/game/public/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error || "Falha");
      if (!json.game) throw new Error("Resposta sem jogo");
      setGame({
        name: json.game.name,
        gameName: json.game.gameName,
        cover: json.game.cover,
        balance: json.game.balance,
        meters: json.game.meters,
        gameConfig: json.game.gameConfig,
      });
      return json.game as PublicGame & { balance: number };
    } finally {
      setBusy(false);
    }
  };

  const spin = async () => {
    if (!game || busy) return;
    if (game.balance < bet) {
      setFlash("Saldo insuficiente — coloque crédito");
      return;
    }
    // Casa a favor: maioria sem prêmio; ganho limitado pela % configurada.
    const payPct = game.gameConfig?.payPercent ?? 70;
    const roll = Math.random();
    let win = 0;
    if (roll > 0.62) {
      const mult = roll > 0.92 ? 3 : roll > 0.8 ? 2 : 1;
      win = Math.floor(bet * mult * (payPct / 100));
    }
    try {
      await post({ action: "spin", bet, win });
      setLastWin(win);
      setFlash(win > 0 ? `Ganhou ${formatCredits(win)}` : "Sem prêmio nesta rodada");
    } catch (err) {
      setFlash(err instanceof Error ? err.message : "Falha na jogada");
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-900/50 bg-slate-950 p-6 text-center text-red-300">
        Link inválido ou expirado.
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-6 text-center text-slate-400">
        Carregando jogo…
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-amber-800/40 bg-slate-950 p-5 shadow-2xl">
      <div className="flex gap-3">
        <img
          src={game.cover || "/game/rubi-cover.jpg"}
          alt=""
          className="h-28 w-20 rounded-lg object-cover"
        />
        <div>
          <h1 className="text-xl font-semibold text-amber-400">{game.gameName}</h1>
          <p className="text-sm text-slate-400">{game.name}</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatCredits(game.balance)}
          </p>
          <p className="text-xs text-slate-500">
            E permanente {formatCredits(game.meters.entrada)} · S permanente{" "}
            {formatCredits(game.meters.saida)}
          </p>
        </div>
      </div>

      {flash && (
        <p className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-amber-200">
          {flash}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {[10, 50, 100].map((v) => (
          <button
            key={v}
            type="button"
            disabled={busy}
            className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
            onClick={() =>
              void post({ action: "credit", amount: v, channel: "pix" })
                .then(() => setFlash(`Crédito +${formatCredits(v)}`))
                .catch((e) => setFlash(String(e.message || e)))
            }
          >
            +{formatCredits(v)}
          </button>
        ))}
        <button
          type="button"
          disabled={busy || game.balance <= 0}
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-40"
          onClick={() =>
            void post({ action: "payout", amount: game.balance })
              .then(() => {
                setLastWin(0);
                setFlash("Baixa do saldo · soma à Saída permanente");
              })
              .catch((e) => setFlash(String(e.message || e)))
          }
        >
          Dar baixa
        </button>
      </div>

      <div className="flex items-center gap-3">
        <label className="text-sm text-slate-300">
          Aposta
          <select
            className="ml-2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1"
            value={bet}
            onChange={(e) => setBet(Number(e.target.value))}
          >
            {[5, 10, 20, 50].map((v) => (
              <option key={v} value={v}>
                {formatCredits(v)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={busy || game.balance < bet}
          className="rounded-lg bg-amber-700 px-5 py-2 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40"
          onClick={() => void spin()}
        >
          Jogar
        </button>
        <span className="text-sm text-slate-400">
          Último: {formatCredits(lastWin)}
        </span>
      </div>

      <p className="text-xs text-slate-500">
        Jogo do sistema (não é máquina). Leituras permanentes ficam na operação
        dona deste link.
      </p>
    </div>
  );
}
