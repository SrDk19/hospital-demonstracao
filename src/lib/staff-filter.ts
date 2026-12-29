import type { StaffMember, StaffRole } from "./types";

const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Busca por parte do nome ou do e-mail, sem diferenciar acentos nem maiúsculas. */
export function matchesStaff(member: StaffMember, role: StaffRole | null, query: string): boolean {
  if (role && member.role !== role) return false;
  return plain(member.fullName).includes(plain(query)) || member.email.includes(plain(query));
}
