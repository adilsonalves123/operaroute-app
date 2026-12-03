"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  cancelGameClosure,
  confirmGameClosure,
  createGameMachine,
  creditGameMachine,
  fetchGameState,
  payoutGameMachine,
  regenSystemOnlineLink,
  resetGameOps,
  resetGamePeriod,
  searchGameCatalog,
  startGameClosure,
  transferGameMachine,
} from "@/lib/game/client";
import { formatCredits, formatDateTime, parseCredits } from "@/lib/game/format";
import type { GameCatalogItem, GameMachine, GameState } from "@/lib/game/types";
import { GameConfigDialog } from "./GameConfigDialog";
import { GameMoneyInput } from "./GameMoneyInput";
import { Copy, ExternalLink, Link2, Settings2 } from "lucide-react";

type Tab = "maquinas" | "ao-vivo" | "coleta" | "jogos";

export function GameCentralPanel() {
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("maquinas");
  const [selectedId, setSelectedId] = useState("");
  const [configId, setConfigId] = useState<string | null>(null);

  const [number, setNumber] = useState("01");
  const [barId, setBarId] = useState("bar-aurora");
  const [gameQuery, setGameQuery] = useState("");
  const [gameHits, setGameHits] = useState<GameCatalogItem[]>([]);
  const [pickedGame, setPickedGame] = useState<GameCatalogItem | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [cashInput, setCashInput] = useState("");

  const refresh = useCallback(async () => {
    try {
      const next = await fetchGameState();
      setState(next);
      setError(null);
      if (!selectedId) {
        const first = Object.keys(next.machines)[0];
        if (first) setSelectedId(first);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar Game");
    }
  }, [selectedId]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => {
      void searchGameCatalog(gameQuery).then((res) => {
        if (!cancelled) setGameHits(res.items);
      });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [gameQuery]);

  const machines = useMemo(
    () => (state ? Object.values(state.machines) : []),
    [state],
  );
  const selected =
    (selectedId && state?.machines[selectedId]) || machines[0] || null;

  const notify = (msg: string) => {
    setFlash(msg);
    window.setTimeout(() => setFlash(null), 2800);
  };

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      notify(okMsg);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Falha");
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-slate-300">
        {error ?? "Carregando módulo Game…"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-amber-400">
            Painel Game · Rubi
          </h2>
          <p className="text-xs text-slate-500">
            Dados só da sua empresa · outros donos não veem esta leitura
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
            onClick={() => void refresh()}
          >
            Atualizar
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-red-900/60 px-3 py-1.5 text-sm text-red-300 hover:bg-red-950/40"
            onClick={() =>
              void run(() => resetGameOps(), "Ops Game resetado")
            }
          >
            Reset Game
          </button>
        </div>
      </div>

      {flash && (
        <p className="rounded-lg border border-amber-800/50 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
          {flash}
        </p>
      )}

      {state.systemOnline && (
        <SystemOnlineCard
          state={state}
          busy={busy}
          onRun={run}
          onRefresh={refresh}
        />
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
        {(
          [
            ["maquinas", "Máquinas"],
            ["ao-vivo", "Ao vivo"],
            ["coleta", "Coleta"],
            ["jogos", "Jogos"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-md px-3 py-1.5 text-sm ${
              tab === id
                ? "bg-amber-700 text-white"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "maquinas" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
            <h3 className="mb-3 font-medium text-slate-100">Cadastro</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-300">
                Número da máquina
                <input
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </label>
              <label className="text-sm text-slate-300">
                Ponto / bar
                <select
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  value={barId}
                  onChange={(e) => setBarId(e.target.value)}
                >
                  {state.bars.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm text-slate-300 sm:col-span-2">
                Jogo (buscar)
                <input
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  value={gameQuery}
                  onChange={(e) => {
                    setGameQuery(e.target.value);
                    setPickedGame(null);
                  }}
                  placeholder="Ex.: Ru"
                />
              </label>
            </div>
            <ul className="mt-2 max-h-36 space-y-1 overflow-auto">
              {gameHits.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                      pickedGame?.id === g.id
                        ? "bg-amber-900/40 text-amber-200"
                        : "bg-slate-900 hover:bg-slate-800"
                    }`}
                    onClick={() => {
                      setPickedGame(g);
                      setGameQuery(`${g.name} · ${g.online ? "Online" : "Convencional"}`);
                    }}
                  >
                    <span>{g.name}</span>
                    <span className="text-xs text-slate-400">
                      {g.online ? "Online" : "Convencional"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              Cadastro novo = leitura zerada. Transferir leva E/S e histórico.
            </p>
            <button
              type="button"
              disabled={busy}
              className="mt-3 rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600"
              onClick={() =>
                void run(async () => {
                  if (!pickedGame) throw new Error("Selecione um jogo");
                  const created = await createGameMachine({
                    number,
                    barId,
                    gameId: pickedGame.id,
                  });
                  setSelectedId(created.machine.id);
                }, "Máquina cadastrada")
              }
            >
              Salvar cadastro
            </button>
          </section>

          {selected && (
            <MachineCard
              selected={selected}
              state={state}
              busy={busy}
              transferTo={transferTo}
              setTransferTo={setTransferTo}
              onSelectConfig={() => setConfigId(selected.id)}
              onRun={run}
            />
          )}
        </div>
      )}

      {tab === "ao-vivo" && (
        <div className="grid gap-4 md:grid-cols-2">
          {state.bars.map((bar) => {
            const atBar = machines.filter((m) => m.barId === bar.id);
            return (
              <article
                key={bar.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-4"
              >
                <h3 className="mb-3 text-lg text-amber-300">{bar.name}</h3>
                {atBar.length === 0 ? (
                  <p className="text-sm text-slate-500">Sem máquinas neste ponto.</p>
                ) : (
                  atBar.map((m) => (
                    <div
                      key={m.id}
                      className="mb-3 flex gap-3 rounded-lg border border-slate-800 bg-slate-900/50 p-3"
                    >
                      <img
                        src={m.gameCover || "/game/rubi-cover.jpg"}
                        alt=""
                        className="h-24 w-20 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-slate-100">
                              {m.name}{" "}
                              <span className="text-xs text-slate-500">{m.id}</span>
                            </p>
                            <p className="text-sm text-slate-400">
                              {m.gameName}
                              {m.online ? " · Online" : ""}
                            </p>
                            <p className="mt-1 text-xs text-amber-400/90">
                              Paga {m.gameConfig.payPercent}% / casa{" "}
                              {m.gameConfig.holdPercent}% · bônus ≥{" "}
                              {formatCredits(m.gameConfig.bonusMinEntrada)}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="rounded-lg border border-amber-700/50 p-2 text-amber-300 hover:bg-amber-950/40"
                            onClick={() => setConfigId(m.id)}
                            aria-label="Configurar"
                          >
                            <Settings2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-400">
                          <span>E def. {formatCredits(m.meters.entrada)}</span>
                          <span>S def. {formatCredits(m.meters.saida)}</span>
                          <span>E per. {formatCredits(m.period.entrada)}</span>
                          <span>
                            Saldo per.{" "}
                            {formatCredits(m.period.entrada - m.period.saida)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </article>
            );
          })}
        </div>
      )}

      {tab === "coleta" && selected && (
        <ColetaPanel
          selected={selected}
          machines={machines}
          selectedId={selected.id}
          setSelectedId={setSelectedId}
          cashInput={cashInput}
          setCashInput={setCashInput}
          busy={busy}
          state={state}
          onRun={run}
        />
      )}

      {tab === "jogos" && (
        <section className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
          <div className="flex gap-4">
            <img
              src={state.game.cover}
              alt=""
              className="h-40 w-28 rounded-lg object-cover"
            />
            <div>
              <h3 className="text-lg text-amber-300">{state.game.name} · Online</h3>
              <p className="text-sm text-slate-400">
                Máquinas com Rubi cadastradas neste módulo Game.
              </p>
              <ul className="mt-3 space-y-1 text-sm text-slate-300">
                {machines.filter((m) => m.gameId === "rubi").length === 0 ? (
                  <li>Nenhuma máquina com Rubi.</li>
                ) : (
                  machines
                    .filter((m) => m.gameId === "rubi")
                    .map((m) => (
                      <li key={m.id}>
                        {m.name} ({m.id}) · {m.barName}
                      </li>
                    ))
                )}
              </ul>
            </div>
          </div>
        </section>
      )}

      {configId && state.machines[configId] && (
        <GameConfigDialog
          machine={state.machines[configId]}
          onClose={() => setConfigId(null)}
          onSaved={() => void refresh()}
        />
      )}
    </div>
  );
}

function SystemOnlineCard({
  state,
  busy,
  onRun,
  onRefresh,
}: {
  state: GameState;
  busy: boolean;
  onRun: (fn: () => Promise<unknown>, msg: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const g = state.systemOnline!;
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);
  const playUrl = origin ? `${origin}/g/${g.playToken}` : `/g/${g.playToken}`;

  return (
    <section className="rounded-xl border border-amber-800/40 bg-gradient-to-br from-amber-950/30 to-slate-950 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <img
            src={g.cover || "/game/rubi-cover.jpg"}
            alt=""
            className="h-24 w-20 rounded-lg object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-amber-400" />
              <h3 className="font-medium text-amber-300">
                Jogo online do sistema
              </h3>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Link para jogar o Rubi de verdade (não é o painel). Leituras
              permanentes (E/S) ficam nesta operação.
            </p>
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-300">
              <span>E permanente {formatCredits(g.meters.entrada)}</span>
              <span>S permanente {formatCredits(g.meters.saida)}</span>
              <span>Saldo jogável {formatCredits(g.balance)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          readOnly
          value={playUrl}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
            onClick={() => {
              void navigator.clipboard.writeText(playUrl);
            }}
          >
            <Copy className="h-4 w-4" />
            Copiar link
          </button>
          <a
            href={playUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir
          </a>
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-amber-800/50 px-3 py-2 text-sm text-amber-200 hover:bg-amber-950/40"
            onClick={() =>
              void onRun(async () => {
                await regenSystemOnlineLink();
                await onRefresh();
              }, "Novo link gerado (antigo invalida)")
            }
          >
            Gerar novo link
          </button>
        </div>
      </div>
    </section>
  );
}

function MachineCard({
  selected,
  state,
  busy,
  transferTo,
  setTransferTo,
  onSelectConfig,
  onRun,
}: {
  selected: GameMachine;
  state: GameState;
  busy: boolean;
  transferTo: string;
  setTransferTo: (v: string) => void;
  onSelectConfig: () => void;
  onRun: (fn: () => Promise<unknown>, msg: string) => Promise<void>;
}) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
      <div className="mb-3 flex gap-3">
        <img
          src={selected.gameCover || "/game/rubi-cover.jpg"}
          alt=""
          className="h-28 w-20 rounded-lg object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-medium text-slate-100">
                Ficha · {selected.name}{" "}
                <span className="text-xs text-slate-500">{selected.id}</span>
              </h3>
              <p className="text-sm text-slate-400">
                {selected.gameName}
                {selected.online ? " · Online" : ""} · {selected.barName}
              </p>
              <p className="mt-1 text-xs text-amber-400/90">
                Paga {selected.gameConfig.payPercent}% / casa{" "}
                {selected.gameConfig.holdPercent}%
              </p>
            </div>
            <button
              type="button"
              className="rounded-lg border border-amber-700/50 p-2 text-amber-300"
              onClick={onSelectConfig}
            >
              <Settings2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm">
        <Stat label="Entrada definitiva" value={formatCredits(selected.meters.entrada)} />
        <Stat label="Saída definitiva" value={formatCredits(selected.meters.saida)} />
        <Stat label="Entrada (período)" value={formatCredits(selected.period.entrada)} />
        <Stat label="Saída (período)" value={formatCredits(selected.period.saida)} />
        <Stat
          label="Saldo do período (E − S)"
          value={formatCredits(selected.period.entrada - selected.period.saida)}
          highlight
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm"
          onClick={() =>
            void onRun(
              () => creditGameMachine(selected.id, "noteiro", 50),
              "Crédito +50,00",
            )
          }
        >
          +50 crédito
        </button>
        <button
          type="button"
          disabled={busy || selected.balance <= 0}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm"
          onClick={() =>
            void onRun(
              () => payoutGameMachine(selected.id, selected.balance),
              "Baixa do saldo",
            )
          }
        >
          Dar baixa (saldo)
        </button>
        <button
          type="button"
          disabled={
            busy ||
            (selected.period.entrada === 0 && selected.period.saida === 0)
          }
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm"
          onClick={() =>
            void onRun(
              () => resetGamePeriod(selected.id),
              "Período E/S zerado",
            )
          }
        >
          Zerar período
        </button>
      </div>

      <h4 className="mt-4 text-sm font-medium text-slate-200">Transferir</h4>
      <select
        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        value={transferTo}
        onChange={(e) => setTransferTo(e.target.value)}
      >
        <option value="">Selecione…</option>
        {state.bars
          .filter((b) => b.id !== selected.barId)
          .map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
      </select>
      <button
        type="button"
        disabled={busy || !transferTo}
        className="mt-2 rounded-lg bg-amber-700 px-4 py-2 text-sm text-white disabled:opacity-40"
        onClick={() =>
          void onRun(async () => {
            await transferGameMachine(selected.id, transferTo);
            setTransferTo("");
          }, "Transferência ok · E/S preservados")
        }
      >
        Transferir máquina
      </button>
    </section>
  );
}

function ColetaPanel({
  selected,
  machines,
  selectedId,
  setSelectedId,
  cashInput,
  setCashInput,
  busy,
  state,
  onRun,
}: {
  selected: GameMachine;
  machines: GameMachine[];
  selectedId: string;
  setSelectedId: (id: string) => void;
  cashInput: string;
  setCashInput: (v: string) => void;
  busy: boolean;
  state: GameState;
  onRun: (fn: () => Promise<unknown>, msg: string) => Promise<void>;
}) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
      <label className="text-sm text-slate-300">
        Terminal
        <select
          className="mt-1 w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setCashInput("");
          }}
        >
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.id}) · {m.barName}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Entrada (período)" value={formatCredits(selected.period.entrada)} />
        <Stat label="Saída (período)" value={formatCredits(selected.period.saida)} />
        <Stat
          label="Saldo do período (E − S)"
          value={formatCredits(selected.period.entrada - selected.period.saida)}
          highlight
        />
        <Stat label="Noteiro (período)" value={formatCredits(selected.period.noteiro)} />
        <Stat label="Pix (período)" value={formatCredits(selected.period.pix)} />
        <Stat label="Entrada definitiva" value={formatCredits(selected.meters.entrada)} />
        <Stat label="Saída definitiva" value={formatCredits(selected.meters.saida)} />
        <Stat label="Última coleta" value={formatDateTime(selected.lastBaixaAt)} />
      </div>
      <p className="mt-2 text-sm text-slate-400">
        No período: entrou {formatCredits(selected.period.entrada)}, saiu{" "}
        {formatCredits(selected.period.saida)}
        {selected.period.entrada - selected.period.saida >= 0
          ? ` · sobrou ${formatCredits(selected.period.entrada - selected.period.saida)}`
          : ` · faltou ${formatCredits(selected.period.saida - selected.period.entrada)}`}
        .
      </p>

      {!selected.closure ? (
        <button
          type="button"
          disabled={busy}
          className="mt-3 rounded-lg bg-amber-700 px-4 py-2 text-sm text-white"
          onClick={() =>
            void onRun(() => startGameClosure(selected.id), "Fechamento iniciado")
          }
        >
          Iniciar fechamento
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-700 p-3">
          <p className="text-sm text-slate-300">
            Leitura em {formatDateTime(selected.closure.reading.at)}
          </p>
          <label className="block text-sm text-slate-300">
            Valor contado no gabinete
            <GameMoneyInput value={cashInput} onChange={setCashInput} />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm"
              onClick={() =>
                void onRun(
                  () => cancelGameClosure(selected.id),
                  "Fechamento cancelado",
                )
              }
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!cashInput}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              onClick={() =>
                void onRun(async () => {
                  await confirmGameClosure(
                    selected.id,
                    Math.floor(parseCredits(cashInput)),
                  );
                  setCashInput("");
                }, "Baixa confirmada")
              }
            >
              Confirmar
            </button>
          </div>
        </div>
      )}

      <h4 className="mt-4 text-sm font-medium text-slate-200">
        Movimentos neste ponto
      </h4>
      <ul className="mt-1 max-h-48 space-y-1 overflow-auto text-xs text-slate-400">
        {state.movements
          .filter((m) => m.machineId === selected.id && m.barId === selected.barId)
          .slice(0, 30)
          .map((m) => (
            <li key={m.id}>
              {formatDateTime(m.at)} — {m.type} {m.machineId}
              {typeof m.amount === "number" ? ` · ${formatCredits(m.amount)}` : ""}
            </li>
          ))}
      </ul>
    </section>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-2 ${
        highlight
          ? "border-amber-700/50 bg-amber-950/30"
          : "border-slate-800 bg-slate-900/40"
      }`}
    >
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`text-sm font-medium ${highlight ? "text-amber-300" : "text-slate-100"}`}>
        {value}
      </p>
    </div>
  );
}
