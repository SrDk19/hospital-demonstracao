import { readCookie } from "./csrf";
import type {
  AdminOverview, AuditFilter, AuditPage, CareVisit, Classification, CurrentVisit, DataAccess, DoctorAlert, EntryInput, IssuedAccess, MedicalQueue, NursingQueue, Outcome, PanelCall, PastVisit, Patient, PatientInput, PatientSummary,
  Session, StaffInput, StaffMember, TriageVisit, Visit, VisitHistory,
} from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const fallbackMessages: Record<number, string> = {
  401: "Sua sessão terminou. Entre novamente.",
  403: "Você não tem permissão para esta ação.",
};

async function request<T>(path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) {
    if (!readCookie(document.cookie, "XSRF-TOKEN")) await getSession();
    headers["Content-Type"] = "application/json";
    headers["X-XSRF-TOKEN"] = readCookie(document.cookie, "XSRF-TOKEN") ?? "";
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor. Tente de novo.");
  }

  const text = await response.text();
  // Sessão encerrada: sai da tela para não deixar dados de pacientes à mostra.
  if (response.status === 401 && !path.startsWith("/auth/")) window.location.replace("/");
  if (!response.ok) throw new ApiError(response.status, errorMessage(response.status, text));
  return (text ? JSON.parse(text) : undefined) as T;
}

function errorMessage(status: number, text: string): string {
  const fallback = fallbackMessages[status] ?? "O servidor não respondeu como esperado. Tente de novo.";
  if (status >= 500) return fallback;
  try {
    return (JSON.parse(text) as { detail?: string }).detail ?? fallback;
  } catch {
    return fallback;
  }
}

export const getSession = () => request<Session>("/auth/session");
export const login = (email: string, password: string) => request<Session>("/auth/login", { email, password });
export const logout = () => request<void>("/auth/logout", {});
export const changePassword = (currentPassword: string, newPassword: string) =>
  request<Session>("/auth/password", { currentPassword, newPassword });
export const setupTotp = () => request<{ secret: string; uri: string }>("/auth/totp/setup", {});
export const confirmTotp = (code: string) => request<Session>("/auth/totp/confirm", { code });
export const activateAccount = (token: string, password: string) => request<void>("/auth/activate", { token, password });
export const verifyTotp = (code: string) => request<Session>("/auth/totp/verify", { code });

export const listStaff = () => request<StaffMember[]>("/admin/staff");
export const createStaff = (staff: StaffInput) =>
  request<IssuedAccess>("/admin/staff", staff);
/** Envia também o que estava na tela, para um formulário antigo não desfazer a mudança de outra pessoa. */
export const updateStaff = (current: StaffMember, staff: StaffInput) =>
  request<void>(`/admin/staff/${current.id}`, { ...staff, previousName: current.fullName, previousEmail: current.email, previousRole: current.role });
export const removeStaff = (id: string) => request<void>(`/admin/staff/${id}/remove`, {});
export const getAdminOverview = () => request<AdminOverview>("/admin/overview");
export const setStaffActive = (id: string, active: boolean) =>
  request<void>(`/admin/staff/${id}/${active ? "activate" : "deactivate"}`, {});
export const resetStaffAccess = (id: string) => request<IssuedAccess>(`/admin/staff/${id}/reset-access`, {});
export function listAudit(page: number, filter: AuditFilter) {
  const query = new URLSearchParams({ page: String(page) });
  Object.entries(filter).forEach(([name, value]) => value && query.set(name, value));
  return request<AuditPage>(`/admin/audit?${query}`);
}

export const searchPatients = (query: string) => request<PatientSummary[]>("/reception/patients/search", { query });
export const getPatient = (id: string) => request<Patient>(`/reception/patients/${id}`);
export const createPatient = (patient: PatientInput) => request<Patient>("/reception/patients", patient);
export const updatePatient = (id: string, patient: PatientInput) =>
  request<Patient>(`/reception/patients/${id}`, patient);
