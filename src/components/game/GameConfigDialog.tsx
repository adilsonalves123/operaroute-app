"use client";

import { useState } from "react";
import type { GameMachine } from "@/lib/game/types";
import { formatCredits, parseCredits } from "@/lib/game/format";
import { updateGameMachineConfig } from "@/lib/game/client";
import { GameMoneyInput } from "./GameMoneyInput";

export function GameConfigDialog({
  machine,
  onClose,
  onSaved,
}: {
  machine: GameMachine;
  onClose: () => void;
  onSaved: () => void;
}) {
  const cfg = machine.gameConfig;
  const [payPercent, setPayPercent] = useState(String(cfg.payPercent));
  const [bonusMin, setBonusMin] = useState(formatCredits(cfg.bonusMinEntrada));
  const [bronze, setBronze] = useState(formatCredits(cfg.bonuses.bronze.ceiling));
  const [rubi, setRubi] = useState(formatCredits(cfg.bonuses.rubi.ceiling));
  const [diamante, setDiamante] = useState(
    formatCredits(cfg.bonuses.diamante.ceiling),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = Math.min(95, Math.max(5, Math.round(Number(payPercent) || 0)));
  const hold = 100 - pay;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateGameMachineConfig(machine.id, {
        payPercent: pay,
        bonusMinEntrada: Math.floor(parseCredits(bonusMin)),
        bonuses: {
          bronze: { ceiling: Math.max(1, Math.floor(parseCredits(bronze))) },
          rubi: { ceiling: Math.max(1, Math.floor(parseCredits(rubi))) },
          diamante: {
            ceiling: Math.max(1, Math.floor(parseCredits(diamante))),
          },
        },
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-auto rounded-2xl border border-amber-700/40 bg-slate-950 p-5 shadow-2xl">
        <div className="flex gap-4">
          <img
            src={machine.gameCover || "/game/rubi-cover.jpg"}
            alt=""
            className="h-40 w-28 rounded-lg object-cover"
          />
          <div>
            <h2 className="text-xl font-semibold text-amber-400">
              Configuração · {machine.gameName ?? "Jogo"}
            </h2>
            <p className="text-sm text-slate-400">
              {machine.name} · {machine.barName}
            </p>
            <p className="mt-2 text-sm text-slate-400">
              Ex.: 70/30 — paga até 70% do arrecadado; bônus após{" "}
              {formatCredits(20000)}.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-300">
            % que pode pagar
            <input
              type="number"
              min={5}
              max={95}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={payPercent}
              onChange={(e) => setPayPercent(e.target.value)}
            />
          </label>
          <label className="text-sm text-slate-300">
            % da casa
            <input
              type="number"
              readOnly
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-400"
              value={hold}
            />
          </label>
          <label className="text-sm text-slate-300 sm:col-span-2">
            Arrecadação mínima p/ liberar bônus
            <GameMoneyInput value={bonusMin} onChange={setBonusMin} />
          </label>
          <label className="text-sm text-slate-300">
            Teto Bronze
            <GameMoneyInput value={bronze} onChange={setBronze} min={1} />
          </label>
          <label className="text-sm text-slate-300">
            Teto Rubi
            <GameMoneyInput value={rubi} onChange={setRubi} min={1} />
          </label>
          <label className="text-sm text-slate-300">
            Teto Diamante
            <GameMoneyInput value={diamante} onChange={setDiamante} min={1} />
          </label>
        </div>

        <p className="mt-3 text-sm text-amber-400/90">
          Resumo: paga até {pay}% · casa {hold}% · bônus após{" "}
          {formatCredits(parseCredits(bonusMin))}.
        </p>
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600"
            onClick={() => void save()}
            disabled={busy}
          >
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}
