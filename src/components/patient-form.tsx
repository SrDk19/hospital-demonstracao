"use client";

import { formatCpf } from "@/lib/format";
import type { Patient, PatientInput } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";

type Props = { patient?: Patient; submit: string; onSave: (input: PatientInput) => Promise<void> };

export function PatientForm({ patient, submit, onSave }: Props) {
  return (
    <AsyncForm submit={submit} busy="Salvando…" action={(data) => onSave({
      fullName: text(data, "fullName"),
      birthDate: text(data, "birthDate"),
      cpf: text(data, "cpf"),
      susCard: text(data, "susCard"),
      phone: text(data, "phone"),
      disability: data.has("disability"),
      version: patient?.version ?? 0,
    })}>
      <Field label="Nome completo" name="fullName" defaultValue={patient?.fullName} autoComplete="off" maxLength={120} required />
      <Field label="Data de nascimento" name="birthDate" type="date" defaultValue={patient?.birthDate} min="1900-01-01" required />
      <Field label="CPF" name="cpf" defaultValue={formatCpf(patient?.cpf ?? null)} inputMode="numeric" autoComplete="off" maxLength={14}
        hint="Opcional. A falta de documento não impede o atendimento." />
      <Field label="Cartão SUS" name="susCard" defaultValue={patient?.susCard ?? ""} inputMode="numeric" autoComplete="off" maxLength={18} hint="Opcional." />
      <Field label="Telefone com DDD" name="phone" type="tel" defaultValue={patient?.phone ?? ""} autoComplete="off" maxLength={16} hint="Opcional." />
      <label className="check"><input type="checkbox" name="disability" defaultChecked={patient?.disability} /> Pessoa com deficiência</label>
    </AsyncForm>
  );
}
