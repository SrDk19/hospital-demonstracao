"use client";

import { useId, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { messageOf } from "@/lib/api";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

export function CodeField() {
  return (
    <Field label="Código de 6 números" name="code" className="code" inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6}" maxLength={6} title="Digite os 6 números" required autoFocus />
  );
}

type AsyncFormProps = {
  action: (data: FormData, form: HTMLFormElement) => Promise<void>;
  submit: string;
  busy: string;
  children: ReactNode;
};

/** Formulário com envio único, estado de espera e erro anunciado ao leitor de tela. */
export function AsyncForm({ action, submit, busy, children }: AsyncFormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setError(null);
    try {
      await action(new FormData(form), form);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={onSubmit}>
      {children}
      <div role="alert">{error && <p className="notice notice-error">{error}</p>}</div>
      <button type="submit" className="button" disabled={pending}>{pending ? busy : submit}</button>
    </form>
  );
}

export const text = (data: FormData, name: string): string => String(data.get(name) ?? "");
