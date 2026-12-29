"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { callForTriage, callNextForTriage, getNursingQueue, messageOf } from "@/lib/api";
import { formatWait } from "@/lib/format";
import { priorityLabels } from "@/lib/labels";
import type { QueueItem } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { RiskBadge } from "./risk-badge";
import { ROOM_REQUIRED, RoomCaller, roomNumber, useRoom } from "./room-caller";

export function NursingPanel() {
  const router = useRouter();
  const { data: queue, now, error, setError, reload } = useLive("queue", getNursingQueue);
  const room = useRoom();
  const [busy, setBusy] = useState(false);

  async function call(request: (room: number) => Promise<{ id: string }>) {
    const number = roomNumber(room);
    if (number === null) {
      setError(ROOM_REQUIRED);
      return;
    }
    setBusy(true);
    try {
      const { id } = await request(number);
      router.push(`/painel/triagem/${id}`);
    } catch (failure) {
      await reload();
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="headline">
        <h1>Enfermagem</h1>
        <RoomCaller busy={busy} disabled={!queue?.waitingTriage.length} onCall={() => call(callNextForTriage)} />
      </div>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!queue && !error && <p role="status" className="loading">Carregando a fila…</p>}
      {queue && (
        <>
          {queue.inTriage.length > 0 && (
            <QueueSection title="Em triagem" items={queue.inTriage} now={now} empty=""
              detail={(item) => `Sala ${item.room}`} />
          )}
          <QueueSection title="Aguardando triagem" items={queue.waitingTriage} now={now} empty="Ninguém aguarda a triagem."
            action={(item) => (
              <button className="button button-quiet" disabled={busy} aria-label={`Chamar ${item.patientName}`}
                onClick={() => call((number) => callForTriage(item.id, number))}>Chamar</button>
            )} />
          <QueueSection title="Aguardando médico" items={queue.waitingDoctor} now={now} empty="Ninguém aguarda o médico." />
          {queue.inCare.length > 0 && (
            <QueueSection title="Em atendimento" items={queue.inCare} now={now} empty=""
              detail={(item) => `Com ${item.doctorName}`} />
          )}
        </>
      )}
    </>
  );
}

type SectionProps = {
  title: string;
  items: QueueItem[];
  now: Date;
  empty: string;
  detail?: (item: QueueItem) => string;
  action?: (item: QueueItem) => ReactNode;
};

function QueueSection({ title, items, now, empty, detail, action }: SectionProps) {
  return (
    <section className="queue">
      <h2>{title} ({items.length})</h2>
      {items.length === 0 ? <p>{empty}</p> : (
        <ol className="rows">
          {items.map((item) => (
            <li key={item.id} data-risk={item.risk ?? undefined}>
              <span className="ticket-number"><span className="sr-only">Senha </span>{item.ticket}</span>
              <div className="row-main">
                {item.risk || item.room ? <Link href={`/painel/triagem/${item.id}`}>{item.patientName}</Link> : <strong>{item.patientName}</strong>}
                <span>{detail?.(item) ?? `Espera de ${formatWait(item.since, now)}`}</span>
              </div>
              <div className="row-meta">
                {item.risk && <RiskBadge risk={item.risk} />}
                {!item.risk && item.emergency && <strong className="flag">Emergência</strong>}
                {priorityLabels[item.priority] && <span>{priorityLabels[item.priority]}</span>}
                {item.absent && <span>Não compareceu à chamada</span>}
                {item.overdue && <strong className="late">Tempo acima do limite</strong>}
              </div>
              {action && <div className="row-actions">{action(item)}</div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
