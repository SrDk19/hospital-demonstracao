"use client";

import { acknowledgeAlert, listAlerts, messageOf } from "@/lib/api";
import type { DoctorAlert } from "@/lib/types";
import { useLive } from "@/lib/use-live";

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

const describe: Record<DoctorAlert["kind"], (ticket: string) => string> = {
  EMERGENCY_ACCESS: (ticket) => `abriu a senha ${ticket}, do seu atendimento, em emergência`,
  TAKEN_OVER: (ticket) => `assumiu a senha ${ticket} no seu lugar`,
  TRANSFERRED: (ticket) => `transferiu a senha ${ticket} para você`,
};

/** Aparece em todas as telas do médico, até ele marcar que viu. */
export function DoctorAlerts() {
  const { data: alerts, error, setError, reload } = useLive("queue", listAlerts);
  return (
    <div role="status" className="alerts">
      {error && <p className="notice notice-error">Avisos: {error}</p>}
      {alerts?.map((alert) => (
        <div key={alert.id} className="notice issued">
          <div>
            <p><strong>{alert.actorName}</strong> {describe[alert.kind](alert.ticket)}, em {dateTime.format(new Date(alert.createdAt))}.</p>
            <p className="prose">{alert.text}</p>
          </div>
          <button className="button button-quiet" aria-label={`Estou ciente do aviso da senha ${alert.ticket}`}
            onClick={() => acknowledgeAlert(alert.id).then(reload, (failure) => setError(messageOf(failure)))}>Estou ciente</button>
        </div>
      ))}
    </div>
  );
}
