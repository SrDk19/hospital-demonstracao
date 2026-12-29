type LiveEvent = "queue" | "call";
type Listener = { event: LiveEvent; run: () => void };

const FALLBACK_MS = 20_000;
const RECONNECT_MS = 5_000;

const listeners = new Set<Listener>();
let source: EventSource | null = null;
let poll: ReturnType<typeof setInterval> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;

const notify = (event?: LiveEvent) => listeners.forEach((listener) => {
  if (!event || listener.event === event) listener.run();
});

function connect() {
  const current = new EventSource("/api/panel/events");
  source = current;
  current.addEventListener("queue", () => notify("queue"));
  current.addEventListener("call", () => notify("call"));
  current.addEventListener("open", () => notify());
  current.addEventListener("error", () => {
    // O navegador só reconecta sozinho em quedas de rede; se o servidor recusou, é preciso tentar de novo.
    if (current.readyState === EventSource.CLOSED && source === current) retry = setTimeout(connect, RECONNECT_MS);
  });
}

function stop() {
  clearInterval(poll);
  clearTimeout(retry);
  const current = source;
  source = null;
  current?.close();
}

function start() {
  stop();
  connect();
  poll = setInterval(() => notify(), FALLBACK_MS);
}

function onVisibility() {
  if (document.hidden) return stop();
  notify();
  start();
}

/**
 * Uma única conexão por aba, dividida entre as partes da tela, e nenhuma em aba oculta: o navegador
 * permite só seis conexões por site em HTTP/1.1. A busca periódica cobre quedas da conexão.
 */
export function subscribeLive(event: LiveEvent, run: () => void): () => void {
  const listener = { event, run };
  if (listeners.size === 0) {
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) start();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    document.removeEventListener("visibilitychange", onVisibility);
    stop();
  };
}
