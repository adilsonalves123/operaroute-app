import fs from "fs";
import path from "path";
import os from "os";
import { randomBytes } from "crypto";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import type {
  GameCatalogItem,
  GameConfig,
  GameMachine,
  GameMeters,
  GameState,
  GameTransfer,
  SystemOnlineGame,
} from "./types";

/** Em Vercel o FS do app é read-only — grava em /tmp + espelha no Supabase. */
const STORE_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), "rubi-game-store.json")
  : path.join(process.cwd(), ".data", "rubi-game-store.json");
const CLOUD_CONFIG_KEY = "rubi_game_root";
const COVER = "/game/rubi-cover.jpg";

function newPlayToken(): string {
  return randomBytes(18).toString("base64url");
}

function blankMeters(): GameMeters {
  return {
    entrada: 0,
    saida: 0,
    noteiro: 0,
    pix: 0,
    plays: 0,
    creditsIn: 0,
    creditsOut: 0,
  };
}

export function defaultGameConfig(): GameConfig {
  return {
    payPercent: 70,
    holdPercent: 30,
    bonusMinEntrada: 20000,
    bonuses: {
      bronze: { ceiling: 500 },
      rubi: { ceiling: 2000 },
      diamante: { ceiling: 10000 },
    },
  };
}

export function normalizeGameConfig(raw: unknown): GameConfig {
  const base = defaultGameConfig();
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const payPercent = Math.min(
    95,
    Math.max(5, Math.round(Number(src.payPercent ?? base.payPercent) || base.payPercent)),
  );
  const bonusMinEntrada = Math.max(
    0,
    Math.floor(Number(src.bonusMinEntrada ?? base.bonusMinEntrada) || 0),
  );
  const bonusesIn =
    src.bonuses && typeof src.bonuses === "object"
      ? (src.bonuses as Record<string, { ceiling?: number }>)
      : {};
  const ceil = (key: "bronze" | "rubi" | "diamante", fallback: number) =>
    Math.max(
      1,
      Math.floor(Number(bonusesIn[key]?.ceiling ?? base.bonuses[key].ceiling) || fallback),
    );
  return {
    payPercent,
    holdPercent: 100 - payPercent,
    bonusMinEntrada,
    bonuses: {
      bronze: { ceiling: ceil("bronze", base.bonuses.bronze.ceiling) },
      rubi: { ceiling: ceil("rubi", base.bonuses.rubi.ceiling) },
      diamante: { ceiling: ceil("diamante", base.bonuses.diamante.ceiling) },
    },
  };
}

function blankMachine(input: {
  id: string;
  number: string;
  serial: string;
  barId: string;
  barName: string;
  gameId: string | null;
  gameName: string | null;
  online: boolean;
}): GameMachine {
  const meters = blankMeters();
  return {
    id: input.id,
    number: String(input.number),
    name: `Máquina ${String(input.number).padStart(2, "0")}`,
    serial: String(input.serial || ""),
    barId: input.barId,
    barName: input.barName,
    gameId: input.gameId,
    gameName: input.gameName,
    online: Boolean(input.online),
    activeGame:
      input.online && input.gameId === "rubi"
        ? "rubi"
        : input.online && input.gameId
          ? input.gameId
          : null,
    status: "disconnected",
    lastSignalAt: null,
    lastSignal: "—",
    heartbeatAt: null,
    balance: 0,
    meters,
    baseline: { ...meters },
    period: blankMeters(),
    stayOpenedAt: new Date().toISOString(),
    lastBaixaAt: null,
    closure: null,
    connected: false,
    gameConfig: defaultGameConfig(),
  };
}

function blankSystemOnline(): SystemOnlineGame {
  const meters = blankMeters();
  return {
    id: "system-online",
    name: "Rubi Online (sistema)",
    gameId: "rubi",
    gameName: "Rubi",
    cover: COVER,
    playToken: newPlayToken(),
    balance: 0,
    meters,
    baseline: { ...meters },
    period: blankMeters(),
    gameConfig: defaultGameConfig(),
    createdAt: new Date().toISOString(),
    lastSignalAt: null,
    lastSignal: "Jogo do sistema · link online",
  };
}

