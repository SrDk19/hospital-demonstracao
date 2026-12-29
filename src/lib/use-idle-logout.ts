import { useEffect } from "react";
import { logout } from "./api";

const CHECK_MS = 15_000;
const STORAGE_KEY = "last-activity";

/**
 * Encerra a sessão de um terminal abandonado. É preciso contar aqui porque a lista de espera
 * se atualiza sozinha e, para o servidor, a sessão nunca pareceria parada. O horário é compartilhado
 * entre as abas: uma aba esquecida não derruba quem está trabalhando em outra.
 */
export function useIdleLogout(minutes: number): void {
  useEffect(() => {
    const limit = minutes * 60_000;
    const lastActivity = () => Number(localStorage.getItem(STORAGE_KEY));
    const record = () => localStorage.setItem(STORAGE_KEY, String(Date.now()));
    record();
    const touch = () => {
      // Depois do limite (ex.: computador que voltou da suspensão), a atividade não renova mais.
      if (Date.now() - lastActivity() < limit) record();
    };
    const timer = setInterval(() => {
      if (Date.now() - lastActivity() < limit) return;
      clearInterval(timer);
      logout().catch(() => undefined).finally(() => window.location.replace("/"));
    }, CHECK_MS);
    const events = ["pointerdown", "keydown", "wheel"] as const;
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    return () => {
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, touch));
    };
  }, [minutes]);
}
