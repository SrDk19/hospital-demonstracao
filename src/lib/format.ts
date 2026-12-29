/** Datas sem horário são lidas como texto: passar por Date mudaria o dia conforme o fuso. */
export function formatDay(isoDate: string): string {
  return isoDate.split("-").reverse().join("/");
}

export function ageOn(birthDate: string, today: Date): number {
  const [year = 0, month = 0, day = 0] = birthDate.split("-").map(Number);
  const hadBirthday = today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

export function formatAge(birthDate: string, today: Date): string {
  const age = ageOn(birthDate, today);
  if (age < 1) return "menos de 1 ano";
  return age === 1 ? "1 ano" : `${age} anos`;
}

export function formatCpf(cpf: string | null): string {
  return cpf?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") ?? "";
}

export function formatWait(since: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}
