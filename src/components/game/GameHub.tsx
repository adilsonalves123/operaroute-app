"use client";

import { ExternalLink, Gamepad2, MonitorPlay } from "lucide-react";
import { useMemo, useState } from "react";
import { GameCentralPanel } from "./GameCentralPanel";

type View = "nativo" | "gabinete";

/**
 * Hub Game no OperaRout — painel nativo isolado (+ gabinete opcional via cópia local).
 */
export function GameHub() {
  const [view, setView] = useState<View>("nativo");

  const gabineteUrl = useMemo(() => {
    const fromEnv = process.env.NEXT_PUBLIC_RUBI_GAME_URL?.trim();
    const base = (fromEnv || "http://localhost:5175").replace(/\/$/, "");
    return `${base}/#/jogo/MAQ-01`;
  }, []);

  return (
    <div className="flex min-h-[calc(100vh-6rem)] flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-6 w-6 text-amber-500" aria-hidden />
            <h1 className="text-2xl font-semibold tracking-tight">Game</h1>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Cada operação (login do dono) vê só o próprio Game: máquinas,
            leituras, config e movimentos. O que aparece pra você não aparece
            para outro cliente.
          </p>
        </div>
        {view === "gabinete" && (
          <a
            href={gabineteUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir gabinete
          </a>
        )}
      </header>

      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setView("nativo")}
          className={`rounded-md px-3 py-1.5 text-sm ${
            view === "nativo"
              ? "bg-amber-600 text-white"
              : "bg-slate-800 text-slate-200 hover:bg-slate-700"
          }`}
        >
          Painel nativo
        </button>
        <button
          type="button"
          onClick={() => setView("gabinete")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
            view === "gabinete"
              ? "bg-amber-600 text-white"
              : "bg-slate-800 text-slate-200 hover:bg-slate-700"
          }`}
        >
          <MonitorPlay className="h-4 w-4" />
          Gabinete (cópia local)
        </button>
      </div>

      {view === "nativo" ? (
        <GameCentralPanel />
      ) : (
        <div className="min-h-[70vh] flex-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm">
          <iframe
            title="Gabinete Rubi"
            src={gabineteUrl}
            className="h-[min(78vh,900px)] w-full border-0 bg-black"
            allow="autoplay; fullscreen"
          />
          <p className="border-t border-slate-800 px-3 py-2 text-xs text-slate-500">
            Opcional: rode <code className="text-slate-400">rubi-cabinet</code> em
            :5175 para ver o gabinete aqui. O painel nativo não depende disso.
          </p>
        </div>
      )}
    </div>
  );
}
