"use client";

import { useCallback, useEffect, useState } from "react";
import { createStaff, listStaff, messageOf, resetStaffAccess, setStaffActive } from "@/lib/api";
import { roleLabels } from "@/lib/labels";
import type { StaffMember, StaffRole } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";
import { IssuedPassword, type Issued } from "./issued-password";
import { useUser } from "./panel-shell";

const staffRoles: StaffRole[] = ["RECEPTION", "NURSE", "DOCTOR", "ADMIN"];

export function StaffPanel() {
  const user = useUser();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(
    () => listStaff().then(setStaff, (failure) => setError(messageOf(failure))),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  async function change(member: StaffMember, question: string, action: () => Promise<void>) {
    if (!window.confirm(question)) return;
    setBusyId(member.id);
    setError(null);
    try {
      await action();
      await reload();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1>Equipe</h1>
      {issued && <IssuedPassword issued={issued} onClose={() => setIssued(null)} />}
      <div className="split">
        <section aria-labelledby="staff-list">
          <h2 id="staff-list">Contas</h2>
          <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
          {!staff && !error && <p role="status" className="loading">Carregando a equipe…</p>}
          {staff && (
            <ul className="rows">
              {staff.map((member) => (
                <li key={member.id} data-inactive={!member.active || undefined}>
                  <div className="row-main">
                    <strong>{member.fullName}</strong>
                    <span>{member.email}</span>
                  </div>
                  <div className="row-meta">
                    <span>{roleLabels[member.role]}</span>
                    <span className="status">
                      {!member.active ? "Desativada" : member.pendingFirstAccess ? "Aguarda 1º acesso" : "Ativa"}
                    </span>
                  </div>
                  {member.id === user.id ? <span className="status">Sua conta</span> : <div className="row-actions">
                    <button className="button button-quiet" disabled={busyId !== null}
                      aria-label={`Redefinir acesso de ${member.fullName}`}
                      onClick={() => change(member, `Redefinir o acesso de ${member.fullName}? A senha e o segundo fator atuais deixam de valer.`,
                        async () => {
                          const access = await resetStaffAccess(member.id);
                          setIssued({ name: member.fullName, password: access.temporaryPassword });
                        })}>Redefinir acesso</button>
                    <button className="button button-quiet" disabled={busyId !== null}
                      aria-label={`${member.active ? "Desativar" : "Reativar"} ${member.fullName}`}
                      onClick={() => change(member, member.active
                        ? `Desativar ${member.fullName}? A sessão aberta será encerrada.` : `Reativar ${member.fullName}?`,
                        () => setStaffActive(member.id, !member.active))}>{member.active ? "Desativar" : "Reativar"}</button>
                  </div>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="new-staff" className="aside">
          <h2 id="new-staff">Nova conta</h2>
          <AsyncForm submit="Criar conta" busy="Criando…" action={async (data, form) => {
            const fullName = text(data, "fullName");
            const access = await createStaff({ fullName, email: text(data, "email"), role: text(data, "role") as StaffRole });
            form.reset();
            setIssued({ name: fullName, password: access.temporaryPassword });
            await reload();
          }}>
            <Field label="Nome completo" name="fullName" autoComplete="off" maxLength={120} required />
            <Field label="E-mail" name="email" type="email" autoComplete="off" maxLength={254} required />
            <div className="field">
              <label htmlFor="role">Perfil</label>
              <select id="role" name="role" defaultValue="" required>
                <option value="" disabled>Escolha</option>
                {staffRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
              </select>
            </div>
          </AsyncForm>
        </section>
      </div>
    </>
  );
}
