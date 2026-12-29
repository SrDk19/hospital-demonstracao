"use client";

import { useState } from "react";
import { PasswordForm } from "@/components/password-form";

export default function PasswordPage() {
  const [saved, setSaved] = useState(false);
  return (
    <div className="narrow">
      <h1>Trocar senha</h1>
      <p>As sessões abertas em outros aparelhos serão encerradas.</p>
      <div role="status">{saved && <p className="notice">Senha alterada.</p>}</div>
      <PasswordForm onDone={() => setSaved(true)} />
    </div>
  );
}
