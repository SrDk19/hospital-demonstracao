"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { changePatientEmail, getPatient, issuePatientAccess, messageOf, registerArrival, revokePatientAccess, updatePatient } from "@/lib/api";
import { formatAge, formatDay } from "@/lib/format";
import type { Patient, Visit } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";
import { PatientForm } from "./patient-form";

export function PatientRecord({ id }: { id: string }) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    let current = true;
    getPatient(id).then(
      (result) => current && setPatient(result),
      (failure) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [id]);

  if (error) {
    return (
      <>
        <h1>Paciente</h1>
        <p role="alert" className="notice notice-error">{error}</p>
        <p><Link href="/painel">Voltar para a recepção</Link></p>
      </>
    );
  }
  if (!patient) return <p role="status" className="loading">Carregando o cadastro…</p>;
  // Não recarrega o cadastro, para não descartar uma edição ainda não salva.
  function linkSent(email: string) {
    setSentTo(email);
    setRevoked(false);
    setPatient((current) => current && { ...current, email });
  }

  async function revoke() {
    if (!window.confirm(`Encerrar o acesso de ${patient!.email}? A pessoa sai na hora e não entra mais. Depois, envie um link novo ao paciente.`)) return;
    await revokePatientAccess(id);
    setSentTo(null);
    setRevoked(true);
    setPatient((current) => current && { ...current, email: null, accessActivated: false });
  }

  if (visit) return <Ticket visit={visit} />;

  return (
    <>
      <div>
        <h1>{patient.fullName}</h1>
        <p>{formatDay(patient.birthDate)}, {formatAge(patient.birthDate, new Date())}</p>
      </div>
      <div className="split">
        <section aria-labelledby="record">
          <h2 id="record">Cadastro</h2>
          <div role="status">{saved && <p className="notice">Cadastro salvo.</p>}</div>
          <PatientForm patient={patient} submit="Salvar cadastro" onSave={async (input) => {
            setSaved(false);
            setPatient(await updatePatient(id, input));
            setSaved(true);
          }} />
        </section>

        <div className="lead stack">
          <section aria-labelledby="arrival">
            <h2 id="arrival">Chegada</h2>
            <AsyncForm submit="Registrar chegada" busy="Registrando…" action={async (data) =>
              setVisit(await registerArrival(id, { pregnant: data.has("pregnant"), emergency: data.has("emergency") }))}>
              <label className="check"><input type="checkbox" name="pregnant" /> Gestante</label>
              <label className="check"><input type="checkbox" name="emergency" /> Parece emergência</label>
              <p className="hint">Dor no peito, falta de ar, sangramento intenso ou desmaio: marque emergência e avise a enfermagem.</p>
            </AsyncForm>
          </section>

          <section aria-labelledby="access">
            <h2 id="access">Acesso do paciente</h2>
            <div role="status">{sentTo && <p className="notice">Link enviado para <strong className="break">{sentTo}</strong>. Vale por 48 horas.</p>}
              {revoked && <p className="notice">Acesso encerrado.</p>}</div>
            {!patient.email ? (
              <AsyncForm key="create" submit="Enviar link de acesso" busy="Enviando…" action={async (data) => {
                const email = text(data, "email").trim().toLowerCase();
                await issuePatientAccess(id, email);
                linkSent(email);
              }}>
                <p className="hint">O paciente recebe um link e cria a própria senha.</p>
                <Field label="E-mail do paciente" name="email" type="email" autoComplete="off" maxLength={254} required />
              </AsyncForm>
            ) : (
              <>
                <p>
                  <strong className="break">{patient.email}</strong><br />
                  {patient.accessActivated ? "Acesso ativado pelo paciente." : "Aguardando o paciente abrir o link."}
                </p>
                <AsyncForm key="resend" submit={patient.accessActivated ? "Enviar link para nova senha" : "Reenviar link"} busy="Enviando…"
                  action={async () => {
                    await issuePatientAccess(id);
                    linkSent(patient.email!);
                  }}>{null}</AsyncForm>
                {!patient.accessActivated && (
                  <details>
                    <summary>Corrigir e-mail</summary>
                    <AsyncForm submit="Corrigir e enviar link" busy="Enviando…" action={async (data, form) => {
                      const email = text(data, "email").trim().toLowerCase();
                      await changePatientEmail(id, email);
                      form.reset();
                      linkSent(email);
                    }}>
                      <Field label="E-mail correto" name="email" type="email" autoComplete="off" maxLength={254} required />
                    </AsyncForm>
                  </details>
                )}
                <details>
                  <summary>Encerrar este acesso</summary>
                  <AsyncForm submit="Encerrar acesso" busy="Encerrando…" action={revoke}>
                    <p className="hint">Use se o e-mail for de outra pessoa ou se o paciente não consegue mais usá-lo. O histórico médico não muda.</p>
                  </AsyncForm>
                </details>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Ticket({ visit }: { visit: Visit }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const arrived = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(visit.arrivedAt));
  return (
    <div className="narrow">
      <div className="ticket">
        <h1 ref={heading} tabIndex={-1}>Senha <span>{visit.ticket}</span></h1>
        <p>Chegada em {arrived}</p>
        <p>Aguarde ser chamado para a triagem. Se piorar, avise a recepção.</p>
      </div>
      <p className="no-print">Entregue esta senha a <strong>{visit.patientName}</strong>.</p>
      <div className="actions no-print">
        <button className="button" onClick={() => window.print()}>Imprimir senha</button>
        <Link href="/painel" className="button button-quiet">Voltar para a recepção</Link>
      </div>
    </div>
  );
}