function defaultStore(): Omit<GameState, "terminals" | "systemOnline"> & {
  machines: Record<
    string,
    Omit<GameMachine, "period" | "connected" | "gameCover"> & Partial<GameMachine>
  >;
  systemOnline: SystemOnlineGame | null;
} {
  return {
    catalog: [
      { id: "rubi", name: "Rubi", online: true, cover: COVER },
      { id: "poker-neon", name: "Poker Neon", online: true, cover: COVER },
      { id: "frutinhas", name: "Frutinhas", online: false, cover: COVER },
    ],
    game: { id: "rubi", name: "Rubi", cover: COVER, enabledOn: {} },
    bars: [
      { id: "bar-aurora", name: "Bar Aurora" },
      { id: "bar-horizonte", name: "Bar Horizonte" },
    ],
    machines: {},
    systemOnline: null,
    transfers: [],
    baixas: [],
    payouts: [],
    movements: [],
    events: [],
    updatedAt: 0,
  };
}

type Store = ReturnType<typeof defaultStore>;

/** Um store por empresa (dono da operação). Ninguém vê o do outro. */
type RootStore = {
  tenants: Record<string, Store>;
};

let root: RootStore | null = null;

function emptyRoot(): RootStore {
  return { tenants: {} };
}

function normalizeRoot(parsed: unknown): RootStore {
  if (!parsed || typeof parsed !== "object") return emptyRoot();
  const raw = parsed as RootStore & Partial<Store>;
  // Migração: arquivo antigo (store único) → tenant "legacy" isolado
  if (!raw.tenants && raw.machines) {
    return { tenants: { legacy: { ...(raw as unknown as Store) } } };
  }
  if (!raw.tenants || typeof raw.tenants !== "object") return emptyRoot();
  return { tenants: raw.tenants };
}

function loadRootFromFile(): RootStore {
  try {
    if (!fs.existsSync(STORE_PATH)) return emptyRoot();
    return normalizeRoot(JSON.parse(fs.readFileSync(STORE_PATH, "utf8")));
  } catch {
    return emptyRoot();
  }
}

/** Nunca lança — no Vercel falha de disco não pode derrubar a API (JSON vazio). */
function saveRootToFile(next: RootStore) {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(next, null, 2), "utf8");
  } catch (err) {
    console.error("[game] persistência local falhou", err);
  }
}

function saveRoot(next: RootStore) {
  root = next;
  saveRootToFile(next);
}

function getRoot(): RootStore {
  if (!root) root = loadRootFromFile();
  return root;
}

/** Hidrata memória a partir do Supabase (fonte da verdade em produção). */
export async function hydrateGameStore(): Promise<void> {
  if (isAdminConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("plataforma_config")
        .select("valor")
        .eq("chave", CLOUD_CONFIG_KEY)
        .maybeSingle();
      if (!error && data?.valor) {
        root = normalizeRoot(data.valor);
        saveRootToFile(root);
        return;
      }
    } catch (err) {
      console.error("[game] hydrate cloud falhou", err);
    }
  }
  if (!root) root = loadRootFromFile();
}

/** Espelha o store no Supabase para sobreviver a cold start / multi-instância. */
export async function flushGameStore(): Promise<void> {
  const current = getRoot();
  saveRootToFile(current);
  if (!isAdminConfigured()) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("plataforma_config").upsert({
      chave: CLOUD_CONFIG_KEY,
      valor: current,
      updated_at: new Date().toISOString(),
    });
    if (error) console.error("[game] flush cloud", error.message);
  } catch (err) {
    console.error("[game] flush cloud falhou", err);
  }
}

function getStore(empresaId: string): Store {
  const id = String(empresaId || "").trim();
  if (!id) throw new Error("empresa_id_required");
  const r = getRoot();
  let tenant = r.tenants[id] as (Store & { systemOnline?: SystemOnlineGame | null }) | undefined;
  if (!tenant) {
    tenant = defaultStore();
    r.tenants[id] = tenant;
    saveRoot(r);
    return tenant;
  }
  // Tenants antigos sem o campo
  if (tenant.systemOnline === undefined) {
    tenant.systemOnline = null;
  }
  return tenant;
}

