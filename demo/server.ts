import type {
  AdminOverview, AuditEntry, CareVisit, CurrentVisit, DataAccess, DoctorAlert, EntryInput, EntryKind, LoginStage, MedicalQueue, NursingQueue, Outcome, PanelCall,
  PastVisit, Patient, PatientInput, PatientSummary, Priority, QueueItem, Risk, Role, Session, StaffMember, StaffRole, TimelineItem,
  TriageVisit, Visit, VisitStatus, Vitals,
} from "../src/lib/types";

/** Servidor simulado da demonstração: repete as regras do back-end em Java, sem rede e sem banco. */

export type Account = {
  id: string; name: string; email: string; role: Role; active: boolean;
  /** Falta criar a própria senha ou, na equipe, configurar o segundo fator. */
  mustChangePassword: boolean; hasTotp: boolean;
  /** Saiu da equipe: some da lista, mas o histórico mantém o nome. */
  removed?: boolean;
};
export type PatientRow = PatientInput & { id: string; accountId: string | null; portalConfirmed: boolean };
export type VisitRow = {
  id: string; patientId: string; number: number; day: string; status: VisitStatus | "DISCHARGED" | "LEFT";
  priority: Priority; pregnant: boolean; emergency: boolean; arrivedAt: number;
  risk: Risk | null; classifiedAt: number | null; triageStartedAt: number | null; absentUntil: number | null;
  triageRoom: number | null; doctorId: string | null; room: number | null; outcome: Outcome | null;
};
type Item = Omit<TimelineItem, "at" | "author" | "authorRole" | "relatedName"> & { visitId: string; at: number; relatedId: string | null };
type Audit = { id: string; at: number; action: string; actorId: string | null; targetId: string | null };
type Alert = { id: string; to: string; from: string; kind: DoctorAlert["kind"]; ticket: string; text: string; at: number };
type Call = { id: string; number: number; destination: PanelCall["destination"]; room: number; at: number };
export type Mail = { id: string; accountId: string; to: string; token: string; at: number; open: boolean };

export type Db = {
  accounts: Account[]; patients: PatientRow[]; visits: VisitRow[]; items: Item[]; audits: Audit[]; alerts: Alert[]; calls: Call[];
  mails: Mail[]; emergencies: { visitId: string; doctorId: string; until: number }[];
};
export type DemoSession = { accountId: string; stage: LoginStage | "COMPLETE" } | null;
export type LiveEvent = "queue" | "call";
export type Reply = { status: number; body?: unknown; db: Db; session: DemoSession; events: LiveEvent[] };

class Failure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const riskOrder: (Risk | null)[] = ["RED", "ORANGE", "YELLOW", "GREEN", "BLUE", null];
const riskLimit: Record<Risk, number> = { RED: 0, ORANGE: 10, YELLOW: 60, GREEN: 120, BLUE: 240 };
const priorityOrder: Priority[] = ["EIGHTY_PLUS", "PRIORITY", "NONE"];
const statusOrder: VisitRow["status"][] = ["WAITING_TRIAGE", "IN_TRIAGE", "WAITING_DOCTOR", "IN_CARE"];
const doctorKinds: EntryKind[] = ["MEDICAL_NOTE", "DIAGNOSIS", "PRESCRIPTION"];
const nurseKinds: EntryKind[] = ["NURSING_CARE", "MEDICATION_GIVEN", "NURSING_PRESCRIPTION"];
const visibleToPatient = ["PATIENT_VIEWED", "PATIENT_UPDATED", "VISIT_VIEWED", "EMERGENCY_ACCESS"];
const AUDIT_PAGE = 50;

export function newId(): string {
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
export function localDay(at: number): string {
  const date = new Date(at);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
export function priorityOf(birthDate: string, disability: boolean, pregnant: boolean, today: string): Priority {
  const age = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
  if (age >= 80) return "EIGHTY_PLUS";
  return age >= 60 || age < 12 || disability || pregnant ? "PRIORITY" : "NONE";
}
const ticketOf = (visit: { number: number }) => String(visit.number).padStart(3, "0");
const iso = (at: number) => new Date(at).toISOString();
const digits = (value: string | null) => (value ?? "").replace(/\D/g, "") || null;
const searchable = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function validCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || new Set(cpf).size === 1) return false;
  const check = (length: number) => ([...cpf.slice(0, length)].reduce((sum, digit, i) => sum + Number(digit) * (length + 1 - i), 0) * 10) % 11 % 10;
  return check(9) === Number(cpf[9]) && check(10) === Number(cpf[10]);
}
const validSusCard = (card: string) =>
  /^[12789]\d{14}$/.test(card) && [...card].reduce((sum, digit, i) => sum + Number(digit) * (15 - i), 0) % 11 === 0;

type Body = Record<string, unknown>;

/** Cada pedido trabalha numa cópia: se uma regra recusar, nada muda, como numa transação. */
export function handle(current: Db, session: DemoSession, path: string, body: Body | undefined, now = Date.now()): Reply {
  const request = new Request(structuredClone(current), session, now);
  try {
    const result = request.run(path, body);
    return { status: result === undefined ? 204 : 200, body: result, db: request.db, session: request.session, events: [...request.events] };
  } catch (failure) {
    if (!(failure instanceof Failure)) throw failure;
    return { status: failure.status, body: { detail: failure.message }, db: current, session: failure.status === 401 ? null : session, events: [] };
  }
}

class Request {
  readonly events = new Set<LiveEvent>();
  readonly db: Db;
  session: DemoSession;
  private readonly now: number;

  constructor(db: Db, session: DemoSession, now: number) {
    this.db = db;
    this.session = session;
    this.now = now;
  }

