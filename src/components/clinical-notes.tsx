"use client";

import { useRef, useState } from "react";
import { entryLabels, riskLabels, roleLabels } from "@/lib/labels";
import type { EntryInput, EntryKind, TimelineItem, TimelineKind, Vitals } from "@/lib/types";
import { AsyncForm, text } from "./fields";
import { useUser } from "./panel-shell";
import { RiskBadge } from "./risk-badge";

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const isEntry = (kind: TimelineKind): kind is EntryKind => kind in entryLabels;

type Props = { timeline: TimelineItem[]; kinds: EntryKind[]; onWrite: (entry: EntryInput) => Promise<void> };

/** Registro da equipe e linha do tempo, iguais para médicos e enfermagem. */
export function ClinicalNotes({ timeline, kinds, onWrite }: Props) {
  const user = useUser();
  const content = useRef<HTMLTextAreaElement>(null);
  const [correcting, setCorrecting] = useState<TimelineItem | null>(null);
  const [kind, setKind] = useState<EntryKind>(kinds[0]!);
  const replaced = new Set(timeline.map((item) => item.correctsId));
  const prescriptions = timeline.filter((item) => item.kind === "PRESCRIPTION" && !replaced.has(item.id));
  const byId = new Map(timeline.map((item) => [item.id, item]));
  const activeKind = correcting && isEntry(correcting.kind) ? correcting.kind : kind;

  /** Trocar de formulário descarta o que foi digitado, então pergunta antes. */
  function switchTo(item: TimelineItem | null) {
    const field = content.current;
    const edited = field !== null && field.value !== field.defaultValue;
    if (edited && !window.confirm("Descartar o texto que você está escrevendo?")) return;
    setCorrecting(item);
    requestAnimationFrame(() => content.current?.focus());
  }

  return (
    <>
      <section aria-labelledby="new-entry" className="queue">
        <h2 id="new-entry">{correcting ? `Corrigir ${entryLabels[activeKind].toLowerCase()}` : "Novo registro"}</h2>
        {correcting && <p className="hint">O registro original continua na linha do tempo, marcado como corrigido.</p>}
        <AsyncForm key={correcting?.id ?? "new"} submit={correcting ? "Salvar correção" : "Registrar"} busy="Registrando…"
          action={async (data, form) => {
            await onWrite({
              kind: activeKind,
              content: text(data, "content"),
              correctsId: correcting?.id ?? null,
              prescriptionId: correcting ? correcting.prescriptionId : text(data, "prescription") || null,
            });
            form.reset();
            setCorrecting(null);
          }}>
          {!correcting && (
            <div className="field narrow-field">
              <label htmlFor="kind">Tipo</label>
              <select id="kind" value={kind} onChange={(event) => setKind(event.target.value as EntryKind)}>
                {kinds.map((option) => <option key={option} value={option}>{entryLabels[option]}</option>)}
              </select>
            </div>
          )}
          {!correcting && activeKind === "MEDICATION_GIVEN" && (
            <fieldset>
              <legend>Prescrição aplicada</legend>
              {prescriptions.length === 0 && <p>Não há prescrição médica válida neste atendimento.</p>}
              {prescriptions.map((item) => (
                <label key={item.id} className="check">
                  <input type="radio" name="prescription" value={item.id} required />
                  <span className="prose">{item.text}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="field">
            <label htmlFor="content">{activeKind === "MEDICATION_GIVEN" ? "Dose, via e observações" : "Descrição"}</label>
            <textarea ref={content} id="content" name="content" rows={4} maxLength={4000} defaultValue={correcting?.text ?? ""} required />
          </div>
        </AsyncForm>
        {correcting && <button className="link" onClick={() => switchTo(null)}>Desistir da correção</button>}
      </section>

      <section aria-labelledby="timeline" className="queue">
        <h2 id="timeline">Linha do tempo</h2>
        <ol className="timeline">
          {timeline.map((item) => {
            const corrected = replaced.has(item.id);
            const prescription = item.prescriptionId ? byId.get(item.prescriptionId) : undefined;
            return (
              <li key={item.id} data-corrected={corrected || undefined}>
                <p>
                  <strong>{titleOf(item)}</strong>
                  {item.risk && <> <RiskBadge risk={item.risk} /></>}
                  {corrected && <> <span className="flag">Corrigido</span></>}
                  {item.correctsId && <span className="hint"> (versão corrigida)</span>}
                </p>
                <p className="hint">{item.author}, {roleLabels[item.authorRole]}, <time dateTime={item.at}>{dateTime.format(new Date(item.at))}</time></p>
                {prescription && <p className="prose hint">Prescrição: {prescription.text}</p>}
                {item.text && <p className="prose">{item.text}</p>}
                {item.vitals && <p className="hint">{describeVitals(item.vitals) || "Sem sinais vitais registrados"}</p>}
                {isEntry(item.kind) && item.authorId === user.id && !corrected && (
                  <button className="link" onClick={() => switchTo(item)}>Corrigir</button>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

function titleOf(item: TimelineItem): string {
  if (isEntry(item.kind)) return entryLabels[item.kind];
  switch (item.kind) {
    case "TRIAGE":
      return `Classificação de risco: ${item.risk ? riskLabels[item.risk].meaning : ""}`;
    case "CLAIMED":
      return "Assumiu o atendimento";
    case "TRANSFERRED":
      return `Transferiu para ${item.relatedName}`;
    case "TAKEN_OVER":
      return `Assumiu no lugar de ${item.relatedName}`;
    case "EMERGENCY_ACCESS":
      return "Acesso de emergência";
    case "DISCHARGE":
      return "Encerramento";
  }
}

function describeVitals(vitals: Vitals): string {
  return [
    vitals.systolic !== null && `Pressão ${vitals.systolic}/${vitals.diastolic} mmHg`,
    vitals.heartRate !== null && `FC ${vitals.heartRate} bpm`,
    vitals.respiratoryRate !== null && `FR ${vitals.respiratoryRate} irpm`,
    vitals.temperature !== null && `${vitals.temperature.toLocaleString("pt-BR")} °C`,
    vitals.oxygenSaturation !== null && `Saturação ${vitals.oxygenSaturation}%`,
    vitals.pain !== null && `Dor ${vitals.pain}/10`,
  ].filter(Boolean).join(", ");
}