function persist(empresaId: string) {
  const s = getStore(empresaId);
  s.updatedAt = Date.now();
  saveRoot(getRoot());
}

function periodOf(machine: { meters: GameMeters; baseline: GameMeters }): GameMeters {
  const m = machine.meters;
  const b = machine.baseline;
  return {
    entrada: m.entrada - b.entrada,
    saida: m.saida - b.saida,
    noteiro: m.noteiro - b.noteiro,
    pix: m.pix - b.pix,
    plays: m.plays - b.plays,
    creditsIn: m.creditsIn - b.creditsIn,
    creditsOut: m.creditsOut - b.creditsOut,
  };
}

function readingOf(machine: GameMachine | Store["machines"][string]) {
  return {
    at: new Date().toISOString(),
    meters: { ...machine.meters },
    baseline: { ...machine.baseline },
    period: periodOf(machine),
    balance: machine.balance,
  };
}

function publicMachine(
  empresaId: string,
  raw: Store["machines"][string],
): GameMachine {
  const gameConfig = normalizeGameConfig(raw.gameConfig);
  const cover =
    getStore(empresaId).catalog.find((g) => g.id === raw.gameId)?.cover || COVER;
  return {
    ...(raw as GameMachine),
    gameConfig,
    gameCover: cover,
    period: periodOf(raw),
    connected: raw.online ? raw.status !== "disconnected" : true,
  };
}

function publicSystemOnline(
  raw: SystemOnlineGame | null | undefined,
): SystemOnlineGame | null {
  if (!raw) return null;
  return {
    ...raw,
    gameConfig: normalizeGameConfig(raw.gameConfig),
    period: periodOf(raw),
    cover: raw.cover || COVER,
  };
}

export function getPublicState(empresaId: string): GameState {
  const s = getStore(empresaId);
  const machines: Record<string, GameMachine> = {};
  for (const [id, raw] of Object.entries(s.machines)) {
    machines[id] = publicMachine(empresaId, raw);
  }
  const enabledOn: Record<string, boolean> = {};
  for (const m of Object.values(machines)) {
    if (m.online && m.gameId === "rubi") enabledOn[m.id] = true;
  }
  return {
    catalog: s.catalog as GameCatalogItem[],
    game: { ...s.game, enabledOn, cover: COVER },
    bars: s.bars,
    machines,
    terminals: machines,
    systemOnline: publicSystemOnline(s.systemOnline),
    transfers: s.transfers as GameTransfer[],
    baixas: s.baixas,
    payouts: s.payouts,
    movements: s.movements,
    events: s.events,
    updatedAt: s.updatedAt,
  };
}

/** Garante o jogo online do sistema (não é máquina). */
export function ensureSystemOnline(empresaId: string): SystemOnlineGame {
  const s = getStore(empresaId);
  if (!s.systemOnline) {
    s.systemOnline = blankSystemOnline();
    persist(empresaId);
  }
  return publicSystemOnline(s.systemOnline)!;
}

export function regenerateSystemOnlineToken(
  empresaId: string,
): SystemOnlineGame {
  const s = getStore(empresaId);
  if (!s.systemOnline) s.systemOnline = blankSystemOnline();
  else {
    s.systemOnline.playToken = newPlayToken();
    s.systemOnline.lastSignal = "Novo link de jogo gerado";
    s.systemOnline.lastSignalAt = new Date().toISOString();
  }
  persist(empresaId);
  return publicSystemOnline(s.systemOnline)!;
}

export function findSystemOnlineByToken(
  token: string,
): { empresaId: string; game: SystemOnlineGame } | null {
  const t = String(token || "").trim();
  if (!t) return null;
  const r = getRoot();
  for (const [empresaId, s] of Object.entries(r.tenants)) {
    if (s.systemOnline?.playToken === t) {
      return { empresaId, game: publicSystemOnline(s.systemOnline)! };
    }
  }
  return null;
}