  run(path: string, body: Body | undefined): unknown {
    const url = new URL(path, "http://demo");
    const [area, ...rest] = url.pathname.split("/").filter(Boolean);
    if (area === "auth") return this.auth(rest[0]!, rest[1], body ?? {});
    if (area === "panel") return this.calls();
    const actor = this.actor();
    const roles: Record<string, Role> = { admin: "ADMIN", reception: "RECEPTION", nursing: "NURSE", medical: "DOCTOR", patient: "PATIENT" };
    if (actor.role !== roles[area!]) throw new Failure(403, "Você não tem permissão para esta ação.");
    switch (area) {
      case "admin": return this.admin(actor, rest, body, url.searchParams);
      case "reception": return this.reception(rest, body);
      case "nursing": return this.nursing(actor, rest, body);
      case "medical": return this.medical(actor, rest, body);
      default: return this.patient(actor, rest[0]!);
    }
  }

  // Acesso

  private actor(): Account {
    const account = this.db.accounts.find((item) => item.id === this.session?.accountId);
    if (!account?.active || this.session?.stage !== "COMPLETE") throw new Failure(401, "Sua sessão terminou. Entre novamente.");
    return account;
  }

  private auth(action: string, step: string | undefined, body: Body): unknown {
    if (action === "login") {
      const email = String(body.email).trim().toLowerCase();
      const account = this.db.accounts.find((item) => item.email === email && item.active);
      if (!account || (account.role === "PATIENT" && account.mustChangePassword)) throw new Failure(400, "E-mail ou senha incorretos.");
      return this.advance(account, false);
    }
    if (action === "activate") return this.activate(String(body.token), String(body.password));
    if (action === "logout") {
      this.session = null;
      return undefined;
    }
    const account = this.db.accounts.find((item) => item.id === this.session?.accountId && item.active);
    if (action === "session") return this.describe(account);
    if (!account || !this.session) throw new Failure(401, "Sua sessão terminou. Entre novamente.");
    if (action === "password") {
      checkPassword(String(body.newPassword));
      if (body.newPassword === body.currentPassword) throw new Failure(400, "A nova senha precisa ser diferente da atual.");
      account.mustChangePassword = false;
      this.db.mails.forEach((mail) => { if (mail.accountId === account.id) mail.open = false; });
      this.audit("PASSWORD_CHANGED", account.id, account.id);
      return this.session.stage === "COMPLETE" ? this.describe(account) : this.advance(account, false);
    }
    if (step === "setup") return { secret: "DEMONSTRACAOHOSPITAL", uri: "otpauth://totp/Hospital:demonstracao?secret=DEMONSTRACAOHOSPITAL&issuer=Hospital" };
    if (!/^\d{6}$/.test(String(body.code).replace(/\s/g, ""))) throw new Failure(400, "Digite os 6 números do código.");
    if (step === "confirm") {
      account.hasTotp = true;
      this.audit("TOTP_ENROLLED", account.id, account.id);
    }
    return this.advance(account, true);
  }

  private advance(account: Account, secondFactor: boolean): Session {
    const stage = account.mustChangePassword ? "PASSWORD_CHANGE"
      : account.role === "PATIENT" || secondFactor ? "COMPLETE" : account.hasTotp ? "TOTP" : "TOTP_SETUP";
    this.session = { accountId: account.id, stage };
    if (stage === "COMPLETE") this.audit("LOGIN_SUCCEEDED", null, account.id);
    return this.describe(account);
  }

  private describe(account: Account | undefined): Session {
    if (!account || !this.session) return { stage: "ANONYMOUS", id: null, name: null, role: null };
    return { stage: this.session.stage, id: account.id, name: account.name, role: account.role };
  }

  private activate(token: string, password: string): undefined {
    const mail = this.db.mails.find((item) => item.token === token && item.open && this.now - item.at < 48 * HOUR);
    if (!mail) throw new Failure(400, "Este link não vale mais. Peça outro na recepção.");
    checkPassword(password);
    this.db.accounts.find((item) => item.id === mail.accountId)!.mustChangePassword = false;
    mail.open = false;
    this.audit("PATIENT_ACCESS_ACTIVATED", mail.accountId, mail.accountId);
    // Quem abre o link é o paciente, em geral em outro aparelho: o perfil usado antes nesta aba sai
    this.session = null;
  }

  // Administração

  private admin(actor: Account, [area, id, action]: string[], body: Body | undefined, query: URLSearchParams): unknown {
    if (area === "audit") return this.auditPage(query);
    if (area === "overview") return this.overview();
    if (!id && !body) {
      return this.db.accounts.filter((item) => item.role !== "PATIENT" && !item.removed).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
        .map((item): StaffMember => ({
          id: item.id, fullName: item.name, email: item.email, role: item.role as StaffRole, active: item.active,
          pendingFirstAccess: item.mustChangePassword,
        }));
    }
    const temporaryPassword = newId().slice(0, 18);
    if (!id) {
      const account = this.newAccount(required(body?.fullName, "Informe o nome."), body?.email, body?.role as Role);
      this.audit("STAFF_CREATED", account.id);
      return { id: account.id, temporaryPassword };
    }
    const account = this.db.accounts.find((item) => item.id === id && item.role !== "PATIENT" && !item.removed);
    if (!account) throw new Failure(404, "Conta não encontrada.");
    if (!action) return this.updateStaff(actor, account, body!);
    if (action === "activate") {
      account.active = true;
      this.audit("STAFF_ACTIVATED", id);
      return undefined;
    }
    if (id === actor.id) throw new Failure(409, "Peça a outro administrador para alterar o seu acesso.");
    if (action === "remove") {
      this.requireNoPatients(account);
      Object.assign(account, { active: false, removed: true, hasTotp: false });
      this.audit("STAFF_REMOVED", id);
      return undefined;
    }
    if (action === "deactivate") {
      account.active = false;
      this.audit("STAFF_DEACTIVATED", id);
      return undefined;
    }
    account.mustChangePassword = true;
    account.hasTotp = false;
    this.audit("ACCESS_RESET", id);
    return { id, temporaryPassword };
  }

