import { matchesStaff } from "./staff-filter.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readCookie } from "./csrf.ts";
import { ageOn, formatAge, formatCpf, formatDay, formatWait } from "./format.ts";
import { actionLabel } from "./labels.ts";

test("lê o cookie pelo nome exato", () => {
  const cookies = "X-XSRF-TOKEN=errado; XSRF-TOKEN=a%3Db=c";
  assert.equal(readCookie(cookies, "XSRF-TOKEN"), "a=b=c");
  assert.equal(readCookie(cookies, "TOKEN"), null);
  assert.equal(readCookie("", "XSRF-TOKEN"), null);
});

test("ação desconhecida aparece com o próprio código", () => {
  assert.equal(actionLabel("STAFF_CREATED"), "Criou uma conta");
  assert.equal(actionLabel("NOVA_ACAO"), "NOVA_ACAO");
});

test("idade muda no dia do aniversário", () => {
  assert.equal(ageOn("1946-12-30", new Date(2026, 11, 29)), 79);
  assert.equal(ageOn("1946-12-29", new Date(2026, 11, 29)), 80);
  assert.equal(formatAge("2026-06-01", new Date(2026, 11, 29)), "menos de 1 ano");
  assert.equal(formatAge("2025-06-01", new Date(2026, 11, 29)), "1 ano");
});

test("formata data, CPF e espera", () => {
  assert.equal(formatDay("1980-01-02"), "02/01/1980");
  assert.equal(formatCpf("52998224725"), "529.982.247-25");
  assert.equal(formatCpf(null), "");
  const now = new Date("2026-12-29T12:00:00Z");
  assert.equal(formatWait("2026-12-29T11:59:30Z", now), "0 min");
  assert.equal(formatWait("2026-12-29T09:55:00Z", now), "2 h 05 min");
  assert.equal(formatWait("2026-12-29T12:00:05Z", now), "0 min");
});

test("busca na equipe ignora acentos e combina com o perfil", () => {
  const member = { id: "1", fullName: "Dr. Otávio Lima", email: "otavio@hospital.test", role: "DOCTOR", active: true, pendingFirstAccess: false } as const;
  assert.ok(matchesStaff(member, null, " OTAVIO "));
  assert.ok(matchesStaff(member, "DOCTOR", "@hospital"));
  assert.ok(!matchesStaff(member, "NURSE", ""));
  assert.ok(!matchesStaff(member, null, "helena"));
});
