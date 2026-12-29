"use client";

import { useEffect, useState } from "react";
import { getCurrentVisit, listMyVisits, messageOf } from "@/lib/api";
import { formatWait } from "@/lib/format";
import { riskLabels, statusLabels } from "@/lib/labels";
import type { CurrentVisit, VisitHistory } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { PastVisits } from "./past-visits";
import { useUser } from "./panel-shell";
import { RiskBadge } from "./risk-badge";

export function PatientPortal() {
  const user = useUser();
  const { data, now, error } = useLive("queue", getCurrentVisit);
  return (
    <>
      <h1>Olá, {user.name}</h1>
      <section aria-labelledby="now" className="queue">
        <h2 id="now">Atendimento de agora</h2>
        <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
        {!data && !error && <p role="status" className="loading">Carregando…</p>}
        {data && !data.visit && <p>Você não está em atendimento. Ao chegar ao Hospital, procure a recepção.</p>}
        {data?.visit && <Current visit={data.visit} now={now} />}
      </section>
      {/* Buscada de novo quando o atendimento muda de etapa ou a equipe libera o histórico */}
      <History refreshKey={`${data?.visit?.status}-${data?.visit?.risk}`} />
    </>
  );
}

function Current({ visit, now }: { visit: CurrentVisit; now: Date }) {
  return (
    <div className="ticket" aria-live="polite">
      <p className="ticket-title">Senha <strong>{visit.ticket}</strong></p>
      <p><strong>{statusLabels[visit.status]}</strong>{visit.status !== "IN_CARE" && `, há ${formatWait(visit.arrivedAt, now)} no Hospital`}</p>
      {visit.peopleAhead !== null && (
        <p>
          {visit.peopleAhead === 0 ? "Você é a próxima pessoa. Fique perto do painel."
            : visit.peopleAhead === 1 ? "Há 1 pessoa antes de você." : `Há ${visit.peopleAhead} pessoas antes de você.`}
        </p>
      )}
      {visit.status === "IN_TRIAGE" && <p>Vá para a triagem, sala {visit.room}.</p>}
      {visit.status === "IN_CARE" && <p>{visit.doctorName && `Com ${visit.doctorName}. `}Consultório, sala {visit.room}.</p>}
      {visit.risk && <p><RiskBadge risk={visit.risk} /> {riskLabels[visit.risk].meaning}</p>}
      {visit.peopleAhead !== null && <p className="hint">Casos mais graves passam na frente, então a posição pode mudar. Se piorar, avise a recepção.</p>}
    </div>
  );
}

function History({ refreshKey }: { refreshKey: string }) {
  const [history, setHistory] = useState<VisitHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    listMyVisits().then((result) => current && setHistory(result), (failure) => current && setError(messageOf(failure)));
    return () => {
      current = false;
    };
  }, [refreshKey]);
  return (
    <section aria-labelledby="history" className="queue">
      <h2 id="history">Consultas anteriores</h2>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!history && !error && <p role="status" className="loading">Carregando…</p>}
      {history && !history.unlocked && (
        <p>Para ver diagnósticos e receitas, confirme o seu e-mail com a enfermagem ou com o médico no próximo atendimento. Isso impede que outra pessoa veja os seus dados.</p>
      )}
      {history?.unlocked && history.visits.length === 0 && <p>Diagnósticos e receitas aparecem aqui depois que o atendimento é encerrado.</p>}
      {history && history.visits.length > 0 && <PastVisits visits={history.visits} />}
    </section>
  );
}
