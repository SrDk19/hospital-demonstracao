import { outcomeLabels } from "@/lib/labels";
import type { PastVisit } from "@/lib/types";

const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });

/** Consultas encerradas, iguais para o paciente e para o médico que o atende. */
export function PastVisits({ visits }: { visits: PastVisit[] }) {
  return (
    <ol className="timeline">
      {visits.map((visit) => (
        <li key={visit.id}>
          <p><strong><time dateTime={visit.arrivedAt}>{day.format(new Date(visit.arrivedAt))}</time></strong></p>
          <p className="hint">{visit.doctorName}. {outcomeLabels[visit.outcome]}.</p>
          <TextList title="Diagnóstico" items={visit.diagnoses} />
          <TextList title="Receita" items={visit.prescriptions} />
          <TextList title="Resumo e orientações" items={[visit.guidance]} />
        </li>
      ))}
    </ol>
  );
}

function TextList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="past-item">
      <p><strong>{title}</strong></p>
      {items.map((item, index) => <p key={index} className="prose">{item}</p>)}
    </div>
  );
}
