import type { Role } from "../src/lib/types";
import { createSeed } from "./seed.ts";
import { handle, type Db, type DemoSession, type LiveEvent } from "./server.ts";

/**
 * Liga o servidor simulado à página. Os dados ficam no navegador e valem para todas as abas;
 * a sessão é de cada aba, para acompanhar dois perfis ao mesmo tempo.
 */
const DATA = "hospital-demo";
const EVENT = "hospital-demo-event";
const SESSION = "hospital-demo-session";
const FRESH_FOR = 6 * 60 * 60_000;

const sources = new Set<DemoEventSource>();
const watchers = new Set<() => void>();
let snapshot = 0;

const changed = () => {
  snapshot++;
  watchers.forEach((watcher) => watcher());
};
export const watchDemo = (watcher: () => void) => {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
};
export const demoVersion = () => snapshot;

function load(): Db {
  const saved = JSON.parse(localStorage.getItem(DATA) ?? "null") as { startedAt: number; db: Db } | null;
  if (saved && Date.now() - saved.startedAt < FRESH_FOR) return saved.db;
  const db = createSeed(Date.now());
  localStorage.setItem(DATA, JSON.stringify({ startedAt: Date.now(), db }));
  return db;
}
function save(db: Db): void {
  const { startedAt } = JSON.parse(localStorage.getItem(DATA)!) as { startedAt: number };
  localStorage.setItem(DATA, JSON.stringify({ startedAt, db }));
}
const loadSession = () => JSON.parse(sessionStorage.getItem(SESSION) ?? "null") as DemoSession;
const saveSession = (session: DemoSession) => sessionStorage.setItem(SESSION, JSON.stringify(session));

export type Profile = { id: string; name: string; email: string; role: Role };
export const listProfiles = (): Profile[] => load().accounts.filter((item) => item.active && !item.mustChangePassword);
export const listMails = () => load().mails.toReversed();
export const currentProfile = () => {
  const session = loadSession();
  return session?.stage === "COMPLETE" ? session.accountId : "";
};

export function enterAs(accountId: string): void {
  saveSession({ accountId, stage: "COMPLETE" });
  changed();
}

export function restart(): void {
  localStorage.removeItem(DATA);
  sessionStorage.removeItem(SESSION);
  load();
  localStorage.setItem(EVENT, `restart ${Date.now()}`);
  window.location.replace("#/");
  window.location.reload();
}

class DemoEventSource extends EventTarget {
  static readonly CLOSED = 2;
  readyState = 1;
  constructor() {
    super();
    sources.add(this);
  }
  close() {
    this.readyState = 2;
    sources.delete(this);
  }
}
const emit = (events: LiveEvent[]) => events.forEach((event) => sources.forEach((source) => source.dispatchEvent(new Event(event))));

/** Atende os pedidos das telas sem sair da página. */
export function installBackend(): void {
  load();
  // Sem servidor não há o que proteger com CSRF, e alguns visualizadores recusam cookies em arquivos do disco
  Object.defineProperty(document, "cookie", { get: () => "XSRF-TOKEN=demo" });
  window.fetch = async (input, init) => {
    const path = String(input).replace(/^\/api/, "");
    const before = loadSession();
    const reply = handle(load(), before, path, init?.body ? JSON.parse(String(init.body)) : undefined);
    save(reply.db);
    saveSession(reply.session);
    if (reply.events.length > 0) {
      localStorage.setItem(EVENT, `${reply.events.join()} ${Date.now()} ${Math.random()}`);
      // Como no servidor real, o aviso chega depois da resposta
      setTimeout(() => emit(reply.events));
    }
    if (before?.accountId !== reply.session?.accountId || before?.stage !== reply.session?.stage || init?.body) setTimeout(changed);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  };
  window.EventSource = DemoEventSource as unknown as typeof EventSource;
  window.addEventListener("storage", (event) => {
    if (event.key !== EVENT || !event.newValue) return;
    if (event.newValue.startsWith("restart")) {
      sessionStorage.removeItem(SESSION);
      window.location.reload();
      return;
    }
    emit(event.newValue.split(" ")[0]!.split(",") as LiveEvent[]);
    changed();
  });
}
