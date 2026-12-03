export type GameStatus = "playing" | "stopped" | "demo" | "disconnected";

export interface GameMeters {
  entrada: number;
  saida: number;
  noteiro: number;
  pix: number;
  plays: number;
  creditsIn: number;
  creditsOut: number;
}

export interface GameConfig {
  payPercent: number;
  holdPercent: number;
  bonusMinEntrada: number;
  bonuses: {
    bronze: { ceiling: number };
    rubi: { ceiling: number };
    diamante: { ceiling: number };
  };
}

export interface GameMachine {
  id: string;
  number: string;
  name: string;
  serial: string;
  barId: string;
  barName: string;
  gameId: string | null;
  gameName: string | null;
  gameCover?: string;
  online: boolean;
  activeGame: string | null;
  status: GameStatus;
  lastSignalAt: string | null;
  lastSignal: string;
  heartbeatAt: number | null;
  balance: number;
  meters: GameMeters;
  baseline: GameMeters;
  period: GameMeters;
  stayOpenedAt?: string | null;
  lastBaixaAt: string | null;
  closure: {
    startedAt: string;
    reading: {
      at: string;
      meters: GameMeters;
      baseline: GameMeters;
      period: GameMeters;
      balance: number;
    };
    cashCounted: number | null;
    disconnected: boolean;
  } | null;
  connected: boolean;
  gameConfig: GameConfig;
}

export interface GameCatalogItem {
  id: string;
  name: string;
  online: boolean;
  cover: string;
}

export interface GameBar {
  id: string;
  name: string;
}

export interface GameTransfer {
  id: string;
  machineId: string;
  machineNumber: string;
  serial: string;
  gameId: string | null;
  gameName: string | null;
  fromBarId: string;
  fromBarName: string;
  toBarId: string;
  toBarName: string;
  at: string;
  reading: {
    at: string;
    meters: GameMeters;
    baseline: GameMeters;
    period: GameMeters;
    balance: number;
  };
}

export interface GameMovement {
  id: string;
  at: string;
  type: string;
  machineId: string;
  barId: string;
  barName: string;
  amount?: number;
  absolute?: number;
  toBarId?: string;
  toBarName?: string;
  gameId?: string | null;
  gameName?: string | null;
  reading?: GameTransfer["reading"];
  meters?: GameMeters;
}

/** Jogo online do sistema (por empresa) — sem vínculo com máquina física. */
export interface SystemOnlineGame {
  id: "system-online";
  name: string;
  gameId: string;
  gameName: string;
  cover: string;
  /** Token do link público /g/[token] */
  playToken: string;
  balance: number;
  /** Entrada/Saída definitivas (permanentes) deste jogo do sistema. */
  meters: GameMeters;
  baseline: GameMeters;
  period: GameMeters;
  gameConfig: GameConfig;
  createdAt: string;
  lastSignalAt: string | null;
  lastSignal: string;
}

export interface GameState {
  catalog: GameCatalogItem[];
  game: {
    id: string;
    name: string;
    cover: string;
    enabledOn: Record<string, boolean>;
  };
  bars: GameBar[];
  machines: Record<string, GameMachine>;
  terminals: Record<string, GameMachine>;
  /** Jogo do sistema via link — independente das máquinas. */
  systemOnline: SystemOnlineGame | null;
  transfers: GameTransfer[];
  baixas: unknown[];
  payouts: unknown[];
  movements: GameMovement[];
  events: unknown[];
  updatedAt: number;
}
