"use client";

import Link from "next/link";
import { getAdminOverview } from "@/lib/api";
import { teamLabels } from "@/lib/labels";
import { useLive } from "@/lib/use-live";

const people = (count: number) => (count === 1 ? "1 paciente" : `${count} pacientes`);

/** Só totais: a administração não vê quem são os pacientes. */
export function AdminOverview() {
  const { data, error } = useLive("queue", getAdminOverview);
  return (
    <>
      <h1>Visão geral</h1>
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      {!data && !error && <p role="status" className="loading">Carregando…</p>}
      {data && (
        <>
          <section aria-labelledby="queue-now" className="queue">
            <h2 id="queue-now">Fila de agora</h2>
            <dl className="figures">
              <Figure label="Aguardam triagem" value={data.queue.waitingTriage} />
              <Figure label="Em triagem" value={data.queue.inTriage} />
              <Figure label="Aguardam médico" value={data.queue.waitingDoctor} />
              <Figure label="Em atendimento" value={data.queue.inCare} />
              <Figure label="Acima do tempo limite" value={data.queue.overdue} late={data.queue.overdue > 0} />
            </dl>
          </section>
          <div className="halves">
            <section aria-labelledby="team" className="queue">
              <h2 id="team">Equipe</h2>
              <ul className="rows">
                {data.staff.map((total) => (
                  <li key={total.role}>
                    <div className="row-main">
                      <strong>{teamLabels[total.role]}</strong>
                      <span>{[
                        total.pending > 0 && `${total.pending} sem o 1º acesso`,
                        total.inactive > 0 && (total.inactive === 1 ? "1 desativada" : `${total.inactive} desativadas`),
                      ].filter(Boolean).join(", ")}</span>
                    </div>
                    <span className="count">{total.active}<span className="sr-only"> com acesso</span></span>
                  </li>
                ))}
              </ul>
              <Link href="/painel/equipe" className="button button-quiet">Gerenciar equipe</Link>
            </section>
            <section aria-labelledby="doctors" className="queue">
              <h2 id="doctors">Pacientes por médico</h2>
              {data.doctors.length === 0 ? <p>Nenhum médico ativo.</p> : (
                <ul className="rows">
                  {data.doctors.map((doctor) => (
                    <li key={doctor.id}>
                      <div className="row-main">
                        <strong>{doctor.name}</strong>
                        {!doctor.active && <span className="late">Conta desativada: outro médico precisa assumir</span>}
                      </div>
                      <span>{doctor.patients === 0 ? "Livre" : people(doctor.patients)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Figure({ label, value, late = false }: { label: string; value: number; late?: boolean }) {
  return <div data-late={late || undefined}><dt>{label}</dt><dd>{value}</dd></div>;
}