export function creditSystemOnline(
  empresaId: string,
  amount: number,
  channel: "noteiro" | "pix" = "pix",
):
  | { ok: true; game: SystemOnlineGame }
  | { error: string; status: number } {
  const s = getStore(empresaId);
  if (!s.systemOnline) s.systemOnline = blankSystemOnline();
  const value = Math.max(0, Math.floor(amount || 0));
  if (value <= 0) return { error: "invalid_amount", status: 400 };
  const g = s.systemOnline;
  g.meters[channel] += value;
  g.meters.entrada += value;
  g.balance += value;
  g.lastSignal = `Online +${value} (${channel})`;
  g.lastSignalAt = new Date().toISOString();
  s.movements.unshift({
    id: `mov-${Date.now()}-sys-${channel}`,
    at: g.lastSignalAt,
    type: `system_${channel}`,
    machineId: "system-online",
    barId: "system-online",
    barName: "Jogo online (sistema)",
    amount: value,
    gameId: g.gameId,
    gameName: g.gameName,
    meters: { ...g.meters },
  });
  persist(empresaId);
  return { ok: true, game: publicSystemOnline(g)! };
}

export function payoutSystemOnline(
  empresaId: string,
  amount: number,
):
  | { ok: true; game: SystemOnlineGame }
  | { error: string; status: number } {
  const s = getStore(empresaId);
  if (!s.systemOnline) return { error: "system_online_missing", status: 404 };
  const value = Math.max(0, Math.floor(amount || 0));
  if (value <= 0) return { error: "invalid_amount", status: 400 };
  const g = s.systemOnline;
  if (value > g.balance) return { error: "amount_exceeds_balance", status: 400 };
  g.balance -= value;
  g.meters.saida += value;
  g.lastSignal = `Online baixa −${value}`;
  g.lastSignalAt = new Date().toISOString();
  s.movements.unshift({
    id: `mov-${Date.now()}-sys-saida`,
    at: g.lastSignalAt,
    type: "system_saida",
    machineId: "system-online",
    barId: "system-online",
    barName: "Jogo online (sistema)",
    amount: value,
    meters: { ...g.meters },
  });
  persist(empresaId);
  return { ok: true, game: publicSystemOnline(g)! };
}

/** Débito de aposta + crédito de prêmio no jogo online (leitura permanente). */
export function playSystemOnlineSpin(
  empresaId: string,
  bet: number,
  win: number,
):
  | { ok: true; game: SystemOnlineGame }
  | { error: string; status: number } {
  const s = getStore(empresaId);
  if (!s.systemOnline) return { error: "system_online_missing", status: 404 };
  const betV = Math.max(0, Math.floor(bet || 0));
  const winV = Math.max(0, Math.floor(win || 0));
  if (betV <= 0) return { error: "invalid_bet", status: 400 };
  const g = s.systemOnline;
  if (betV > g.balance) return { error: "amount_exceeds_balance", status: 400 };
  g.balance = g.balance - betV + winV;
  g.meters.plays += 1;
  g.meters.creditsIn += betV;
  g.meters.creditsOut += winV;
  // Entrada permanente sobe com crédito; na jogada só tracks plays.
  // Saída permanente sobe só em cashout (payoutSystemOnline).
  g.lastSignal = `Jogada online · aposta ${betV} · ganho ${winV}`;
  g.lastSignalAt = new Date().toISOString();
  persist(empresaId);
  return { ok: true, game: publicSystemOnline(g)! };
}

export function resetGameStore(empresaId: string): GameState {
  const r = getRoot();
  r.tenants[empresaId] = defaultStore();
  saveRoot(r);
  return getPublicState(empresaId);
}

export function searchCatalog(
  empresaId: string,
  query: string,
): GameCatalogItem[] {
  const q = query.trim().toLowerCase();
  const items = getStore(empresaId).catalog as GameCatalogItem[];
  if (!q) return items.slice(0, 12);
  return items.filter((g) => g.name.toLowerCase().includes(q));
}

