import assert from "node:assert/strict";
import { test } from "node:test";
import type { AdminOverview, CareVisit, CurrentVisit, MedicalQueue, NursingQueue, Patient, StaffMember, Visit } from "../src/lib/types";
import { createSeed, emailOf } from "./seed.ts";
import { handle, type Db } from "./server.ts";

const NOW = new Date(2026, 5, 10, 14, 0).getTime();
const MINUTE = 60_000;

function open() {
  let db: Db = createSeed(NOW);
  const call = <T = unknown>(who: string, path: string, body?: object, at = NOW) => {
    const account = db.accounts.find((item) => item.email === emailOf(who));
    const reply = handle(db, account ? { accountId: account.id, stage: "COMPLETE" } : null, path, body as Record<string, unknown>, at);
    db = reply.db;
    return { ...reply, body: reply.body as T };
  };
  return { call, db: () => db };
}

test("a fila médica ordena por gravidade e não identifica quem espera", () => {
  const { call } = open();
  const { waiting, mine, inCare } = call<MedicalQueue>("otavio", "/medical/queue").body;
  assert.deepEqual(waiting.map((item) => item.risk), ["ORANGE", "YELLOW", "GREEN"]);
  assert.ok(waiting.every((item) => !("patientName" in item)));
  assert.equal(mine[0]!.patientName, "Marcos Vieira");
  assert.ok(!("patientName" in inCare[0]!));
});

test("antes da triagem, 80 anos vem antes de criança, que vem antes dos demais; emergência passa todos", () => {
  const { call } = open();
  const names = () => call<NursingQueue>("enfermagem", "/nursing/queue").body.waitingTriage.map((item) => item.patientName.split(" ")[0]);
  assert.deepEqual(names(), ["Antônia", "Miguel", "Rafael"]);
  const rafael = call<Visit[]>("recepcao", "/reception/visits").body.find((item) => item.patientName.startsWith("Rafael"))!;
  assert.equal(call("recepcao", `/reception/visits/${rafael.id}/emergency`, {}).status, 204);
  assert.deepEqual(names(), ["Rafael", "Antônia", "Miguel"]);
});

test("outro médico só entra em emergência, com aviso, e perde o acesso ao fim do prazo", () => {
  const { call } = open();
  const id = call<MedicalQueue>("otavio", "/medical/queue").body.inCare[0]!.id;
  assert.equal(call("otavio", `/medical/visits/${id}`).status, 403);
  assert.equal(call("otavio", `/medical/visits/${id}/emergency-access`, { justification: "Paciente piorou e a médica saiu" }).status, 204);
  assert.equal(call<CareVisit>("otavio", `/medical/visits/${id}`).body.access, "EMERGENCY");
  assert.equal(call("otavio", `/medical/visits/${id}/discharge`, { outcome: "HOME", summary: "x" }).status, 403);
  assert.equal(call<unknown[]>("helena", "/medical/alerts").body.length, 1);
  assert.equal(call("otavio", `/medical/visits/${id}`, undefined, NOW + 61 * MINUTE).status, 403);
});

test("transferir tira o acesso na hora e avisa o outro médico", () => {
  const { call, db } = open();
  const id = call<MedicalQueue>("otavio", "/medical/queue").body.mine[0]!.id;
  const helena = db().accounts.find((item) => item.email === emailOf("helena"))!.id;
  assert.equal(call("otavio", `/medical/visits/${id}/transfer`, { doctorId: helena, reason: "Retorno" }).status, 204);
  assert.equal(call("otavio", `/medical/visits/${id}`).status, 403);
  assert.equal(call("helena", `/medical/visits/${id}`).status, 200);
});

test("um pedido recusado não muda nada", () => {
  const { call, db } = open();
  const before = JSON.stringify(db());
  const visit = db().visits.find((item) => item.status === "WAITING_TRIAGE")!;
  assert.equal(call("recepcao", `/reception/patients/${visit.patientId}/arrival`, { pregnant: false, emergency: false }).status, 409);
  assert.equal(JSON.stringify(db()), before);
});

test("cada perfil só alcança a própria área", () => {
  const { call } = open();
  for (const [who, path] of [["recepcao", "/nursing/queue"], ["enfermagem", "/medical/queue"], ["carlos", "/reception/visits"], ["otavio", "/admin/audit"]]) {
    assert.equal(call(who!, path!).status, 403);
  }
  assert.equal(call("ninguem", "/medical/queue").status, 401);
});

test("o paciente só vê cor e histórico depois da confirmação presencial", () => {
  const { call, db } = open();
  assert.equal(call<{ unlocked: boolean; visits: unknown[] }>("carlos", "/patient/visits").body.visits.length, 1);
  assert.equal(call<CurrentVisit>("carlos", "/patient/current").body.risk, "YELLOW");
  assert.equal(call<{ unlocked: boolean }>("livia", "/patient/visits").body.unlocked, false);
  assert.equal(call<CurrentVisit>("livia", "/patient/current").body.risk, null);
  const livia = db().visits.find((item) => item.risk === "ORANGE")!.id;
  call("enfermagem", `/nursing/visits/${livia}/confirm-portal`, {});
  assert.equal(call<CurrentVisit>("livia", "/patient/current").body.risk, "ORANGE");
});

