"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callNextForCare, claimPatient, getMedicalQueue, messageOf, openInEmergency } from "@/lib/api";
import { formatWait } from "@/lib/format";
import type { MedicalQueue } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { AsyncForm, text } from "./fields";
import { RiskBadge } from "./risk-badge";
import { ROOM_REQUIRED, RoomCaller, roomNumber, useRoom } from "./room-caller";

export function DoctorPanel() {
  const router = useRouter();
  const { data: queue, now, error, setError, reload } = useLive("queue", getMedicalQueue);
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
      router.push(`/painel/atendimento/${id}`);
    } catch (failure) {
      await reload();
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="headline">
        <h1>Atendimento médico</h1>
        <RoomCaller busy={busy} disabled={!queue?.waiting.length} onCall={() => call(callNextForCare)} />
      </div>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!queue && !error && <p role="status" className="loading">Carregando a fila…</p>}
      {queue && (
        <>
          <section className="queue">
            <h2>Meus pacientes ({queue.mine.length})</h2>
            {queue.mine.length === 0 ? <p>Você não tem pacientes em atendimento.</p> : (
              <ul className="rows">
                {queue.mine.map((item) => (
                  <li key={item.id}>
                    <Ticket number={item.ticket} />
                    <div className="row-main"><Link href={`/painel/atendimento/${item.id}`}>{item.patientName}</Link><span>Sala {item.room}</span></div>
                    <div className="row-meta"><RiskBadge risk={item.risk} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="queue">
            <h2>Aguardando médico ({queue.waiting.length})</h2>
            {queue.waiting.length === 0 ? <p>Ninguém aguarda atendimento médico.</p> : (
              <ol className="rows">
                {queue.waiting.map((item) => (
                  <li key={item.id}>
                    <Ticket number={item.ticket} />
                    <div className="row-main"><RiskBadge risk={item.risk} /></div>
                    <div className="row-meta">
                      <span>Espera de {formatWait(item.since, now)}</span>
                      {item.absent && <span>Não compareceu à chamada</span>}
                      {item.overdue && <strong className="late">Tempo acima do limite</strong>}
                    </div>
                    <div className="row-actions">
                      <button className="button button-quiet" disabled={busy} aria-label={`Atender a senha ${item.ticket}`}
                        onClick={() => call((number) => claimPatient(item.id, number))}>Atender</button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {queue.inCare.length > 0 && (
            <section className="queue">
              <h2>Com outros médicos ({queue.inCare.length})</h2>
              <ul className="rows">
                {queue.inCare.map((item) => <WithColleague key={item.id} item={item} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

const Ticket = ({ number }: { number: string }) => (
  <span className="ticket-number"><span className="sr-only">Senha </span>{number}</span>
);

function WithColleague({ item }: { item: MedicalQueue["inCare"][number] }) {
  const router = useRouter();
  const open = `/painel/atendimento/${item.id}`;
  return (
    <li>
      <Ticket number={item.ticket} />
      <div className="row-main"><strong>{item.doctorName}</strong><span>Médico responsável</span></div>
      <div className="row-meta"><RiskBadge risk={item.risk} /></div>
      {item.emergencyAccess ? <Link className="button button-quiet" href={open}>Continuar emergência</Link> : (
        <details className="wide">
          <summary>Acesso de emergência<span className="sr-only"> à senha {item.ticket}</span></summary>
          <p>Use só se houver risco e o responsável não puder atender. O acesso dura 60 minutos, fica registrado, e a pessoa responsável recebe um aviso.</p>
          <AsyncForm submit="Abrir em emergência" busy="Abrindo…" action={async (data) => {
            await openInEmergency(item.id, text(data, "justification"));
            router.push(open);
          }}>
            <div className="field">
              <label htmlFor={`why-${item.id}`}>Justificativa</label>
              <textarea id={`why-${item.id}`} name="justification" rows={2} minLength={15} maxLength={500} required />
            </div>
          </AsyncForm>
        </details>
      )}
    </li>
  );
}
