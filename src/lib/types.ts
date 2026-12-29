export type Role = "ADMIN" | "RECEPTION" | "NURSE" | "DOCTOR" | "PATIENT";
export type StaffRole = Exclude<Role, "PATIENT">;
export type LoginStage = "TOTP" | "PASSWORD_CHANGE" | "TOTP_SETUP";

export type Session =
  | { stage: "ANONYMOUS"; id: null; name: null; role: null }
  | { stage: LoginStage | "COMPLETE"; id: string; name: string; role: Role };

export type StaffMember = {
  id: string;
  fullName: string;
  email: string;
  role: StaffRole;
  active: boolean;
  pendingFirstAccess: boolean;
};

export type StaffInput = { fullName: string; email: string; role: StaffRole };
export type AdminOverview = {
  staff: { role: StaffRole; active: number; pending: number; inactive: number }[];
  queue: { waitingTriage: number; inTriage: number; waitingDoctor: number; inCare: number; overdue: number };
  doctors: { id: string; name: string; active: boolean; patients: number }[];
};

export type IssuedAccess = { id: string; temporaryPassword: string };

export type AuditEntry = {
  id: string;
  occurredAt: string;
  action: string;
  actorName: string | null;
  actorRole: Role | null;
  targetId: string | null;
  targetName: string | null;
  ipAddress: string | null;
};

export type AuditPage = { entries: AuditEntry[]; hasNext: boolean };
export type AuditFilter = { action: string; actor: string; target: string; from: string; to: string };

export type Priority = "NONE" | "PRIORITY" | "EIGHTY_PLUS";

export type PatientSummary = {
  id: string;
  fullName: string;
  birthDate: string;
  maskedCpf: string | null;
  openTicket: string | null;
};

export type PatientInput = {
  fullName: string;
  birthDate: string;
  cpf: string | null;
  susCard: string | null;
  phone: string | null;
  disability: boolean;
  version: number;
};

export type Patient = PatientInput & { id: string; email: string | null; accessActivated: boolean };

export type Visit = {
  id: string;
  patientId: string;
  patientName: string;
  ticket: string;
  status: VisitStatus;
  priority: Priority;
  pregnant: boolean;
  emergency: boolean;
  arrivedAt: string;
  fromPreviousDay: boolean;
};

export type VisitStatus = "WAITING_TRIAGE" | "IN_TRIAGE" | "WAITING_DOCTOR" | "IN_CARE";
export type Risk = "RED" | "ORANGE" | "YELLOW" | "GREEN" | "BLUE";

export type QueueItem = {
  id: string;
  ticket: string;
  patientName: string;
  priority: Priority;
  emergency: boolean;
  risk: Risk | null;
  room: number | null;
  since: string;
  overdue: boolean;
  absent: boolean;
  doctorName: string | null;
};
export type NursingQueue = { waitingTriage: QueueItem[]; inTriage: QueueItem[]; waitingDoctor: QueueItem[]; inCare: QueueItem[] };

export type Vitals = {
  systolic: number | null;
  diastolic: number | null;
  heartRate: number | null;
  respiratoryRate: number | null;
  temperature: number | null;
  oxygenSaturation: number | null;
  pain: number | null;
};
export type DoctorEntryKind = "MEDICAL_NOTE" | "DIAGNOSIS" | "PRESCRIPTION";
export type NurseEntryKind = "NURSING_CARE" | "MEDICATION_GIVEN" | "NURSING_PRESCRIPTION";
export type EntryKind = DoctorEntryKind | NurseEntryKind;
export type TimelineKind = EntryKind | "TRIAGE" | "DISCHARGE" | "CLAIMED" | "TRANSFERRED" | "TAKEN_OVER" | "EMERGENCY_ACCESS";

export type TimelineItem = {
  id: string;
  kind: TimelineKind;
  at: string;
  authorId: string;
  author: string;
  authorRole: Role;
  text: string | null;
  relatedName: string | null;
  risk: Risk | null;
  vitals: Vitals | null;
  correctsId: string | null;
  prescriptionId: string | null;
};
export type EntryInput = { kind: EntryKind; content: string; correctsId: string | null; prescriptionId: string | null };

export type Classification = Vitals & { risk: Risk; previousRisk: Risk | null; complaint: string };

export type TriageVisit = {
  id: string;
  ticket: string;
  status: VisitStatus;
  patientName: string;
  birthDate: string;
  disability: boolean;
  pregnant: boolean;
  emergency: boolean;
  priority: Priority;
  risk: Risk | null;
  room: number | null;
  arrivedAt: string;
  pendingPortalEmail: string | null;
  timeline: TimelineItem[];
};

export type MedicalQueue = {
  mine: { id: string; ticket: string; patientName: string; risk: Risk; room: number }[];
  waiting: { id: string; ticket: string; risk: Risk; since: string; overdue: boolean; absent: boolean }[];
  inCare: { id: string; ticket: string; risk: Risk; doctorName: string; emergencyAccess: boolean }[];
};
export type DoctorAlert = {
  id: string;
  kind: "EMERGENCY_ACCESS" | "TAKEN_OVER" | "TRANSFERRED";
  ticket: string;
  actorName: string;
  text: string;
  createdAt: string;
};

export type CareVisit = {
  id: string;
  ticket: string;
  access: "RESPONSIBLE" | "EMERGENCY";
  accessExpiresAt: string | null;
  responsible: string;
  patientName: string;
  birthDate: string;
  disability: boolean;
  pregnant: boolean;
  priority: Priority;
  risk: Risk;
  room: number;
  arrivedAt: string;
  pendingPortalEmail: string | null;
  timeline: TimelineItem[];
};
export type Outcome = "HOME" | "REFERRED" | "ADMITTED" | "LEFT_WITHOUT_DISCHARGE" | "DECEASED";
export type PanelCall = { id: string; ticket: string; destination: "TRIAGE" | "CONSULTATION"; room: number; calledAt: string };

export type PastVisit = {
  id: string;
  arrivedAt: string;
  doctorName: string;
  outcome: Outcome;
  diagnoses: string[];
  prescriptions: string[];
  guidance: string;
};
export type VisitHistory = { unlocked: boolean; visits: PastVisit[] };
export type CurrentVisit = {
  ticket: string;
  status: VisitStatus;
  risk: Risk | null;
  peopleAhead: number | null;
  doctorName: string | null;
  room: number | null;
  arrivedAt: string;
};
export type DataAccess = { at: string; action: string; actorRole: Role };