test("o link de acesso é único e o anterior deixa de valer", () => {
  const { call, db } = open();
  const id = db().patients.find((item) => item.fullName.startsWith("Beatriz"))!.id;
  assert.equal(call("recepcao", `/reception/patients/${id}/access`, { email: "bia@hospital.test" }).status, 204);
  assert.equal(call("recepcao", `/reception/patients/${id}/access`, {}).status, 429);
  assert.equal(call("recepcao", `/reception/patients/${id}/access/email`, { email: "beatriz@hospital.test" }).status, 204);
  const [first, second] = db().mails.slice(-2).map((mail) => ({ token: mail.token, password: "frase de teste longa" }));
  assert.equal(call("ninguem", "/auth/activate", first).status, 400);
  assert.equal(call("ninguem", "/auth/activate", second).status, 204);
  assert.equal(call<Patient>("recepcao", `/reception/patients/${id}`).body.accessActivated, true);
  assert.ok(!JSON.stringify(db()).includes("frase de teste longa"), "a senha digitada nunca é guardada");
});

test("a auditoria não mostra nome de paciente", () => {
  const { call, db } = open();
  const text = JSON.stringify(call("administracao", "/admin/audit?page=0").body) + JSON.stringify(call("administracao", "/admin/audit?page=1").body);
  assert.ok(text.includes("Paula Menezes"));
  db().patients.forEach((patient) => assert.ok(!text.includes(patient.fullName)));
});

test("só a versão atual de uma prescrição pode ser aplicada", () => {
  const { call, db } = open();
  const prescription = db().items.findLast((item) => item.kind === "PRESCRIPTION")!;
  const path = (area: string) => `/${area}/visits/${prescription.visitId}/entries`;
  assert.equal(call("helena", path("medical"), { kind: "PRESCRIPTION", content: "Meia dose", correctsId: prescription.id, prescriptionId: null }).status, 200);
  assert.equal(call("enfermagem", path("nursing"), { kind: "MEDICATION_GIVEN", content: "ok", correctsId: null, prescriptionId: prescription.id }).status, 409);
});

test("a administração modifica e remove, mas não quem está com paciente nem a si mesma", () => {
  const { call, db } = open();
  const staff = () => call<StaffMember[]>("administracao", "/admin/staff").body;
  const find = (name: string) => staff().find((item) => item.fullName.includes(name))!;
  const update = (member: StaffMember, change: Partial<StaffMember>) => call("administracao", `/admin/staff/${member.id}`,
    { fullName: member.fullName, email: member.email, role: member.role, previousName: member.fullName, previousEmail: member.email, previousRole: member.role, ...change }).status;

  const [paula, helena, marina] = [find("Paula"), find("Helena"), find("Marina")];
  assert.equal(update(paula, { fullName: "Paula Nova", role: "RECEPTION" }), 204);
  assert.equal(find("Paula Nova").role, "RECEPTION");
  assert.equal(update(paula, { role: "ADMIN" }), 409, "formulário antigo");
  assert.equal(update(helena, { role: "NURSE" }), 409);
  assert.equal(call("administracao", `/admin/staff/${helena.id}/remove`, {}).status, 409);
  assert.equal(update(marina, { role: "NURSE" }), 409);
  assert.equal(call("administracao", `/admin/staff/${marina.id}/remove`, {}).status, 409);

  assert.equal(call("administracao", `/admin/staff/${paula.id}/remove`, {}).status, 204);
  assert.ok(!staff().some((item) => item.id === paula.id));
  assert.equal(call("ninguem", "/auth/login", { email: paula.email, password: "x" }).status, 400);
  const sergio = db().visits.find((item) => item.risk === "GREEN" && item.status === "WAITING_DOCTOR")!.id;
  call("otavio", `/medical/visits/${sergio}/claim`, { room: 1 });
  assert.ok(call<CareVisit>("otavio", `/medical/visits/${sergio}`).body.timeline.some((item) => item.author === "Paula Nova"));
});

test("a visão geral traz só totais", () => {
  const { call, db } = open();
  const overview = call<AdminOverview>("administracao", "/admin/overview").body;
  assert.deepEqual(overview.queue, { waitingTriage: 3, inTriage: 0, waitingDoctor: 3, inCare: 2, overdue: 1 });
  assert.deepEqual(overview.doctors.map((item) => item.patients), [1, 1]);
  db().patients.forEach((patient) => assert.ok(!JSON.stringify(overview).includes(patient.fullName)));
});

test("encerrar o acesso errado tira a pessoa, e a conta nova recomeça bloqueada", () => {
  const { call, db } = open();
  assert.equal(call("livia", "/patient/accesses").status, 403);
  const carlos = db().patients.find((item) => item.fullName.startsWith("Carlos"))!.id;
  assert.equal(call("recepcao", `/reception/patients/${carlos}/access/revoke`, {}).status, 204);
  assert.equal(call("carlos", "/patient/current").status, 401);
  assert.equal(call("recepcao", `/reception/patients/${carlos}/access`, { email: "novo@hospital.test" }).status, 204);
  call("ninguem", "/auth/activate", { token: db().mails.at(-1)!.token, password: "frase de teste longa" });
  assert.equal(call<{ unlocked: boolean }>("novo", "/patient/visits").body.unlocked, false);
});
