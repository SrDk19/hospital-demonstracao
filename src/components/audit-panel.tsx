"use client";

import { useEffect, useState } from "react";
import { listAudit, messageOf } from "@/lib/api";
import { actionLabel, actionLabels, roleLabels } from "@/lib/labels";
import type { AuditEntry, AuditFilter, AuditPage } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";

const formatDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });
const noFilter: AuditFilter = { action: "", actor: "", target: "", from: "", to: "" };

export function AuditPanel() {
  const [query, setQuery] = useState({ page: 0, filter: noFilter, form: 0 });
  const [data, setData] = useState<AuditPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { page, filter } = query;
  const filtered = Object.values(filter).some(Boolean);

  useEffect(() => {
    let current = true;
    listAudit(query.page, query.filter).then(
      (result) => {
        if (!current) return;
        setData(result);
        setError(null);
      },
      (failure) => {
        if (!current) return;
        setData(null);
        setError(messageOf(failure));
      },
    );
    return () => {
      current = false;
    };
  }, [query]);

  const goTo = (next: number) => setQuery({ ...query, page: next });
  const show = (next: AuditFilter) => setQuery({ ...query, page: 0, filter: next });
  // Recria os campos só quando o filtro muda por fora do formulário, para não perder o foco ao filtrar
  const replaceFilter = (next: AuditFilter) => setQuery({ page: 0, filter: next, form: query.form + 1 });

  return (
    <>
      <h1>Auditoria</h1>
      <p>Registro permanente de acessos e mudanças. Ninguém pode editar ou apagar.</p>
      <AsyncForm key={query.form} submit="Filtrar" busy="Filtrando…" action={async (data) => show({
        action: text(data, "action"), actor: text(data, "actor"), target: filter.target, from: text(data, "from"), to: text(data, "to"),
      })}>
        <div className="vitals">
          <div className="field">
            <label htmlFor="action">Ação</label>
            <select id="action" name="action" defaultValue={filter.action}>
              <option value="">Todas</option>
              {Object.entries(actionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <Field label="Nome de quem fez" name="actor" defaultValue={filter.actor} maxLength={120} autoComplete="off" />
          <Field label="De" name="from" type="date" defaultValue={filter.from} />
          <Field label="Até" name="to" type="date" defaultValue={filter.to} />
        </div>
      </AsyncForm>
      {filter.target && <p>Mostrando só o que envolve <strong>{shortId(filter.target)}</strong>.</p>}
      {filtered && <button className="link" onClick={() => replaceFilter(noFilter)}>Limpar filtros</button>}
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!data && !error && <p role="status" className="loading">Carregando os registros…</p>}
      {data?.entries.length === 0 && <p role="status">Nenhum registro com estes filtros.</p>}
      {data && data.entries.length > 0 && (
        <>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Registros de auditoria">
            <table>
              <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Conta ou paciente</th><th>Endereço IP</th></tr></thead>
              <tbody>
                {data.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td><time dateTime={entry.occurredAt}>{formatDate.format(new Date(entry.occurredAt))}</time></td>
                    <td>{entry.actorName ?? (entry.actorRole ? "Nome reservado" : "Não identificado")}{entry.actorRole && <small>{roleLabels[entry.actorRole]}</small>}</td>
                    <td>{actionLabel(entry.action)}</td>
                    <td><Target entry={entry} onSelect={(target) => replaceFilter({ ...noFilter, target })} /></td>
                    <td>{entry.ipAddress ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button className="button button-quiet" disabled={page === 0} onClick={() => goTo(page - 1)}>Mais recentes</button>
            <span>Página {page + 1}</span>
            <button className="button button-quiet" disabled={!data.hasNext} onClick={() => goTo(page + 1)}>Mais antigos</button>
          </div>
        </>
      )}
    </>
  );
}

const shortId = (id: string) => `registro ${id.slice(0, 8)}`;

/** A administração não vê o nome do paciente; o código curto permite acompanhar o mesmo registro. */
function Target({ entry, onSelect }: { entry: AuditEntry; onSelect: (id: string) => void }) {
  const { targetId } = entry;
  if (!targetId) return "–";
  return (
    <button className="link" title="Mostrar só o que envolve este registro" onClick={() => onSelect(targetId)}>
      {entry.targetName ?? shortId(targetId)}
    </button>
  );
}
