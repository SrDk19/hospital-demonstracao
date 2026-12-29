"use client";

import { useCallback, useEffect, useState } from "react";
import { createStaff, listStaff, messageOf, removeStaff, resetStaffAccess, setStaffActive, updateStaff } from "@/lib/api";
import { roleLabels, teamLabels } from "@/lib/labels";
import { matchesStaff } from "@/lib/staff-filter";
import type { StaffMember, StaffRole } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";
import { IssuedPassword, type Issued } from "./issued-password";
import { useUser } from "./panel-shell";

const staffRoles: StaffRole[] = ["DOCTOR", "NURSE", "RECEPTION", "ADMIN"];

export function StaffPanel() {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () => listStaff().then(setStaff, (failure) => setError(messageOf(failure))),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  async function change(question: string, done: string, action: () => Promise<void>) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await reload();
      setNotice(done);
    } catch (failure) {
      setError(messageOf(failure));
      window.scrollTo({ top: 0 });
    } finally {
      setBusy(false);
    }
  }

  const shown = staff?.filter((member) => matchesStaff(member, role, query));
  return (
    <>
      <h1>Equipe</h1>
      {issued && <IssuedPassword issued={issued} onClose={() => setIssued(null)} />}
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      <div role="status">{notice && <p className="notice">{notice}</p>}</div>
      <div className="split">
        <section aria-labelledby="staff-list">
          <h2 id="staff-list">Contas</h2>
          {!staff && !error && <p role="status" className="loading">Carregando a equipe…</p>}
          {staff && shown && (
            <>
              <div className="filters" role="group" aria-label="Filtrar por perfil">
                {[null, ...staffRoles].map((option) => (
                  <button key={option ?? "all"} aria-pressed={role === option} onClick={() => setRole(option)}>
                    {option ? teamLabels[option] : "Todos"} ({staff.filter((member) => matchesStaff(member, option, "")).length})
                  </button>
                ))}
              </div>
              <Field label="Buscar por nome ou e-mail" name="search" type="search" autoComplete="off" value={query}
                onChange={(event) => setQuery(event.target.value)} />
              {shown.length === 0 && <p role="status">Ninguém encontrado.</p>}
              <ul className="rows">
                {shown.map((member) => (
                  <Member key={member.id} member={member} busy={busy} change={change} onIssued={setIssued}
                    onSaved={async (name) => {
                      setError(null);
                      setNotice(`Conta de ${name} atualizada.`);
                      await reload();
                    }} />
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="new-staff" className="aside">
          <h2 id="new-staff">Adicionar à equipe</h2>
          <AsyncForm submit="Adicionar" busy="Adicionando…" action={async (data, form) => {
            const fullName = text(data, "fullName");
            const access = await createStaff({ fullName, email: text(data, "email"), role: text(data, "role") as StaffRole });
            form.reset();
            setNotice(null);
            setIssued({ name: fullName, password: access.temporaryPassword });
            await reload();
          }}>
            <Field label="Nome completo" name="fullName" autoComplete="off" maxLength={120} required />
            <Field label="E-mail" name="email" type="email" autoComplete="off" maxLength={254} required />
            <RoleField id="new-role" />
          </AsyncForm>
        </section>
      </div>
    </>
  );
}

type MemberProps = {
  member: StaffMember;
  busy: boolean;
  change: (question: string, done: string, action: () => Promise<void>) => Promise<void>;
  onIssued: (issued: Issued) => void;
  onSaved: (name: string) => Promise<void>;
};

function Member({ member, busy, change, onIssued, onSaved }: MemberProps) {
  const own = useUser().id === member.id;
  const name = member.fullName;
  return (
    <li data-inactive={!member.active || undefined}>
      <div className="row-main">
        <strong>{name}</strong>
        <span>{member.email}</span>
      </div>
      <div className="row-meta">
        <span>{roleLabels[member.role]}</span>
        <span className="status">
          {own ? "Sua conta" : !member.active ? "Desativada" : member.pendingFirstAccess ? "Aguarda 1º acesso" : "Ativa"}
        </span>
      </div>
      <details className="wide">
        <summary>Modificar<span className="sr-only"> {name}</span></summary>
        <div className="manage">
          {/* Recomeça com os dados salvos sempre que a conta muda */}
          <AsyncForm key={`${name}-${member.email}-${member.role}`} submit="Salvar" busy="Salvando…" action={async (data) => {
            await updateStaff(member, own
              ? { fullName: text(data, "fullName"), email: member.email, role: member.role }
              : { fullName: text(data, "fullName"), email: text(data, "email"), role: text(data, "role") as StaffRole });
            await onSaved(text(data, "fullName"));
          }}>
            <Field label="Nome completo" name="fullName" defaultValue={name} autoComplete="off" maxLength={120} required />
            {own ? <p className="hint">Para mudar o seu e-mail ou perfil, peça a outro administrador.</p> : (
              <>
                <Field label="E-mail" name="email" type="email" defaultValue={member.email} autoComplete="off" maxLength={254} required />
                <RoleField id={`role-${member.id}`} value={member.role} />
                <p className="hint">Mudar o e-mail ou o perfil encerra a sessão aberta da pessoa.</p>
              </>
            )}
          </AsyncForm>
          {!own && (
            <div className="row-actions">
              <button className="button button-quiet" disabled={busy}
                onClick={() => change(`Redefinir o acesso de ${name}? A senha e o segundo fator atuais deixam de valer.`, `Acesso de ${name} redefinido.`,
                  async () => {
                    const access = await resetStaffAccess(member.id);
                    onIssued({ name, password: access.temporaryPassword });
                  })}>Redefinir acesso</button>
              <button className="button button-quiet" disabled={busy}
                onClick={() => change(member.active ? `Desativar ${name}? A sessão aberta será encerrada.` : `Reativar ${name}?`,
                  member.active ? `Conta de ${name} desativada.` : `Conta de ${name} reativada.`,
                  () => setStaffActive(member.id, !member.active))}>{member.active ? "Desativar" : "Reativar"}</button>
              <button className="button button-danger" disabled={busy}
                onClick={() => change(`Remover ${name} da equipe? Não dá para desfazer. O que a pessoa registrou continua no histórico.`,
                  `${name} saiu da equipe.`, () => removeStaff(member.id))}>Remover da equipe</button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

function RoleField({ id, value = "" }: { id: string; value?: StaffRole | "" }) {
  return (
    <div className="field">
      <label htmlFor={id}>Perfil</label>
      <select id={id} name="role" defaultValue={value} required>
        <option value="" disabled>Escolha</option>
        {staffRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
      </select>
    </div>
  );
}