  private updateStaff(actor: Account, account: Account, body: Body): undefined {
    const name = required(body.fullName, "Informe o nome.");
    const role = body.role as Role;
    if (role === "PATIENT") throw new Failure(400, "Pacientes são cadastrados pela recepção.");
    if (account.role !== body.previousRole || account.name !== body.previousName || account.email !== body.previousEmail) {
      throw new Failure(409, "Outra pessoa alterou esta conta. Recarregue a página.");
    }
    const email = this.freeEmail(body.email, account.id);
    const [renamed, newEmail, newRole] = [name !== account.name, email !== account.email, role !== account.role];
    if (account.id === actor.id && (newEmail || newRole)) throw new Failure(409, "Peça a outro administrador para alterar o seu acesso.");
    if (newRole) this.requireNoPatients(account);
    Object.assign(account, { name, email, role });
    if (renamed || newEmail) this.audit("STAFF_UPDATED", account.id);
    if (newRole) this.audit("STAFF_ROLE_CHANGED", account.id);
  }

  private patientsWith = (doctor: Account) => this.open("IN_CARE").filter((visit) => visit.doctorId === doctor.id).length;

  private requireNoPatients(account: Account): void {
    const patients = this.patientsWith(account);
    if (patients === 0) return;
    throw new Failure(409, `Este médico tem ${patients === 1 ? "1 paciente" : `${patients} pacientes`} em atendimento. Antes, outro médico precisa assumir.`);
  }

  /** Só totais, sem nada que identifique um paciente. */
  private overview(): AdminOverview {
    const staff = this.db.accounts.filter((item) => item.role !== "PATIENT" && !item.removed);
    const roles: StaffRole[] = ["ADMIN", "RECEPTION", "NURSE", "DOCTOR"];
    return {
      staff: roles.map((role) => {
        const group = staff.filter((item) => item.role === role);
        return {
          role, active: group.filter((item) => item.active && !item.mustChangePassword).length,
          pending: group.filter((item) => item.active && item.mustChangePassword).length, inactive: group.filter((item) => !item.active).length,
        };
      }),
      queue: {
        waitingTriage: this.open("WAITING_TRIAGE").length, inTriage: this.open("IN_TRIAGE").length, waitingDoctor: this.open("WAITING_DOCTOR").length,
        inCare: this.open("IN_CARE").length, overdue: this.open().filter((visit) => this.overdue(visit)).length,
      },
      doctors: staff.filter((item) => item.role === "DOCTOR" && (item.active || this.patientsWith(item) > 0))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
        .map((item) => ({ id: item.id, name: item.name, active: item.active, patients: this.patientsWith(item) })),
    };
  }

  /** O nome do paciente nunca chega à administração. */
  private auditPage(query: URLSearchParams) {
    const page = Number(query.get("page"));
    const staff = (id: string | null) => this.db.accounts.find((item) => item.id === id && item.role !== "PATIENT")?.name ?? null;
    const actor = searchable(query.get("actor") ?? "");
    const found = this.db.audits.filter((item) =>
      (!query.get("action") || item.action === query.get("action")) &&
      (!query.get("target") || item.targetId === query.get("target")) &&
      (!query.get("from") || localDay(item.at) >= query.get("from")!) &&
      (!query.get("to") || localDay(item.at) <= query.get("to")!) &&
      (!actor || searchable(staff(item.actorId) ?? "").includes(actor))).sort((a, b) => b.at - a.at);
    return {
      entries: found.slice(page * AUDIT_PAGE, (page + 1) * AUDIT_PAGE).map((item): AuditEntry => ({
        id: item.id, occurredAt: iso(item.at), action: item.action, actorName: staff(item.actorId),
        actorRole: this.db.accounts.find((account) => account.id === item.actorId)?.role ?? null,
        targetId: item.targetId, targetName: staff(item.targetId), ipAddress: null,
      })),
      hasNext: found.length > (page + 1) * AUDIT_PAGE,
    };
  }

  // Recepção

