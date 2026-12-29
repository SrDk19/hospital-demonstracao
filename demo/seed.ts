import type { Risk, Role } from "../src/lib/types";
import { handle, newId, type Account, type Db } from "./server.ts";

const MINUTE = 60_000;

export const team: { key: string; name: string; role: Role }[] = [
  { key: "recepcao", name: "Bruno Castro", role: "RECEPTION" },
  { key: "enfermagem", name: "Paula Menezes", role: "NURSE" },
  { key: "otavio", name: "Dr. Otávio Lima", role: "DOCTOR" },
  { key: "helena", name: "Dra. Helena Prado", role: "DOCTOR" },
  { key: "administracao", name: "Marina Duarte", role: "ADMIN" },
];
export const emailOf = (key: string) => `${key}@hospital.test`;

/** Monta um plantão em andamento usando as próprias regras do servidor, com horários no passado. */
export function createSeed(now: number): Db {
  const accounts = team.map(({ key, name, role }): Account =>
    ({ id: newId(), name, email: emailOf(key), role, active: true, mustChangePassword: false, hasTotp: true }));
  let db: Db = { accounts, patients: [], visits: [], items: [], audits: [], alerts: [], calls: [], mails: [], emergencies: [] };

  function as<T = { id: string }>(who: string, minutesAgo: number, path: string, body?: object): T {
    const account = accounts.find((item) => item.email === emailOf(who))!;
    const reply = handle(db, { accountId: account.id, stage: "COMPLETE" }, path, body as Record<string, unknown>, now - minutesAgo * MINUTE);
    if (reply.status >= 400) throw new Error(`${path}: ${JSON.stringify(reply.body)}`);
    db = reply.db;
    return reply.body as T;
  }
  const register = (fullName: string, birthDate: string, disability = false) =>
    as("recepcao", 600, "/reception/patients", { fullName, birthDate, disability, cpf: "", susCard: "", phone: "", version: 0 }).id;
  const arrive = (patient: string, ago: number, extra: { pregnant?: boolean; emergency?: boolean } = {}) =>
    as("recepcao", ago, `/reception/patients/${patient}/arrival`, { pregnant: false, emergency: false, ...extra }).id;
  const triage = (visit: string, ago: number, risk: Risk, complaint: string, vitals: object) => {
    as("enfermagem", ago, `/nursing/visits/${visit}/call`, { room: 1 });
    as("enfermagem", ago - 3, `/nursing/visits/${visit}/classify`, { risk, previousRisk: null, complaint, ...vitals });
  };
  const write = (who: string, visit: string, ago: number, kind: string, content: string, prescriptionId: string | null = null) =>
    as(who, ago, `/${who === "enfermagem" ? "nursing" : "medical"}/visits/${visit}/entries`, { kind, content, correctsId: null, prescriptionId }).id;
  const giveAccess = (patient: string, email: string, ago: number) => {
    as("recepcao", ago, `/reception/patients/${patient}/access`, { email });
    const { token } = db.mails.at(-1)!;
    db = handle(db, null, "/auth/activate", { token, password: "demonstracao-local" }, now - (ago - 5) * MINUTE).db;
  };

  const carlos = register("Carlos Teixeira", "1990-03-04");
  const conceicao = register("Conceição Araújo", "1958-07-21");
  const sergio = register("Sérgio Moura", "1979-11-12");
  const livia = register("Lívia Prado", "1995-03-04");
  const marcos = register("Marcos Vieira", "1968-05-30");
  const rafael = register("Rafael Antunes", "1986-09-18");
  const antonia = register("Antônia Ribeiro do Nascimento", "1940-02-10");
  const miguel = register("Miguel Sales", `${new Date(now).getFullYear() - 6}-01-01`);
  register("Beatriz Nogueira", "1972-08-25", true);
  giveAccess(carlos, emailOf("carlos"), 590);
  giveAccess(livia, emailOf("livia"), 580);

  // Consulta anterior do Carlos, já encerrada; a senha volta a contar no atendimento de hoje
  const past = arrive(carlos, 560);
  triage(past, 550, "GREEN", "Dor de garganta há dois dias", { temperature: 37.9, pain: 4 });
  as("helena", 520, `/medical/visits/${past}/claim`, { room: 5 });
  as("helena", 519, `/medical/visits/${past}/confirm-portal`, {});
  write("helena", past, 512, "DIAGNOSIS", "Faringite viral");
  write("helena", past, 511, "PRESCRIPTION", "Analgésico se houver dor, até 3 vezes ao dia. Hidratação.");
  as("helena", 505, `/medical/visits/${past}/discharge`, { outcome: "HOME", summary: "Repouso e retorno se a febre passar de 48 horas." });
  db.visits.forEach((visit) => { visit.day = "2000-01-01"; visit.arrivedAt -= 21 * 24 * 60 * MINUTE; });
  db.calls = [];

  const visits = {
    conceicao: arrive(conceicao, 95), marcos: arrive(marcos, 80), sergio: arrive(sergio, 62), carlos: arrive(carlos, 48),
    livia: arrive(livia, 24, { pregnant: true }), rafael: arrive(rafael, 17), antonia: arrive(antonia, 9), miguel: arrive(miguel, 6),
  };
  triage(visits.conceicao, 88, "YELLOW", "Falta de ar leve ao subir escadas", { systolic: 150, diastolic: 95, heartRate: 96, oxygenSaturation: 94, pain: 2 });
  triage(visits.marcos, 72, "YELLOW", "Dor abdominal desde a madrugada", { systolic: 135, diastolic: 85, heartRate: 88, temperature: 37.6, pain: 6 });
  triage(visits.sergio, 55, "GREEN", "Torção no tornozelo", { heartRate: 78, pain: 5 });
  triage(visits.carlos, 38, "YELLOW", "Febre e dor no corpo", { temperature: 38.6, heartRate: 98, pain: 5 });
  triage(visits.livia, 7, "ORANGE", "Dor de cabeça forte e visão turva", { systolic: 160, diastolic: 100, heartRate: 92, pain: 7 });

  as("helena", 70, `/medical/visits/${visits.conceicao}/claim`, { room: 5 });
  write("helena", visits.conceicao, 62, "DIAGNOSIS", "Crise hipertensiva em investigação");
  const prescription = write("helena", visits.conceicao, 60, "PRESCRIPTION", "Anti-hipertensivo por via oral, dose única. Reavaliar pressão em 1 hora.");
  write("enfermagem", visits.conceicao, 50, "MEDICATION_GIVEN", "Administrado por via oral, sem reação.", prescription);
  as("helena", 58, `/medical/visits/${visits.marcos}/claim`, { room: 5 });
  write("helena", visits.marcos, 45, "MEDICAL_NOTE", "Abdome doloroso à palpação. Solicitada avaliação de outro médico.");
  as("helena", 30, `/medical/visits/${visits.marcos}/transfer`, {
    doctorId: accounts.find((item) => item.email === emailOf("otavio"))!.id, reason: "Avaliação cirúrgica, conforme combinado por telefone.",
  });
  return db;
}
