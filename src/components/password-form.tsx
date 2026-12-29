"use client";

import { ApiError, changePassword } from "@/lib/api";
import type { Session } from "@/lib/types";
import { AsyncForm, Field, text } from "./fields";

export function PasswordForm({ onDone }: { onDone: (session: Session) => void }) {
  return (
    <AsyncForm submit="Salvar nova senha" busy="Salvando…" action={async (data, form) => {
      if (text(data, "next") !== text(data, "repeat")) throw new ApiError(400, "As senhas novas não são iguais.");
      const session = await changePassword(text(data, "current"), text(data, "next"));
      form.reset();
      onDone(session);
    }}>
      <Field label="Senha atual" name="current" type="password" autoComplete="current-password" required />
      <Field label="Nova senha" name="next" type="password" autoComplete="new-password" minLength={12} required
        hint="Pelo menos 12 caracteres. Uma frase curta funciona bem." />
      <Field label="Repita a nova senha" name="repeat" type="password" autoComplete="new-password" required />
    </AsyncForm>
  );
}
