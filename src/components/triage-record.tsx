"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ApiError, classifyRisk, getTriageVisit, messageOf, recallForTriage, returnToWaiting, writeNursingEntry } from "@/lib/api";
import { formatAge, formatDay } from "@/lib/format";
import { riskLabels, riskOrder } from "@/lib/labels";
import type { NurseEntryKind, Risk } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { ClinicalNotes } from "./clinical-notes";
import { AsyncForm, Field, text } from "./fields";
import { PortalConfirmation } from "./portal-confirmation";
import { RiskBadge } from "./risk-badge";

const nurseKinds: NurseEntryKind[] = ["NURSING_CARE", "MEDICATION_GIVEN", "NURSING_PRESCRIPTION"];

function numberOf(data: FormData, name: string): number | null {
  const value = text(data, name).trim().replace(",", ".");
  if (!value) return null;
  const number = Number(value);
  if (Number.isNaN(number)) throw new ApiError(400, "Use apenas números nos sinais vitais.");
  return number;
}

export function TriageRecord({ id }: { id: string }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getTriageVisit(id), [id]);
  const { data: visit, error, setError, reload } = useLive("queue", load);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!visit) {
    return (
      <>
        {error ? <><h1>Triagem</h1><p role="alert" className="notice notice-error">{error}</p></>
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
    visit.emergency && "Emergência sinalizada na recepção",
  ].filter(Boolean);

  return (
    <>
      <p><Link href="/painel">Voltar para a fila</Link></p>
      <div className="headline">
        <div>
          <h1>{visit.patientName}</h1>
          <p>Senha {visit.ticket}. {facts.join(". ")}.</p>
        </div>
        {visit.risk && <RiskBadge risk={visit.risk} />}
      </div>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      <div role="status">{notice && <p className="notice">{notice}</p>}</div>

      {visit.status === "IN_TRIAGE" && (
        <div className="actions">
          <button className="button button-quiet" disabled={busy}
            onClick={() => run(async () => {
              await recallForTriage(id);
              setNotice(`Senha ${visit.ticket} chamada de novo na sala ${visit.room}.`);
            })}>Chamar de novo</button>
          <button className="button button-quiet" disabled={busy}
            onClick={() => window.confirm(`Devolver ${visit.patientName} à espera? Fica atrás dos presentes por 10 minutos e mantém a hora de chegada.`)
              && run(async () => {
                await returnToWaiting(id);
                router.push("/painel");
              })}>Não compareceu</button>
        </div>
      )}

      <PortalConfirmation area="nursing" visitId={id} email={visit.pendingPortalEmail} reload={reload} />
      {visit.status === "WAITING_TRIAGE" && <p>Este paciente ainda não foi chamado. Chame pela fila para iniciar a triagem.</p>}
      {visit.status === "IN_TRIAGE" && <ClassifyForm id={id} risk={visit.risk} onDone={() => router.push("/painel")} />}
      {(visit.status === "WAITING_DOCTOR" || visit.status === "IN_CARE") && (
        <>
          <details className="queue">
            <summary>Reavaliar o risco</summary>
            <ClassifyForm id={id} risk={visit.risk} onDone={async () => {
              setNotice("Reavaliação registrada.");
              await reload();
            }} />
          </details>
          <ClinicalNotes timeline={visit.timeline} kinds={nurseKinds} onWrite={async (entry) => {
            await writeNursingEntry(id, entry);
            await reload();
          }} />
        </>
      )}
    </>
  );
}

function ClassifyForm({ id, risk, onDone }: { id: string; risk: Risk | null; onDone: () => void | Promise<void> }) {
  // A cor vista ao começar: se outra pessoa reavaliar durante o preenchimento, quem está aqui precisa saber.
  const [seenRisk, setSeenRisk] = useState(risk);
  return (
    <section aria-labelledby="classify" className="queue">
      <h2 id="classify">{risk ? "Reavaliar" : "Classificar risco"}</h2>
      {risk !== null && risk !== seenRisk && (
        <div role="alert" className="notice notice-error">
          <p>Outra pessoa mudou a cor para {riskLabels[risk].color} enquanto você preenchia. Confira a linha do tempo.</p>
          <button className="link" onClick={() => setSeenRisk(risk)}>Conferi, quero continuar</button>
        </div>
      )}
      <AsyncForm submit={risk ? "Registrar reavaliação" : "Classificar e enviar ao médico"} busy="Registrando…"
        action={async (data, form) => {
          await classifyRisk(id, {
            risk: text(data, "risk") as Risk,
            previousRisk: seenRisk,
            complaint: text(data, "complaint"),
            systolic: numberOf(data, "systolic"),
            diastolic: numberOf(data, "diastolic"),
            heartRate: numberOf(data, "heartRate"),
            respiratoryRate: numberOf(data, "respiratoryRate"),
            temperature: numberOf(data, "temperature"),
            oxygenSaturation: numberOf(data, "oxygenSaturation"),
            pain: numberOf(data, "pain"),
          });
          setSeenRisk(text(data, "risk") as Risk);
          form.reset();
          await onDone();
        }}>
        <div className="field">
          <label htmlFor="complaint">Queixa e observações</label>
          <textarea id="complaint" name="complaint" rows={3} maxLength={1000} required />
        </div>
        <fieldset>
          <legend>Sinais vitais <span className="hint">(em emergência, podem ficar para depois)</span></legend>
          <div className="vitals">
            <Field label="Pressão máxima (mmHg)" name="systolic" inputMode="numeric" maxLength={3} />
            <Field label="Pressão mínima (mmHg)" name="diastolic" inputMode="numeric" maxLength={3} />
            <Field label="Freq. cardíaca (bpm)" name="heartRate" inputMode="numeric" maxLength={3} />
            <Field label="Freq. respiratória (irpm)" name="respiratoryRate" inputMode="numeric" maxLength={3} />
            <Field label="Temperatura (°C)" name="temperature" inputMode="decimal" maxLength={4} />
            <Field label="Saturação (%)" name="oxygenSaturation" inputMode="numeric" maxLength={3} />
            <Field label="Dor (0 a 10)" name="pain" inputMode="numeric" maxLength={2} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Classificação de risco</legend>
          <div className="risk-options">
            {riskOrder.map((option) => (
              <label key={option} data-risk={option}>
                <input type="radio" name="risk" value={option} required />
                <span><strong>{riskLabels[option].color}</strong>{riskLabels[option].meaning}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </AsyncForm>
    </section>
  );
}
