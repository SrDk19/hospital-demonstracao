"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import {
  dischargePatient, getCareVisit, getVisitHistory, listColleagues, messageOf, recallForCare, returnToDoctorQueue, takeOverPatient,
  transferPatient, writeMedicalEntry,
} from "@/lib/api";
import { formatAge, formatDay } from "@/lib/format";
import { outcomeLabels } from "@/lib/labels";
import type { CareVisit, DoctorEntryKind, Outcome, PastVisit } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { ClinicalNotes } from "./clinical-notes";
import { AsyncForm, Field, text } from "./fields";
import { PastVisits } from "./past-visits";
import { PortalConfirmation } from "./portal-confirmation";
import { RiskBadge } from "./risk-badge";

const time = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const doctorKinds: DoctorEntryKind[] = ["MEDICAL_NOTE", "DIAGNOSIS", "PRESCRIPTION"];

export function CareRecord({ id }: { id: string }) {
  const load = useCallback(() => getCareVisit(id), [id]);
  const { data: visit, error, reload } = useLive("queue", load);

  if (!visit) {
    return (
      <>
        {error ? <><h1>Atendimento</h1><p role="alert" className="notice notice-error">{error}</p></>
          : <p role="status" className="loading">Carregando o atendimento…</p>}
        <p><Link href="/painel">Voltar para a fila</Link></p>
      </>
    );
  }

  const facts = [
    `${formatDay(visit.birthDate)}, ${formatAge(visit.birthDate, new Date())}`,
    visit.pregnant && "Gestante",
    visit.disability && "Pessoa com deficiência",
    visit.priority === "PRIORITY" && "Preferencial",
  ].filter(Boolean);

  return (
    <>
      <p><Link href="/painel">Voltar para a fila</Link></p>
      <div className="headline">
        <div>
          <h1>{visit.patientName}</h1>
          <p>Senha {visit.ticket}. {facts.join(". ")}.</p>
        </div>
        <RiskBadge risk={visit.risk} />
      </div>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {visit.accessExpiresAt && (
        <p className="notice">
          <strong>Acesso de emergência até {time.format(new Date(visit.accessExpiresAt))}.</strong>{" "}
          O responsável é {visit.responsible}, e já recebeu o aviso. Registre o que fizer antes desse horário.
        </p>
      )}
      <PortalConfirmation area="medical" visitId={id} email={visit.pendingPortalEmail} reload={reload} />
      <div className="split">
        <div className="stack">
          <History visitId={id} />
          <ClinicalNotes timeline={visit.timeline} kinds={doctorKinds} onWrite={async (entry) => {
            await writeMedicalEntry(id, entry);
            await reload();
          }} />
        </div>
        {visit.access === "RESPONSIBLE" ? <ResponsibleActions visit={visit} /> : <TakeOver visit={visit} reload={reload} />}
      </div>
    </>
  );
}

function History({ visitId }: { visitId: string }) {
  const [visits, setVisits] = useState<PastVisit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <details className="queue" onToggle={(event) => {
      if (event.currentTarget.open) getVisitHistory(visitId).then((result) => {
        setVisits(result);
        setError(null);
      }, (failure) => setError(messageOf(failure)));
    }}>
      <summary>Consultas anteriores</summary>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!visits && !error && <p role="status" className="loading">Carregando…</p>}
      {visits?.length === 0 && <p>Este paciente não tem consultas encerradas.</p>}
      {visits && visits.length > 0 && <PastVisits visits={visits} />}
    </details>
  );
}

function ResponsibleActions({ visit }: { visit: CareVisit }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [colleagues, setColleagues] = useState<{ id: string; name: string }[] | null>(null);
  const fail = (failure: unknown) => setError(messageOf(failure));
  const leave = () => router.push("/painel");
  const hasDoctorEntry = visit.timeline.some((item) => doctorKinds.some((kind) => kind === item.kind));

  return (
    <aside aria-label="Condução do atendimento">
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      <div role="status">{notice && <p className="notice">{notice}</p>}</div>
      <button className="button button-quiet"
        onClick={() => recallForCare(visit.id).then(() => setNotice(`Senha ${visit.ticket} chamada na sala ${visit.room}.`), fail)}>
        Chamar de novo
      </button>
      {!hasDoctorEntry && (
        <button className="button button-quiet"
          onClick={() => window.confirm(`Devolver ${visit.patientName} à fila? Fica atrás dos presentes por 10 minutos.`)
            && returnToDoctorQueue(visit.id).then(leave, fail)}>Não compareceu</button>
      )}

      <details onToggle={(event) => {
        if (event.currentTarget.open) listColleagues().then(setColleagues, fail);
      }}>
        <summary>Transferir para outro médico</summary>
        {colleagues?.length === 0 ? <p>Não há outro médico ativo.</p> : (
          <AsyncForm submit="Transferir" busy="Transferindo…" action={async (data) => {
            await transferPatient(visit.id, text(data, "doctorId"), text(data, "reason"));
            leave();
          }}>
            <p className="hint">Você perde o acesso assim que transferir.</p>
            <div className="field">
              <label htmlFor="doctorId">Médico</label>
              <select id="doctorId" name="doctorId" defaultValue="" required>
                <option value="" disabled>Escolha</option>
                {colleagues?.map((colleague) => <option key={colleague.id} value={colleague.id}>{colleague.name}</option>)}
              </select>
            </div>
            <Field label="Motivo" name="reason" maxLength={500} autoComplete="off" required />
          </AsyncForm>
        )}
      </details>

      <details>
        <summary>Encerrar atendimento</summary>
        <AsyncForm submit="Encerrar atendimento" busy="Encerrando…" action={async (data) => {
          if (!window.confirm(`Encerrar o atendimento de ${visit.patientName}? Não será possível reabrir.`)) return;
          await dischargePatient(visit.id, text(data, "outcome") as Outcome, text(data, "summary"));
          leave();
        }}>
          <div className="field">
            <label htmlFor="outcome">Desfecho</label>
            <select id="outcome" name="outcome" defaultValue="" required>
              <option value="" disabled>Escolha</option>
              {Object.entries(outcomeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="summary">Resumo e orientações</label>
            <textarea id="summary" name="summary" rows={4} maxLength={4000} required />
          </div>
        </AsyncForm>
      </details>
    </aside>
  );
}

function TakeOver({ visit, reload }: { visit: CareVisit; reload: () => Promise<void> }) {
  return (
    <aside aria-label="Condução do atendimento">
      <details>
        <summary>Assumir como responsável</summary>
        <AsyncForm submit="Assumir paciente" busy="Assumindo…" action={async (data) => {
          await takeOverPatient(visit.id, text(data, "reason"));
          await reload();
        }}>
          <p className="hint">Use quando {visit.responsible} saiu sem transferir. O acesso do responsável atual termina.</p>
          <Field label="Motivo" name="reason" maxLength={500} autoComplete="off" required />
        </AsyncForm>
      </details>
    </aside>
  );
}
