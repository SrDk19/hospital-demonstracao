"use client";

import Link from "next/link";
import { useState } from "react";
import { activateAccount, ApiError } from "@/lib/api";
import { AsyncForm, Field, text } from "./fields";

export function ActivationForm() {
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div role="status" className="queue">
        <h1>Senha criada</h1>
        <p>Agora entre com o seu e-mail e a senha que você acabou de criar.</p>
        <Link href="/" className="button">Entrar</Link>
      </div>
    );
  }
  return (
    <>
      <h1>Crie a sua senha</h1>
      <p>Com ela você acompanha a fila e consulta seus atendimentos.</p>
      <AsyncForm submit="Criar senha" busy="Criando…" action={async (data) => {
        if (text(data, "password") !== text(data, "repeat")) throw new ApiError(400, "As senhas não são iguais.");
        const token = window.location.hash.slice(1);
        if (!token) throw new ApiError(400, "O link está incompleto. Abra de novo pelo e-mail.");
        await activateAccount(token, text(data, "password"));
        // O código já não vale, mas não precisa ficar no endereço
        window.history.replaceState(null, "", window.location.pathname);
        setDone(true);
      }}>
        <Field label="Nova senha" name="password" type="password" autoComplete="new-password" minLength={12} required
          hint="Pelo menos 12 caracteres. Uma frase curta funciona bem." />
        <Field label="Repita a nova senha" name="repeat" type="password" autoComplete="new-password" required />
      </AsyncForm>
    </>
  );
}
