"use client";

import { useEffect, useState } from "react";
import { listMyAccesses, messageOf } from "@/lib/api";
import { roleLabels } from "@/lib/labels";
import type { DataAccess } from "@/lib/types";

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

const descriptions: Record<string, string> = {
  PATIENT_VIEWED: "Abriu o seu cadastro",
  PATIENT_UPDATED: "Alterou o seu cadastro",
  VISIT_VIEWED: "Abriu o seu atendimento",
  EMERGENCY_ACCESS: "Usou acesso de emergência ao seu atendimento",
};

export function AccessLog() {
  const [accesses, setAccesses] = useState<DataAccess[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    listMyAccesses().then((result) => current && setAccesses(result), (failure) => current && setError(messageOf(failure)));
    return () => {
      current = false;
    };
  }, []);
  return (
    <>
      <h1>Quem viu meus dados</h1>
      <p>Últimos 100 acessos da equipe. Se algo parecer estranho, procure a administração do Hospital.</p>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!accesses && !error && <p role="status" className="loading">Carregando…</p>}
      {accesses?.length === 0 && <p>Nenhum acesso registrado.</p>}
      {accesses && accesses.length > 0 && (
        <ul className="rows">
          {accesses.map((access, index) => (
            <li key={index}>
              <div className="row-main"><strong>{descriptions[access.action] ?? access.action}</strong><span>{roleLabels[access.actorRole]}</span></div>
              <div className="row-meta"><time dateTime={access.at}>{dateTime.format(new Date(access.at))}</time></div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
