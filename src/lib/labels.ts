import type { EntryKind, Outcome, Priority, Risk, Role, StaffRole, VisitStatus } from "./types";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administração",
  RECEPTION: "Recepção",
  NURSE: "Enfermagem",
  DOCTOR: "Médico",
  PATIENT: "Paciente",
};

/** Nome de cada grupo da equipe. */
export const teamLabels: Record<StaffRole, string> = {
  DOCTOR: "Médicos",
  NURSE: "Enfermagem",
  RECEPTION: "Recepção",
  ADMIN: "Administração",
};

export const priorityLabels: Record<Priority, string | null> = {
  NONE: null,
  PRIORITY: "Preferencial",
  EIGHTY_PLUS: "80 anos ou mais",
};

export const riskOrder: Risk[] = ["RED", "ORANGE", "YELLOW", "GREEN", "BLUE"];

/** O nome da cor sempre aparece escrito: a informação não pode depender só da cor. */
export const riskLabels: Record<Risk, { color: string; meaning: string }> = {
  RED: { color: "Vermelho", meaning: "Emergência, atendimento imediato" },
  ORANGE: { color: "Laranja", meaning: "Muito urgente, até 10 min" },
  YELLOW: { color: "Amarelo", meaning: "Urgente, até 1 h" },
  GREEN: { color: "Verde", meaning: "Pouco urgente, até 2 h" },
  BLUE: { color: "Azul", meaning: "Não urgente, até 4 h" },
};

export const statusLabels: Record<VisitStatus, string> = {
  WAITING_TRIAGE: "Aguarda triagem",
  IN_TRIAGE: "Em triagem",
  WAITING_DOCTOR: "Aguarda médico",
  IN_CARE: "Em atendimento",
};

export const entryLabels: Record<EntryKind, string> = {
  MEDICAL_NOTE: "Evolução médica",
  DIAGNOSIS: "Diagnóstico",
  PRESCRIPTION: "Prescrição médica",
  NURSING_CARE: "Cuidado de enfermagem",
  MEDICATION_GIVEN: "Medicação aplicada",
  NURSING_PRESCRIPTION: "Prescrição de enfermagem",
};

export const outcomeLabels: Record<Outcome, string> = {
  HOME: "Alta para casa",
  REFERRED: "Encaminhado a outro serviço",
  ADMITTED: "Internado",
  LEFT_WITHOUT_DISCHARGE: "Saiu sem alta",
  DECEASED: "Óbito",
};

export const actionLabels: Record<string, string> = {
  LOGIN_SUCCEEDED: "Entrou no sistema",
  LOGIN_FAILED: "Falha de acesso",
  PASSWORD_CHANGED: "Trocou a senha",
  TOTP_ENROLLED: "Configurou o segundo fator",
  STAFF_CREATED: "Criou uma conta",
  STAFF_UPDATED: "Alterou uma conta",
  STAFF_ROLE_CHANGED: "Mudou o perfil de uma conta",
  STAFF_REMOVED: "Removeu uma pessoa da equipe",
  STAFF_ACTIVATED: "Reativou uma conta",
  STAFF_DEACTIVATED: "Desativou uma conta",
  ACCESS_RESET: "Redefiniu um acesso",
  PATIENT_REGISTERED: "Cadastrou um paciente",
  PATIENT_UPDATED: "Alterou um cadastro de paciente",
  PATIENT_ACCESS_ISSUED: "Enviou o link de acesso ao paciente",
  PATIENT_ACCESS_ACTIVATED: "Ativou o próprio acesso",
  PATIENT_ACCESS_REVOKED: "Encerrou o acesso de um paciente",
  PORTAL_CONFIRMED: "Confirmou o e-mail com o paciente",
  PATIENT_EMAIL_CHANGED: "Corrigiu o e-mail de um paciente",
  PATIENT_VIEWED: "Abriu um cadastro de paciente",
  PATIENT_SEARCHED: "Buscou pacientes",
  ARRIVAL_REGISTERED: "Registrou uma chegada",
  EMERGENCY_FLAGGED: "Sinalizou emergência",
  VISIT_CANCELLED: "Registrou uma desistência",
  VISIT_VIEWED: "Abriu um atendimento",
  TRIAGE_CALLED: "Chamou para a triagem",
  TRIAGE_RETURNED: "Devolveu à espera da triagem",
  RISK_CLASSIFIED: "Classificou o risco",
  CARE_CLAIMED: "Assumiu um paciente",
  CARE_CALLED: "Chamou de novo para a consulta",
  CARE_RETURNED: "Devolveu à fila médica",
  CARE_TRANSFERRED: "Transferiu um paciente",
  CARE_TAKEN_OVER: "Assumiu no lugar do responsável",
  EMERGENCY_ACCESS: "Usou acesso de emergência",
  ENTRY_RECORDED: "Fez um registro clínico",
  DISCHARGED: "Encerrou um atendimento",
};

export const actionLabel = (action: string): string => actionLabels[action] ?? action;
