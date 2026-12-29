"use client";

import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { confirmTotp, getSession, login, logout, messageOf, setupTotp, verifyTotp } from "@/lib/api";
import type { LoginStage, Session } from "@/lib/types";
import { AsyncForm, CodeField, Field, text } from "./fields";
import { PasswordForm } from "./password-form";

type Step = LoginStage | "ANONYMOUS";

const titles: Record<Step, string> = {
  ANONYMOUS: "Entrar",
  TOTP: "Confirme que é você",
  PASSWORD_CHANGE: "Crie a sua senha",
  TOTP_SETUP: "Proteja o seu acesso",
};

const stations = ["Senha", "Confirmação", "Painel"];

export function LoginFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function advance(session: Session) {
    if (session.stage === "COMPLETE") router.replace("/painel");
    else {
      setStep(session.stage);
      requestAnimationFrame(() => heading.current?.focus());
    }
  }

  useEffect(() => {
    let current = true;
    getSession()
      .then((session) => {
        if (!current) return;
        if (session.stage === "COMPLETE") router.replace("/painel");
        else setStep(session.stage);
      })
      .catch((error) => current && setFailure(messageOf(error)));
    return () => {
      current = false;
    };
  }, [router]);

  if (failure) {
    return (
      <div role="alert">
        <p className="notice notice-error">{failure}</p>
        <button className="button" onClick={() => window.location.reload()}>Tentar de novo</button>
      </div>
    );
  }
  if (!step) return <p role="status" className="loading">Carregando…</p>;

  const position = step === "ANONYMOUS" || step === "PASSWORD_CHANGE" ? 0 : 1;
  return (
    <>
      <ol className="route" aria-label="Etapas do acesso">
        {stations.map((station, index) => (
          <li key={station} data-state={index < position ? "done" : index === position ? "current" : "next"}
            aria-current={index === position ? "step" : undefined}>{station}</li>
        ))}
      </ol>
      <h1 ref={heading} tabIndex={-1}>{titles[step]}</h1>

      {step === "ANONYMOUS" && (
        <AsyncForm key="login" submit="Entrar" busy="Entrando…"
          action={async (data) => advance(await login(text(data, "email"), text(data, "password")))}>
          <Field label="E-mail" name="email" type="email" autoComplete="username" required />
          <Field label="Senha" name="password" type="password" autoComplete="current-password" required />
          <p className="hint">Sem acesso? A equipe fala com a administração; pacientes, com a recepção.</p>
        </AsyncForm>
      )}
      {step === "PASSWORD_CHANGE" && (
        <>
          <p>A senha que você recebeu só vale para o primeiro acesso.</p>
          <PasswordForm onDone={advance} />
        </>
      )}
      {step === "TOTP_SETUP" && <TotpSetup onDone={advance} />}
      {step === "TOTP" && (
        <>
          <p>Abra o aplicativo autenticador no celular e digite o código do Hospital.</p>
          <AsyncForm key="totp" submit="Confirmar" busy="Confirmando…"
            action={async (data) => advance(await verifyTotp(text(data, "code")))}>
            <CodeField />
          </AsyncForm>
        </>
      )}
      {step !== "ANONYMOUS" && (
        <button className="link" onClick={() => logout().then(() => window.location.reload(), (error) => setFailure(messageOf(error)))}>
          Entrar com outra conta
        </button>
      )}
    </>
  );
}

function TotpSetup({ onDone }: { onDone: (session: Session) => void }) {
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const requested = useRef(false);

  useEffect(() => {
    // Cada pedido troca o segredo no servidor, então só pode haver um.
    if (requested.current) return;
    requested.current = true;
    setupTotp().then(setSetup, (error) => setFailure(messageOf(error)));
  }, []);

  if (failure) return <p role="alert" className="notice notice-error">{failure}</p>;
  if (!setup) return <p role="status" className="loading">Gerando o QR Code…</p>;
  return (
    <>
      <p>Leia o QR Code com um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator.</p>
      <div className="qr">
        <QRCodeSVG value={setup.uri} size={176} marginSize={2} title="QR Code do segundo fator" />
        <div>
          <p className="hint">Não consegue ler? Digite esta chave no aplicativo:</p>
          <code>{setup.secret.match(/.{4}/g)?.join(" ")}</code>
        </div>
      </div>
      <AsyncForm submit="Ativar e entrar" busy="Ativando…"
        action={async (data) => onDone(await confirmTotp(text(data, "code")))}>
        <CodeField />
      </AsyncForm>
    </>
  );
}
