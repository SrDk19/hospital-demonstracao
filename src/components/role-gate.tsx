"use client";

import type { ReactNode } from "react";
import type { Role } from "@/lib/types";
import { useUser } from "./panel-shell";

/** Só evita telas sem uso: quem protege os dados é o servidor. */
export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  if (useUser().role === role) return children;
  return (
    <>
      <h1>Área restrita</h1>
      <p>Seu perfil não acessa esta tela. Use o menu para voltar à sua área.</p>
    </>
  );
}