/** Sem e-mail, reenvia o link de quem já tem conta. */
export const issuePatientAccess = (id: string, email?: string) => request<void>(`/reception/patients/${id}/access`, { email });
export const changePatientEmail = (id: string, email: string) =>
  request<void>(`/reception/patients/${id}/access/email`, { email });
export const revokePatientAccess = (id: string) => request<void>(`/reception/patients/${id}/access/revoke`, {});
export const registerArrival = (id: string, arrival: { pregnant: boolean; emergency: boolean }) =>
  request<Visit>(`/reception/patients/${id}/arrival`, arrival);
export const listVisits = () => request<Visit[]>("/reception/visits");
export const flagEmergency = (id: string) => request<void>(`/reception/visits/${id}/emergency`, {});
export const cancelVisit = (id: string) => request<void>(`/reception/visits/${id}/cancel`, {});

export const getNursingQueue = () => request<NursingQueue>("/nursing/queue");
export const callNextForTriage = (room: number) => request<{ id: string }>("/nursing/call-next", { room });
export const callForTriage = (id: string, room: number) => request<{ id: string }>(`/nursing/visits/${id}/call`, { room });
export const recallForTriage = (id: string) => request<void>(`/nursing/visits/${id}/recall`, {});
export const returnToWaiting = (id: string) => request<void>(`/nursing/visits/${id}/return`, {});
export const getTriageVisit = (id: string) => request<TriageVisit>(`/nursing/visits/${id}`);
export const classifyRisk = (id: string, classification: Classification) =>
  request<void>(`/nursing/visits/${id}/classify`, classification);
export const writeNursingEntry = (id: string, entry: EntryInput) =>
  request<{ id: string }>(`/nursing/visits/${id}/entries`, entry);

/** Enfermagem ou médico confirma, com a pessoa presente, que a conta do portal é dela. */
export const confirmPortal = (area: "nursing" | "medical", id: string) =>
  request<void>(`/${area}/visits/${id}/confirm-portal`, {});
export const getMedicalQueue = () => request<MedicalQueue>("/medical/queue");
export const callNextForCare = (room: number) => request<{ id: string }>("/medical/call-next", { room });
export const claimPatient = (id: string, room: number) => request<{ id: string }>(`/medical/visits/${id}/claim`, { room });
export const getCareVisit = (id: string) => request<CareVisit>(`/medical/visits/${id}`);
export const getVisitHistory = (id: string) => request<PastVisit[]>(`/medical/visits/${id}/history`);
export const recallForCare = (id: string) => request<void>(`/medical/visits/${id}/recall`, {});
export const returnToDoctorQueue = (id: string) => request<void>(`/medical/visits/${id}/return`, {});
export const writeMedicalEntry = (id: string, entry: EntryInput) =>
  request<{ id: string }>(`/medical/visits/${id}/entries`, entry);
export const listColleagues = () => request<{ id: string; name: string }[]>("/medical/doctors");
export const transferPatient = (id: string, doctorId: string, reason: string) =>
  request<void>(`/medical/visits/${id}/transfer`, { doctorId, reason });
export const openInEmergency = (id: string, justification: string) =>
  request<void>(`/medical/visits/${id}/emergency-access`, { justification });
export const takeOverPatient = (id: string, reason: string) => request<void>(`/medical/visits/${id}/take-over`, { reason });
export const dischargePatient = (id: string, outcome: Outcome, summary: string) =>
  request<void>(`/medical/visits/${id}/discharge`, { outcome, summary });
export const listAlerts = () => request<DoctorAlert[]>("/medical/alerts");
export const acknowledgeAlert = (id: string) => request<void>(`/medical/alerts/${id}/acknowledge`, {});
export const getPanelCalls = () => request<PanelCall[]>("/panel/calls");

/** O servidor responde vazio quando não há atendimento aberto. */
export const getCurrentVisit = () => request<CurrentVisit | undefined>("/patient/current").then((visit) => ({ visit: visit ?? null }));
export const listMyVisits = () => request<VisitHistory>("/patient/visits");
export const listMyAccesses = () => request<DataAccess[]>("/patient/accesses");

export const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : "Algo deu errado. Tente de novo.";
