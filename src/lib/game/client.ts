import type {
  GameCatalogItem,
  GameConfig,
  GameState,
  SystemOnlineGame,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/game/${path.replace(/^\//, "")}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Game API ${response.status}: ${text || "sem corpo"}`);
  }
  if (!text) {
    throw new Error(`Game API ${response.status}: resposta vazia`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Game API ${response.status}: JSON inválido`);
  }
}

export function fetchGameState(): Promise<GameState> {
  return request<GameState>("state");
}

export function resetGameOps(): Promise<GameState> {
  return request<GameState>("reset", { method: "POST", body: "{}" });
}

export function searchGameCatalog(query: string): Promise<{ items: GameCatalogItem[] }> {
  return request(`catalog?q=${encodeURIComponent(query)}`);
}

export function createGameMachine(payload: {
  number: string;
  serial?: string;
  barId: string;
  gameId?: string | null;
  gameName?: string | null;
}) {
  return request<{ ok: boolean; machine: { id: string } }>("machines", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function transferGameMachine(machineId: string, toBarId: string) {
  return request(`machines/${machineId}/transfer`, {
    method: "POST",
    body: JSON.stringify({ toBarId }),
  });
}

export function resetGamePeriod(machineId: string) {
  return request(`machines/${machineId}/period/reset`, {
    method: "POST",
    body: "{}",
  });
}

export function updateGameMachineConfig(
  machineId: string,
  config: Omit<GameConfig, "holdPercent"> & { holdPercent?: number },
) {
  return request(`machines/${machineId}/game-config`, {
    method: "POST",
    body: JSON.stringify(config),
  });
}

export function creditGameMachine(
  machineId: string,
  channel: "noteiro" | "pix",
  amount: number,
) {
  return request(`terminals/${machineId}/credit`, {
    method: "POST",
    body: JSON.stringify({ channel, amount }),
  });
}

export function payoutGameMachine(machineId: string, amount: number) {
  return request(`terminals/${machineId}/payout`, {
    method: "POST",
    body: JSON.stringify({ amount }),
  });
}

export function startGameClosure(machineId: string) {
  return request(`terminals/${machineId}/closure/start`, {
    method: "POST",
    body: "{}",
  });
}

export function cancelGameClosure(machineId: string) {
  return request(`terminals/${machineId}/closure/cancel`, {
    method: "POST",
    body: "{}",
  });
}

export function confirmGameClosure(machineId: string, cashCounted: number) {
  return request(`terminals/${machineId}/closure/confirm`, {
    method: "POST",
    body: JSON.stringify({ cashCounted }),
  });
}

export function ensureSystemOnlineGame() {
  return request<{ ok: boolean; game: SystemOnlineGame }>(
    "system-online/ensure",
    { method: "POST", body: "{}" },
  );
}

export function regenSystemOnlineLink() {
  return request<{ ok: boolean; game: SystemOnlineGame }>(
    "system-online/regen-token",
    { method: "POST", body: "{}" },
  );
}
