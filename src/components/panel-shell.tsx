"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getSession, logout, messageOf } from "@/lib/api";
import { roleLabels } from "@/lib/labels";
import type { Role } from "@/lib/types";
import { useIdleLogout } from "@/lib/use-idle-logout";
import { DoctorAlerts } from "./doctor-alerts";

type User = { id: string; name: string; role: Role };
const UserContext = createContext<User | null>(null);

export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error("useUser fora do painel");
  return user;
}

export function PanelShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // O paciente acompanha a fila sem tocar na tela, em geral no próprio celular
  useIdleLogout(user?.role === "PATIENT" ? 45 : 10);

  // Confere a sessão a cada tela; a permissão de verdade é sempre do servidor.
  useEffect(() => {
    let current = true;
    getSession()
      .then((session) => {
        if (!current) return;
        if (session.stage === "COMPLETE") setUser({ id: session.id, name: session.name, role: session.role });
        else router.replace("/");
      })
      .catch((error) => current && setFailure(messageOf(error)));
    return () => {
      current = false;
    };
  }, [pathname, router]);

  if (failure) return <main className="page"><p role="alert" className="notice notice-error">{failure}</p></main>;
  if (!user) return <main className="page"><p role="status" className="loading">Carregando…</p></main>;

  const links = [
    ...(user.role === "ADMIN"
      ? [{ href: "/painel", label: "Visão geral" }, { href: "/painel/equipe", label: "Equipe" }, { href: "/painel/auditoria", label: "Auditoria" }]
      : user.role === "RECEPTION"
        ? [{ href: "/painel", label: "Recepção" }, { href: "/painel/pacientes/novo", label: "Novo paciente" }]
        : user.role === "PATIENT"
          ? [{ href: "/painel", label: "Meu atendimento" }, { href: "/painel/acessos", label: "Quem viu meus dados" }]
          : [{ href: "/painel", label: "Fila" }]),
    { href: "/painel/senha", label: "Trocar senha" },
  ];

  return (
    <UserContext value={user}>
      <header className="topbar">
        <div className="topbar-inner">
          <p className="brand">Hospital</p>
          <nav aria-label="Principal">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          <p className="whoami"><strong>{user.name}</strong><span>{roleLabels[user.role]}</span></p>
          <button className="button button-quiet"
            onClick={() => logout().then(() => router.replace("/"), (error) => setFailure(messageOf(error)))}>Sair</button>
        </div>
      </header>
      <main className="page">
        {user.role === "DOCTOR" && <DoctorAlerts />}
        {children}
      </main>
    </UserContext>
  );
}
