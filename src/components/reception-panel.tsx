"use client";

import Link from "next/link";
import { useState } from "react";
import { cancelVisit, flagEmergency, listVisits, messageOf, searchPatients } from "@/lib/api";
import { formatAge, formatDay, formatWait } from "@/lib/format";
import { priorityLabels, statusLabels } from "@/lib/labels";
import type { PatientSummary, Visit } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { AsyncForm, Field, text } from "./fields";

export function ReceptionPanel() {
  return (
    <>
      <h1>Recepção</h1>
      <div className="split">
        <WaitingList />
        <PatientSearch />
      </div>
    </>
  );
}

function PatientSearch() {
  const [found, setFound] = useState<PatientSummary[] | null>(null);
  return (
    <section aria-labelledby="search" className="lead">
      <h2 id="search">Quem chegou?</h2>
      <AsyncForm submit="Buscar" busy="Buscando…" action={async (data) => setFound(await searchPatients(text(data, "query")))}>
        <Field label="Nome, CPF ou cartão SUS" name="query" type="search" autoComplete="off" maxLength={120} required />
      </AsyncForm>
      <div role="status">
        {found?.length === 0 && <p>Nenhum cadastro encontrado. Confira os dados ou cadastre o paciente.</p>}
        {found?.length === 20 && <p className="hint">Mostrando os 20 primeiros. Detalhe mais a busca.</p>}
      </div>
      {found && found.length > 0 && (
        <ul className="results">
          {found.map((patient) => (
            <li key={patient.id}>
              <Link href={`/painel/pacientes/${patient.id}`}>
                <strong>{patient.fullName}</strong>
                <span>{formatDay(patient.birthDate)}, {formatAge(patient.birthDate, new Date())}</span>
                <span>{patient.maskedCpf ? `CPF ${patient.maskedCpf}` : "Sem CPF"}</span>
                {patient.openTicket && <span>Já aguarda com a senha {patient.openTicket}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/painel/pacientes/novo" className="button button-quiet">Cadastrar paciente</Link>
    </section>
  );
}

function WaitingList() {
  const { data: visits, now, error, setError, reload } = useLive("queue", listVisits);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function change(visit: Visit, question: string, action: (id: string) => Promise<void>) {
    if (!window.confirm(question)) return;
    setBusyId(visit.id);
    try {
      await action(visit.id);
      await reload();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="waiting">
      <h2 id="waiting">Na espera{visits && ` (${visits.length})`}</h2>
      <div role="alert">{error && <p className="notice notice-error">{error}{visits && " A lista abaixo pode estar desatualizada."}</p>}</div>
      {!visits && !error && <p role="status" className="loading">Carregando a espera…</p>}
      {visits?.length === 0 && <p>Ninguém aguardando. Busque o paciente para registrar uma chegada.</p>}
      {visits && visits.length > 0 && (
        <ol className="rows">
          {visits.map((visit) => (
            <li key={visit.id}>
              <span className="ticket-number"><span className="sr-only">Senha </span>{visit.ticket}</span>
              <div className="row-main">
                <Link href={`/painel/pacientes/${visit.patientId}`}>{visit.patientName}</Link>
                <span>Espera de {formatWait(visit.arrivedAt, now)}{visit.fromPreviousDay && ", senha de outro dia"}</span>
              </div>
              <div className="row-meta">
                <span>{statusLabels[visit.status]}</span>
                {visit.emergency && <strong className="flag">Emergência</strong>}
                {priorityLabels[visit.priority] && <span>{priorityLabels[visit.priority]}</span>}
              </div>
              <div className="row-actions">
                {!visit.emergency && visit.status === "WAITING_TRIAGE" && (
                  <button className="button button-quiet" disabled={busyId !== null}
                    aria-label={`Sinalizar emergência de ${visit.patientName}`}
                    onClick={() => change(visit, `Sinalizar emergência para ${visit.patientName}? A pessoa vai para o início da espera.`, flagEmergency)}>
                    Emergência
                  </button>
                )}
                {(visit.status === "WAITING_TRIAGE" || visit.status === "WAITING_DOCTOR") && (
                <button className="button button-quiet" disabled={busyId !== null}
                  aria-label={`Registrar desistência de ${visit.patientName}`}
                  onClick={() => change(visit, `Registrar a desistência de ${visit.patientName}? A senha ${visit.ticket} deixa de valer.`, cancelVisit)}>
                  Desistiu
                </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