export function createMachine(
  empresaId: string,
  body: {
    number: string;
    serial?: string;
    barId: string;
    gameId?: string | null;
    gameName?: string | null;
  },
): { ok: true; machine: GameMachine } | { error: string; status: number } {
  const s = getStore(empresaId);
  const number = String(body.number || "").trim();
  const bar = s.bars.find((b) => b.id === body.barId);
  if (!number || !bar) return { error: "invalid_payload", status: 400 };
  const id = `MAQ-${number.replace(/\D/g, "").padStart(2, "0")}`;
  if (s.machines[id]) return { error: "machine_exists", status: 409 };

  let gameId = body.gameId ?? null;
  let gameName = body.gameName ?? null;
  let online = false;
  if (gameId) {
    const hit = s.catalog.find((g) => g.id === gameId);
    if (hit) {
      gameName = hit.name;
      online = Boolean(hit.online);
    }
  } else if (gameName) {
    online = false;
  } else {
    return { error: "game_required", status: 400 };
  }

  const serial = String(body.serial || "").trim();
  if (!online && !serial) return { error: "serial_required_for_physical", status: 400 };

  const machine = blankMachine({
    id,
    number,
    serial: online ? "" : serial,
    barId: bar.id,
    barName: bar.name,
    gameId,
    gameName,
    online,
  });
  s.machines[id] = machine;
  persist(empresaId);
  return { ok: true, machine: publicMachine(empresaId, machine) };
}

export function transferMachine(
  empresaId: string,
  machineId: string,
  toBarId: string,
): { ok: true; machine: GameMachine } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  const dest = s.bars.find((b) => b.id === toBarId);
  if (!dest) return { error: "invalid_destination", status: 400 };
  if (dest.id === machine.barId) return { error: "same_bar", status: 400 };

  const reading = readingOf(machine);
  const transfer: GameTransfer = {
    id: `tr-${Date.now()}`,
    machineId,
    machineNumber: machine.number,
    serial: machine.serial,
    gameId: machine.gameId,
    gameName: machine.gameName,
    fromBarId: machine.barId,
    fromBarName: machine.barName,
    toBarId: dest.id,
    toBarName: dest.name,
    at: reading.at,
    reading,
  };
  s.transfers.unshift(transfer);
  s.transfers = s.transfers.slice(0, 200);
  s.movements.unshift({
    id: `mov-${Date.now()}-tr`,
    at: reading.at,
    type: "transfer_out",
    machineId,
    barId: machine.barId,
    barName: machine.barName,
    toBarId: dest.id,
    toBarName: dest.name,
    reading,
    meters: { ...machine.meters },
  });

  machine.barId = dest.id;
  machine.barName = dest.name;
  machine.baseline = { ...machine.meters };
  machine.stayOpenedAt = reading.at;
  machine.closure = null;
  machine.lastSignal = `Transferida · ${transfer.fromBarName} → ${dest.name}`;
  machine.lastSignalAt = reading.at;
  persist(empresaId);
  return { ok: true, machine: publicMachine(empresaId, machine) };
}

export function resetPeriod(
  empresaId: string,
  machineId: string,
): { ok: true; machine: GameMachine } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  machine.baseline = {
    ...machine.baseline,
    entrada: machine.meters.entrada,
    saida: machine.meters.saida,
  };
  machine.lastSignal = "Período E/S zerado (definitivos intactos)";
  machine.lastSignalAt = new Date().toISOString();
  s.movements.unshift({
    id: `mov-${Date.now()}-period`,
    at: machine.lastSignalAt,
    type: "period_reset",
    machineId,
    barId: machine.barId,
    barName: machine.barName,
    meters: { ...machine.meters },
  });
  persist(empresaId);
  return { ok: true, machine: publicMachine(empresaId, machine) };
}

export function updateGameConfig(
  empresaId: string,
  machineId: string,
  body: unknown,
): { ok: true; machine: GameMachine; gameConfig: GameConfig } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  machine.gameConfig = normalizeGameConfig(body);
  machine.lastSignal = `Config jogo · paga ${machine.gameConfig.payPercent}% / casa ${machine.gameConfig.holdPercent}%`;
  machine.lastSignalAt = new Date().toISOString();
  persist(empresaId);
  return {
    ok: true,
    gameConfig: machine.gameConfig,
    machine: publicMachine(empresaId, machine),
  };
}

