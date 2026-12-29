import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, messageOf } from "./api";
import { subscribeLive } from "./live-source";

/** Busca os dados e repete quando o servidor avisa que mudaram. */
export function useLive<T>(event: "queue" | "call", load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(() => {
    // Respostas podem chegar fora de ordem; só a do pedido mais recente vale.
    const request = ++latest.current;
    return load().then(
      (result) => {
        if (request !== latest.current) return;
        setData(result);
        setNow(new Date());
        setError(null);
      },
      (failure) => {
        if (request !== latest.current) return;
        // Acesso encerrado: os dados saem da tela junto com a permissão.
        if (failure instanceof ApiError && (failure.status === 403 || failure.status === 404)) setData(null);
        setError(messageOf(failure));
      },
    );
  }, [load]);

  useEffect(() => {
    void reload();
    return subscribeLive(event, reload);
  }, [event, reload]);

  return { data, now, error, setError, reload };
}
