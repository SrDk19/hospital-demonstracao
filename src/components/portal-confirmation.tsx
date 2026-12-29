"use client";

import { useState } from "react";
import { confirmPortal, messageOf } from "@/lib/api";

type Props = { area: "nursing" | "medical"; visitId: string; email: string | null; reload: () => Promise<void> };

/** Aparece até alguém da assistência conferir que a conta do portal é mesmo do paciente. */
export function PortalConfirmation({ area, visitId, email, reload }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!email) return null;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await confirmPortal(area, visitId);
      await reload();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="notice issued">
      <div>
        <p>Pergunte ao paciente qual é o e-mail de acesso. É <strong className="break">{email}</strong>?</p>
        <p className="hint">Só confirme com a pessoa presente: isso libera diagnósticos e receitas nessa conta. Se não for, peça à recepção para encerrar esse acesso.</p>
        <div role="alert">{error && <p>{error}</p>}</div>
      </div>
      <button className="button button-quiet" disabled={busy} onClick={confirm}>{busy ? "Confirmando…" : "Sim, confirmar"}</button>
    </div>
  );
}