  private reception([area, id, action, detail]: string[], body: Body | undefined): unknown {
    if (area === "visits") {
      if (!id) {
        return this.open().sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status) || this.beforeTriage(a, b))
          .map((visit) => this.visitView(visit));
      }
      const visit = this.db.visits.find((item) => item.id === id);
      const allowed = action === "emergency" ? ["WAITING_TRIAGE"] : ["WAITING_TRIAGE", "WAITING_DOCTOR"];
      if (!visit) throw new Failure(404, "Atendimento não encontrado.");
      if (!allowed.includes(visit.status)) throw new Failure(409, "Este paciente já saiu desta etapa. Atualize a lista.");
      if (action === "emergency") visit.emergency = true;
      else visit.status = "LEFT";
      this.changed(action === "emergency" ? "EMERGENCY_FLAGGED" : "VISIT_CANCELLED", visit);
      return undefined;
    }
    if (id === "search") return this.search(String(body?.query ?? ""));
    if (!id) {
      const patient: PatientRow = { ...this.patientData(body!, null), id: newId(), version: 0, accountId: null, portalConfirmed: false };
      this.db.patients.push(patient);
      this.audit("PATIENT_REGISTERED", patient.id);
      return this.patientView(patient);
    }
    const patient = this.db.patients.find((item) => item.id === id);
    if (!patient) throw new Failure(404, "Paciente não encontrado.");
    if (action === "arrival") return this.arrival(patient, body!.pregnant === true, body!.emergency === true);
    if (action === "access" && detail === "revoke") return this.revokeAccess(patient);
    if (action === "access") return detail ? this.changeEmail(patient, body!.email) : this.issueAccess(patient, body!.email);
    if (body) return this.updatePatient(patient, body);
    this.audit("PATIENT_VIEWED", id);
    return this.patientView(patient);
  }

  private search(query: string): PatientSummary[] {
    const document = /^[\d.\-\s]+$/.test(query) ? digits(query) : null;
    const name = searchable(query);
    if (!document && name.length < 3) throw new Failure(400, "Digite pelo menos 3 letras do nome, ou o CPF ou cartão SUS completo.");
    this.audit("PATIENT_SEARCHED", null);
    return this.db.patients
      .filter((item) => document ? item.cpf === document || item.susCard === document : searchable(item.fullName).includes(name))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR")).slice(0, 20)
      .map((item) => {
        const visit = this.open().find((candidate) => candidate.patientId === item.id);
        return {
          id: item.id, fullName: item.fullName, birthDate: item.birthDate,
          maskedCpf: item.cpf && `***.${item.cpf.slice(3, 6)}.${item.cpf.slice(6, 9)}-**`, openTicket: visit ? ticketOf(visit) : null,
        };
      });
  }

  private patientData(body: Body, id: string | null): PatientInput {
    const check = (valid: boolean, message: string) => {
      if (!valid) throw new Failure(400, message);
    };
    const fullName = required(body.fullName, "Informe o nome.");
    const [cpf, susCard, phone] = [body.cpf, body.susCard, body.phone].map((value) => digits(value as string | null)) as [string | null, string | null, string | null];
    const birthDate = String(body.birthDate);
    check(searchable(fullName) !== "", "Informe o nome.");
    check(/^\d{4}-\d\d-\d\d$/.test(birthDate) && birthDate >= "1900-01-01" && birthDate <= localDay(this.now), "Data de nascimento inválida.");
    check(!cpf || validCpf(cpf), "CPF inválido.");
    check(!susCard || validSusCard(susCard), "Cartão SUS inválido.");
    check(!phone || /^\d{10,11}$/.test(phone), "Telefone inválido. Inclua o DDD.");
    const others = this.db.patients.filter((item) => item.id !== id);
    if (cpf && others.some((item) => item.cpf === cpf)) throw new Failure(409, "Já existe um paciente com este CPF. Use a busca.");
    if (susCard && others.some((item) => item.susCard === susCard)) throw new Failure(409, "Já existe um paciente com este cartão SUS. Use a busca.");
    return { fullName, birthDate, cpf, susCard, phone, disability: body.disability === true, version: 0 };
  }

  private updatePatient(patient: PatientRow, body: Body): Patient {
    if (body.version !== patient.version) throw new Failure(409, "Outra pessoa alterou este cadastro. Recarregue a página.");
    Object.assign(patient, this.patientData(body, patient.id), { version: patient.version + 1 });
    const visit = this.open().find((item) => item.patientId === patient.id);
    if (visit) visit.priority = priorityOf(patient.birthDate, patient.disability, visit.pregnant, visit.day);
    const account = this.accountOf(patient);
    if (account) account.name = patient.fullName;
    this.events.add("queue");
    this.audit("PATIENT_UPDATED", patient.id);
    return this.patientView(patient);
  }

  private arrival(patient: PatientRow, pregnant: boolean, emergency: boolean): Visit {
    if (this.open().some((item) => item.patientId === patient.id)) throw new Failure(409, "Este paciente já está aguardando atendimento.");
    const day = localDay(this.now);
    let number = Math.max(0, ...this.db.visits.filter((item) => item.day === day).map((item) => item.number)) + 1;
    while (this.open().some((item) => item.number === number)) number++;
    const visit: VisitRow = {
      id: newId(), patientId: patient.id, number, day, status: "WAITING_TRIAGE", pregnant, emergency, arrivedAt: this.now,
      priority: priorityOf(patient.birthDate, patient.disability, pregnant, day), risk: null, classifiedAt: null, triageStartedAt: null,
      absentUntil: null, triageRoom: null, doctorId: null, room: null, outcome: null,
    };
    this.db.visits.push(visit);
    this.changed("ARRIVAL_REGISTERED", visit);
    return this.visitView(visit);
  }

  private issueAccess(patient: PatientRow, email: unknown): undefined {
    const account = this.accountOf(patient);
    if (account) {
      if (email) throw new Failure(409, "Este paciente já tem acesso. Recarregue a página.");
      if (this.db.mails.some((item) => item.accountId === account.id && this.now - item.at < MINUTE)) {
        throw new Failure(429, "O link acabou de ser enviado. Aguarde um minuto para reenviar.");
      }
      this.sendLink(account, "PATIENT_ACCESS_ISSUED");
      return;
    }
    const created = this.newAccount(patient.fullName, required(email, "Informe o e-mail do paciente."), "PATIENT");
    patient.accountId = created.id;
    this.sendLink(created, "PATIENT_ACCESS_ISSUED");
  }

  private changeEmail(patient: PatientRow, email: unknown): undefined {
    const account = this.accountOf(patient);
    if (!account) throw new Failure(409, "Este paciente ainda não tem acesso.");
    if (!account.mustChangePassword) throw new Failure(409, "O paciente já ativou o acesso, e a recepção não pode mais trocar o e-mail.");
    account.email = this.freeEmail(email, account.id);
    this.sendLink(account, "PATIENT_EMAIL_CHANGED");
  }

  private revokeAccess(patient: PatientRow): undefined {
    const account = this.accountOf(patient);
    if (!account) throw new Failure(409, "Este paciente ainda não tem acesso.");
    Object.assign(account, { active: false, removed: true });
    this.db.mails.forEach((mail) => { if (mail.accountId === account.id) mail.open = false; });
    Object.assign(patient, { accountId: null, portalConfirmed: false });
    this.audit("PATIENT_ACCESS_REVOKED", patient.id);
  }

  private sendLink(account: Account, action: string): void {
    const sent = this.db.mails.filter((item) => item.accountId === account.id || item.to === account.email);
    if (sent.filter((item) => this.now - item.at < 24 * HOUR).length >= 5) throw new Failure(429, "Limite de envios de hoje atingido para este paciente.");
    sent.forEach((item) => { item.open = false; });
    this.db.mails.push({ id: newId(), accountId: account.id, to: account.email, token: newId().replaceAll("-", ""), at: this.now, open: true });
    this.audit(action, account.id);
  }

  private newAccount(name: string, email: unknown, role: Role): Account {
    const account: Account = { id: newId(), name, email: this.freeEmail(email, null), role, active: true, mustChangePassword: true, hasTotp: false };
    this.db.accounts.push(account);
    return account;
  }

  private freeEmail(value: unknown, owner: string | null): string {
    const email = String(value ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Failure(400, "E-mail inválido.");
    if (this.db.accounts.some((item) => item.email === email && item.id !== owner && !item.removed)) throw new Failure(409, "Já existe uma conta com este e-mail.");
    return email;
  }

  // Enfermagem

  private nursing(nurse: Account, [area, id, action]: string[], body: Body | undefined): unknown {
    if (area === "queue") return this.nursingQueue();
    if (area === "call-next") {
      const next = this.open("WAITING_TRIAGE").sort(this.beforeTriage)[0];
      if (!next) throw new Failure(404, "Ninguém aguarda a triagem.");
      return this.startTriage(next, room(body));
    }
    const visit = this.open().find((item) => item.id === id);
    if (!visit) throw new Failure(404, "Atendimento não encontrado ou já encerrado.");
    switch (action) {
      case undefined: return this.triageView(nurse, visit);
      case "call": return this.startTriage(visit, room(body));
      case "confirm-portal": return this.confirmPortal(visit);
      case "classify": return this.classify(nurse, visit, body as Vitals & { risk: Risk; previousRisk: Risk | null; complaint: string });
      case "entries":
        if (visit.status !== "WAITING_DOCTOR" && visit.status !== "IN_CARE") throw new Failure(409, "Conclua a triagem antes de registrar cuidados.");
        return this.write(nurse, visit, body as EntryInput, nurseKinds);
    }
    if (visit.status !== "IN_TRIAGE") throw new Failure(409, "Este paciente não está em triagem.");
    if (action === "recall") {
      this.announce(visit, "TRIAGE", visit.triageRoom!);
      this.audit("TRIAGE_CALLED", visit.patientId);
      return undefined;
    }
    Object.assign(visit, { status: "WAITING_TRIAGE", triageRoom: null, triageStartedAt: null, absentUntil: this.now + 10 * MINUTE });
    this.changed("TRIAGE_RETURNED", visit);
    return undefined;
  }

  private nursingQueue(): NursingQueue {
    const list = (status: VisitStatus, order: (a: VisitRow, b: VisitRow) => number) => this.open(status).sort(order).map((visit): QueueItem => ({
      id: visit.id, ticket: ticketOf(visit), patientName: this.patientOf(visit).fullName, priority: visit.priority, emergency: visit.emergency,
      risk: visit.risk, room: status === "IN_CARE" ? visit.room : visit.triageRoom, since: iso(since(visit)), overdue: this.overdue(visit),
      absent: this.absent(visit), doctorName: visit.doctorId && this.nameOf(visit.doctorId),
    }));
    return {
      waitingTriage: list("WAITING_TRIAGE", this.beforeTriage), inTriage: list("IN_TRIAGE", this.beforeTriage),
      waitingDoctor: list("WAITING_DOCTOR", this.beforeDoctor), inCare: list("IN_CARE", this.beforeDoctor),
    };
  }

  private startTriage(visit: VisitRow, number: number): { id: string } {
    if (visit.status !== "WAITING_TRIAGE") throw new Failure(409, "Este paciente já foi chamado.");
    Object.assign(visit, { status: "IN_TRIAGE", triageRoom: number, triageStartedAt: this.now, absentUntil: null });
    this.announce(visit, "TRIAGE", number);
    this.changed("TRIAGE_CALLED", visit);
    return { id: visit.id };
  }

  private triageView(nurse: Account, visit: VisitRow): TriageVisit {
    const patient = this.patientOf(visit);
    this.viewed(nurse, patient.id);
    return {
      id: visit.id, ticket: ticketOf(visit), status: visit.status as VisitStatus, patientName: patient.fullName, birthDate: patient.birthDate,
      disability: patient.disability, pregnant: visit.pregnant, emergency: visit.emergency, priority: visit.priority, risk: visit.risk,
      room: visit.triageRoom, arrivedAt: iso(visit.arrivedAt), pendingPortalEmail: this.pendingEmail(patient), timeline: this.timeline(visit),
    };
  }

  private classify(nurse: Account, visit: VisitRow, input: Vitals & { risk: Risk; previousRisk: Risk | null; complaint: string }): undefined {
    if (visit.status === "WAITING_TRIAGE") throw new Failure(409, "Chame o paciente antes de classificar.");
    if (visit.risk !== input.previousRisk) throw new Failure(409, "Outra pessoa já classificou este paciente. Recarregue a página.");
    const { systolic = null, diastolic = null, heartRate = null, respiratoryRate = null, temperature = null, oxygenSaturation = null, pain = null } = input;
    if ((systolic === null) !== (diastolic === null) || (systolic !== null && diastolic !== null && systolic <= diastolic)) {
      throw new Failure(400, "Pressão inválida. Informe a máxima e a mínima.");
    }
    this.item(visit, nurse, "TRIAGE", {
      text: required(input.complaint, "Informe a queixa."), risk: input.risk,
      vitals: { systolic, diastolic, heartRate, respiratoryRate, temperature, oxygenSaturation, pain },
    });
    // O prazo só recomeça quando a cor muda
    if (visit.risk !== input.risk) Object.assign(visit, { risk: input.risk, classifiedAt: this.now });
    if (visit.status === "IN_TRIAGE") Object.assign(visit, { status: "WAITING_DOCTOR", triageRoom: null });
    this.changed("RISK_CLASSIFIED", visit);
  }

  // Médicos

  private medical(doctor: Account, [area, id, action]: string[], body: Body | undefined): unknown {
    if (area === "queue") return this.medicalQueue(doctor);
    if (area === "doctors") return this.db.accounts.filter((item) => item.role === "DOCTOR" && item.active && item.id !== doctor.id).map(({ id: key, name }) => ({ id: key, name }));
    if (area === "alerts") {
      if (id) this.db.alerts = this.db.alerts.filter((item) => item.id !== id || item.to !== doctor.id);
      else {
        return this.db.alerts.filter((item) => item.to === doctor.id).sort((a, b) => b.at - a.at).map((item): DoctorAlert => ({
          id: item.id, kind: item.kind, ticket: item.ticket, actorName: this.nameOf(item.from), text: item.text, createdAt: iso(item.at),
        }));
      }
      return undefined;
    }
    if (area === "call-next") {
      const next = this.open("WAITING_DOCTOR").sort(this.beforeDoctor)[0];
      if (!next) throw new Failure(404, "Ninguém aguarda atendimento médico.");
      return this.claim(doctor, next, room(body));
    }
    const visit = this.open().find((item) => item.id === id && (item.status === "IN_CARE" || (action === "claim" && item.status === "WAITING_DOCTOR")));
    if (!visit) throw new Failure(404, "Atendimento não encontrado ou já encerrado.");
    if (action === "claim") return this.claim(doctor, visit, room(body));
    if (action === "emergency-access") return this.openInEmergency(doctor, visit, required(body?.justification, "Informe a justificativa."));

    const until = this.db.emergencies.find((item) => item.visitId === visit.id && item.doctorId === doctor.id && item.until > this.now)?.until;
    const responsible = visit.doctorId === doctor.id;
    if (!responsible && !until) throw new Failure(403, `Paciente em atendimento com ${this.nameOf(visit.doctorId!)}.`);
    switch (action) {
      case undefined: return this.careView(doctor, visit, responsible ? null : until!);
      case "history":
        this.viewed(doctor, visit.patientId);
        return this.pastVisits(visit.patientId);
      case "entries": return this.write(doctor, visit, body as EntryInput, doctorKinds);
      case "confirm-portal": return this.confirmPortal(visit);
      case "take-over": {
        if (responsible) throw new Failure(409, "Você já é o médico responsável.");
        const reason = required(body?.reason, "Informe o motivo.");
        this.item(visit, doctor, "TAKEN_OVER", { text: reason, relatedId: visit.doctorId });
        this.alert(visit.doctorId!, doctor, "TAKEN_OVER", visit, reason);
        return this.assign(visit, doctor.id, "CARE_TAKEN_OVER");
      }
    }
    if (!responsible) throw new Failure(403, "Só o médico responsável pode fazer isto.");
    if (action === "recall") {
      this.announce(visit, "CONSULTATION", visit.room!);
      this.audit("CARE_CALLED", visit.patientId);
      return undefined;
    }
    if (action === "return") {
      if (this.db.items.some((item) => item.visitId === visit.id && doctorKinds.some((kind) => kind === item.kind))) {
        throw new Failure(409, "Já há registro médico. Transfira o paciente ou encerre o atendimento.");
      }
      Object.assign(visit, { status: "WAITING_DOCTOR", doctorId: null, room: null, absentUntil: this.now + 10 * MINUTE });
      this.changed("CARE_RETURNED", visit);
      return undefined;
    }
    if (action === "transfer") {
      const target = this.db.accounts.find((item) => item.id === body?.doctorId && item.role === "DOCTOR" && item.active && item.id !== doctor.id);
      if (!target) throw new Failure(409, "Escolha outro médico ativo.");
      const reason = required(body?.reason, "Informe o motivo.");
      this.item(visit, doctor, "TRANSFERRED", { text: reason, relatedId: target.id });
      this.alert(target.id, doctor, "TRANSFERRED", visit, reason);
      return this.assign(visit, target.id, "CARE_TRANSFERRED");
    }
    this.item(visit, doctor, "DISCHARGE", { text: required(body?.summary, "Informe o resumo e as orientações.") });
    Object.assign(visit, { status: "DISCHARGED", outcome: body?.outcome as Outcome });
    this.changed("DISCHARGED", visit);
    return undefined;
  }

  /** Antes de assumir, nada identifica o paciente. */
  private medicalQueue(doctor: Account): MedicalQueue {
    const inCare = this.open("IN_CARE").sort(this.beforeDoctor);
    return {
      mine: inCare.filter((item) => item.doctorId === doctor.id)
        .map((item) => ({ id: item.id, ticket: ticketOf(item), patientName: this.patientOf(item).fullName, risk: item.risk!, room: item.room! })),
      waiting: this.open("WAITING_DOCTOR").sort(this.beforeDoctor).map((item) => ({
        id: item.id, ticket: ticketOf(item), risk: item.risk!, since: iso(since(item)), overdue: this.overdue(item), absent: this.absent(item),
      })),
      inCare: inCare.filter((item) => item.doctorId !== doctor.id).map((item) => ({
        id: item.id, ticket: ticketOf(item), risk: item.risk!, doctorName: this.nameOf(item.doctorId!),
        emergencyAccess: this.db.emergencies.some((access) => access.visitId === item.id && access.doctorId === doctor.id && access.until > this.now),
      })),
    };
  }

  private claim(doctor: Account, visit: VisitRow, number: number): { id: string } {
    if (visit.status !== "WAITING_DOCTOR") throw new Failure(409, `Paciente já em atendimento com ${this.nameOf(visit.doctorId!)}.`);
    Object.assign(visit, { status: "IN_CARE", doctorId: doctor.id, room: number, absentUntil: null });
    this.item(visit, doctor, "CLAIMED", {});
    this.announce(visit, "CONSULTATION", number);
    this.changed("CARE_CLAIMED", visit);
    return { id: visit.id };
  }

  private openInEmergency(doctor: Account, visit: VisitRow, justification: string): undefined {
    if (visit.doctorId === doctor.id) throw new Failure(409, "Você já é o médico responsável.");
    if (justification.length < 15) throw new Failure(400, "Explique o motivo com pelo menos 15 letras.");
    this.db.emergencies.push({ visitId: visit.id, doctorId: doctor.id, until: this.now + HOUR });
    this.item(visit, doctor, "EMERGENCY_ACCESS", { text: justification });
    this.alert(visit.doctorId!, doctor, "EMERGENCY_ACCESS", visit, justification);
    this.changed("EMERGENCY_ACCESS", visit);
  }

  private assign(visit: VisitRow, doctorId: string, action: string): undefined {
    visit.doctorId = doctorId;
    // Trocar o responsável encerra os acessos de emergência abertos
    this.db.emergencies = this.db.emergencies.filter((item) => item.visitId !== visit.id);
    this.changed(action, visit);
  }

  private careView(doctor: Account, visit: VisitRow, until: number | null): CareVisit {
    const patient = this.patientOf(visit);
    this.viewed(doctor, patient.id);
    return {
      id: visit.id, ticket: ticketOf(visit), access: until ? "EMERGENCY" : "RESPONSIBLE", accessExpiresAt: until && iso(until),
      responsible: this.nameOf(visit.doctorId!), patientName: patient.fullName, birthDate: patient.birthDate, disability: patient.disability,
      pregnant: visit.pregnant, priority: visit.priority, risk: visit.risk!, room: visit.room!, arrivedAt: iso(visit.arrivedAt),
      pendingPortalEmail: this.pendingEmail(patient), timeline: this.timeline(visit),
    } as CareVisit;
  }

  // Paciente

  private patient(account: Account, area: string): unknown {
    const patient = this.db.patients.find((item) => item.accountId === account.id)!;
    if (area === "visits") return { unlocked: patient.portalConfirmed, visits: patient.portalConfirmed ? this.pastVisits(patient.id) : [] };
    if (area === "accesses") {
      if (!patient.portalConfirmed) throw new Failure(403, "Confirme o seu e-mail com a enfermagem ou com o médico, no próximo atendimento, para ver esta lista.");
      return this.db.audits.filter((item) => item.targetId === patient.id && visibleToPatient.includes(item.action)).sort((a, b) => b.at - a.at)
        .slice(0, 100).map((item): DataAccess => ({
          at: iso(item.at), action: item.action, actorRole: this.db.accounts.find((actor) => actor.id === item.actorId)!.role,
        }));
    }
    const visit = this.open().find((item) => item.patientId === patient.id);
    if (!visit) return undefined;
    const order = visit.status === "WAITING_TRIAGE" ? this.beforeTriage : visit.status === "WAITING_DOCTOR" ? this.beforeDoctor : null;
    const current: CurrentVisit = {
      ticket: ticketOf(visit), status: visit.status as VisitStatus, risk: patient.portalConfirmed ? visit.risk : null,
      peopleAhead: order && this.open(visit.status as VisitStatus).sort(order).indexOf(visit),
      doctorName: patient.portalConfirmed && visit.doctorId ? this.nameOf(visit.doctorId) : null, room: visit.status === "IN_CARE" ? visit.room : visit.triageRoom,
      arrivedAt: iso(visit.arrivedAt),
    };
    return current;
  }

  // Regras comuns

  private open(status?: VisitStatus): VisitRow[] {
    return this.db.visits.filter((item) => status ? item.status === status : statusOrder.includes(item.status));
  }
  private absent = (visit: VisitRow) => visit.absentUntil !== null && this.now < visit.absentUntil;
  private byPriority = (a: VisitRow, b: VisitRow) =>
    priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority) || a.arrivedAt - b.arrivedAt || a.number - b.number;
  private beforeTriage = (a: VisitRow, b: VisitRow) =>
    Number(this.absent(a)) - Number(this.absent(b)) || Number(b.emergency) - Number(a.emergency) || this.byPriority(a, b);
  private beforeDoctor = (a: VisitRow, b: VisitRow) =>
    Number(this.absent(a)) - Number(this.absent(b)) || riskOrder.indexOf(a.risk) - riskOrder.indexOf(b.risk) || this.byPriority(a, b);

  private overdue(visit: VisitRow): boolean {
    if (visit.status === "WAITING_TRIAGE") return this.now > visit.arrivedAt + 15 * MINUTE;
    if (visit.status === "WAITING_DOCTOR") return this.now > visit.classifiedAt! + riskLimit[visit.risk!] * MINUTE;
    return visit.status === "IN_TRIAGE" && this.now > visit.triageStartedAt! + 30 * MINUTE;
  }

  private write(author: Account, visit: VisitRow, input: EntryInput, kinds: EntryKind[]): { id: string } {
    if (!kinds.includes(input.kind)) throw new Failure(400, "Seu perfil não faz este tipo de registro.");
    const find = (id: string) => {
      const found = this.db.items.find((item) => item.id === id && item.visitId === visit.id);
      if (!found) throw new Failure(404, "Registro não encontrado neste atendimento.");
      return found;
    };
    const corrected = (id: string) => this.db.items.some((item) => item.correctsId === id);
    if ((input.kind === "MEDICATION_GIVEN") !== Boolean(input.prescriptionId)) throw new Failure(400, "Escolha a prescrição da medicação aplicada.");
    if (input.prescriptionId) {
      if (find(input.prescriptionId).kind !== "PRESCRIPTION") throw new Failure(400, "Escolha a prescrição da medicação aplicada.");
      if (corrected(input.prescriptionId) && !input.correctsId) throw new Failure(409, "O médico corrigiu esta prescrição. Confira a versão atual.");
    }
    if (input.correctsId) {
      const original = find(input.correctsId);
      if (original.authorId !== author.id || original.kind !== input.kind) throw new Failure(409, "Só o autor pode corrigir o próprio registro.");
      if (corrected(original.id)) throw new Failure(409, "Este registro já foi corrigido. Corrija a versão atual.");
    }
    const id = this.item(visit, author, input.kind, {
      text: required(input.content, "Escreva o registro."), correctsId: input.correctsId, prescriptionId: input.prescriptionId,
    });
    this.changed("ENTRY_RECORDED", visit);
    return { id };
  }

  private item(visit: VisitRow, author: Account, kind: Item["kind"], extra: Partial<Item>): string {
    const id = newId();
    this.db.items.push({
      id, visitId: visit.id, kind, at: this.now, authorId: author.id, text: null, relatedId: null, risk: null, vitals: null,
      correctsId: null, prescriptionId: null, ...extra,
    });
    return id;
  }

  private timeline(visit: VisitRow): TimelineItem[] {
    return this.db.items.filter((item) => item.visitId === visit.id).reverse().sort((a, b) => b.at - a.at)
      .map((item) => ({
        id: item.id, kind: item.kind, authorId: item.authorId, text: item.text, risk: item.risk, vitals: item.vitals,
        correctsId: item.correctsId, prescriptionId: item.prescriptionId,
        at: iso(item.at), author: this.nameOf(item.authorId), relatedName: item.relatedId && this.nameOf(item.relatedId),
        authorRole: this.db.accounts.find((account) => account.id === item.authorId)!.role,
      }));
  }

  private pastVisits(patientId: string): PastVisit[] {
    return this.db.visits.filter((item) => item.patientId === patientId && item.status === "DISCHARGED").sort((a, b) => b.arrivedAt - a.arrivedAt)
      .map((visit) => {
        const texts = (kind: Item["kind"]) => this.db.items.filter((item) => item.visitId === visit.id && item.kind === kind &&
          !this.db.items.some((other) => other.correctsId === item.id)).map((item) => item.text!);
        return {
          id: visit.id, arrivedAt: iso(visit.arrivedAt), doctorName: this.nameOf(visit.doctorId!), outcome: visit.outcome!,
          diagnoses: texts("DIAGNOSIS"), prescriptions: texts("PRESCRIPTION"), guidance: texts("DISCHARGE").join("\n"),
        };
      });
  }

  private confirmPortal(visit: VisitRow): undefined {
    const patient = this.patientOf(visit);
    if (!this.pendingEmail(patient)) throw new Failure(409, "Não há e-mail para confirmar. Atualize a página.");
    patient.portalConfirmed = true;
    this.changed("PORTAL_CONFIRMED", visit);
  }

  private pendingEmail(patient: PatientRow): string | null {
    const account = this.accountOf(patient);
    return account && !account.mustChangePassword && !patient.portalConfirmed ? account.email : null;
  }

  private announce(visit: VisitRow, destination: Call["destination"], number: number): void {
    this.db.calls.push({ id: newId(), number: visit.number, destination, room: number, at: this.now });
    this.events.add("call");
  }

  /** Só a última chamada de cada senha em cada destino. */
  private calls(): PanelCall[] {
    const seen = new Set<string>();
    return [...this.db.calls].reverse().sort((a, b) => b.at - a.at)
      .filter((item) => !seen.has(`${item.number}-${item.destination}`) && seen.add(`${item.number}-${item.destination}`)).slice(0, 6)
      .map((item) => ({ id: item.id, ticket: ticketOf(item), destination: item.destination, room: item.room, calledAt: iso(item.at) }));
  }

  private alert(to: string, from: Account, kind: Alert["kind"], visit: VisitRow, text: string): void {
    this.db.alerts.push({ id: newId(), to, from: from.id, kind, ticket: ticketOf(visit), text, at: this.now });
  }

  private viewed(actor: Account, patientId: string): void {
    const recent = this.db.audits.some((item) =>
      item.action === "VISIT_VIEWED" && item.actorId === actor.id && item.targetId === patientId && this.now - item.at < 15 * MINUTE);
    if (!recent) this.audit("VISIT_VIEWED", patientId);
  }

  private changed(action: string, visit: VisitRow): void {
    this.audit(action, visit.patientId);
    this.events.add("queue");
  }

  private audit(action: string, targetId: string | null, actorId = this.session?.accountId ?? null): void {
    this.db.audits.push({ id: newId(), at: this.now, action, actorId, targetId });
  }

  private patientOf = (visit: VisitRow) => this.db.patients.find((item) => item.id === visit.patientId)!;
  private accountOf = (patient: PatientRow) => this.db.accounts.find((item) => item.id === patient.accountId);
  private nameOf = (id: string) => this.db.accounts.find((item) => item.id === id)!.name;

  private patientView(patient: PatientRow): Patient {
    const { id, fullName, birthDate, cpf, susCard, phone, disability, version } = patient;
    const account = this.accountOf(patient);
    return {
      id, fullName, birthDate, cpf, susCard, phone, disability, version,
      email: account?.email ?? null, accessActivated: account ? !account.mustChangePassword : false,
    };
  }

  private visitView(visit: VisitRow): Visit {
    return {
      id: visit.id, patientId: visit.patientId, patientName: this.patientOf(visit).fullName, ticket: ticketOf(visit), status: visit.status as VisitStatus,
      priority: visit.priority, pregnant: visit.pregnant, emergency: visit.emergency, arrivedAt: iso(visit.arrivedAt),
      fromPreviousDay: visit.day < localDay(this.now),
    };
  }
}

const since = (visit: VisitRow) => visit.status === "WAITING_DOCTOR" ? visit.classifiedAt! : visit.arrivedAt;

function required(value: unknown, message: string): string {
  const content = String(value ?? "").trim();
  if (!content) throw new Failure(400, message);
  return content;
}
function room(body: Body | undefined): number {
  const number = Number(body?.room);
  if (!Number.isInteger(number) || number < 1 || number > 99) throw new Failure(400, "Informe uma sala de 1 a 99.");
  return number;
}
function checkPassword(password: string): void {
  if (password.length < 12) throw new Failure(400, "A senha precisa ter pelo menos 12 caracteres.");
}