export function creditMachine(
  empresaId: string,
  machineId: string,
  channel: "noteiro" | "pix",
  amount: number,
): { ok: true; balance: number; meters: GameMeters } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  const value = Math.max(0, Math.floor(amount || 0));
  if (value <= 0) return { error: "invalid_amount", status: 400 };
  machine.meters[channel] += value;
  machine.meters.entrada += value;
  machine.balance += value;
  machine.lastSignal =
    channel === "pix" ? `Pix simulado +${value}` : `Noteiro simulado +${value}`;
  machine.lastSignalAt = new Date().toISOString();
  s.movements.unshift({
    id: `mov-${Date.now()}-${channel}`,
    at: machine.lastSignalAt,
    type: channel,
    machineId,
    barId: machine.barId,
    barName: machine.barName,
    amount: value,
    gameId: channel === "pix" ? machine.gameId : null,
    gameName: channel === "pix" ? machine.gameName : null,
    meters: { ...machine.meters },
  });
  persist(empresaId);
  return { ok: true, balance: machine.balance, meters: { ...machine.meters } };
}

export function payoutMachine(
  empresaId: string,
  machineId: string,
  amount: number,
): { ok: true; balance: number; meters: GameMeters } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  const value = Math.max(0, Math.floor(amount || 0));
  if (value <= 0) return { error: "invalid_amount", status: 400 };
  if (value > machine.balance) {
    return { error: "amount_exceeds_balance", status: 400 };
  }
  machine.balance -= value;
  machine.meters.saida += value;
  machine.lastSignal = `Baixa terminal −${value}`;
  machine.lastSignalAt = new Date().toISOString();
  s.movements.unshift({
    id: `mov-${Date.now()}-saida`,
    at: machine.lastSignalAt,
    type: "saida",
    machineId,
    barId: machine.barId,
    barName: machine.barName,
    amount: value,
    meters: { ...machine.meters },
  });
  persist(empresaId);
  return { ok: true, balance: machine.balance, meters: { ...machine.meters } };
}

export function startClosure(
  empresaId: string,
  machineId: string,
): { ok: true; closure: NonNullable<GameMachine["closure"]> } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  const reading = readingOf(machine);
  machine.closure = {
    startedAt: reading.at,
    reading,
    cashCounted: null,
    disconnected: machine.status === "disconnected",
  };
  persist(empresaId);
  return { ok: true, closure: machine.closure };
}

export function cancelClosure(
  empresaId: string,
  machineId: string,
): { ok: true } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine) return { error: "machine_not_found", status: 404 };
  machine.closure = null;
  persist(empresaId);
  return { ok: true };
}

export function confirmClosure(
  empresaId: string,
  machineId: string,
  cashCounted: number,
): { ok: true; period: GameMeters } | { error: string; status: number } {
  const s = getStore(empresaId);
  const machine = s.machines[machineId];
  if (!machine?.closure?.reading) return { error: "closure_not_started", status: 400 };
  const reading = machine.closure.reading;
  const cash = Math.max(0, Math.floor(cashCounted || 0));
  const noteiroPeriod = reading.period.noteiro;
  const pixPeriod = reading.period.pix;
  const difference = noteiroPeriod - cash;
  const baixa = {
    id: `baixa-${Date.now()}`,
    terminalId: machineId,
    machineId,
    terminalName: machine.name,
    barId: machine.barId,
    barName: machine.barName,
    at: new Date().toISOString(),
    cashCounted: cash,
    noteiroPeriod,
    pixPeriod,
    difference,
    reading,
  };
  machine.baseline = { ...reading.meters };
  machine.lastBaixaAt = baixa.at;
  machine.closure = null;
  s.baixas.unshift(baixa);
  s.baixas = s.baixas.slice(0, 200);
  persist(empresaId);
  return { ok: true, period: periodOf(machine) };
}
