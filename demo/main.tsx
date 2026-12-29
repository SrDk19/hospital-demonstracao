import { useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import NewPatientPage from "../src/app/painel/pacientes/novo/page";
import PanelPage from "../src/app/painel/page";
import PasswordPage from "../src/app/painel/senha/page";
import { AccessLog } from "../src/components/access-log";
import { ActivationForm } from "../src/components/activation-form";
import { AuditPanel } from "../src/components/audit-panel";
import { CallBoard } from "../src/components/call-board";
import { CareRecord } from "../src/components/care-record";
import { LoginFlow } from "../src/components/login-flow";
import { PanelShell } from "../src/components/panel-shell";
import { PatientRecord } from "../src/components/patient-record";
import { RoleGate } from "../src/components/role-gate";
import { StaffPanel } from "../src/components/staff-panel";
import { TriageRecord } from "../src/components/triage-record";
import { roleLabels } from "../src/lib/labels";
import { currentProfile, demoVersion, enterAs, installBackend, listMails, listProfiles, restart, watchDemo, type Profile } from "./backend";
import Link, { demoRouter, usePathname } from "./next";

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

const purposes: Record<string, string> = {
  RECEPTION: "Cadastra o paciente e entrega a senha",
  NURSE: "Chama para a triagem e classifica o risco",
  DOCTOR: "Atende por ordem de gravidade",
  ADMIN: "Cuida da equipe e vê o movimento do plantão",
  PATIENT: "Acompanha a fila e consulta receitas",
};

function open(profile: string) {
  enterAs(profile);
  demoRouter.push("/painel");
}

function DemoBar({ path }: { path: string }) {
  const mails = listMails().filter((mail) => mail.open).length;
  const profiles = listProfiles();
  const current = currentProfile();
  return (
    <div className="demo demo-bar no-print">
      <p>Dados fictícios, só neste navegador.</p>
      <label>Ver como{" "}
        <select value={profiles.some((item) => item.id === current) ? current : ""} onChange={(event) => open(event.target.value)}>
          <option value="" disabled>Escolha</option>
          {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name} ({roleLabels[profile.role]})</option>)}
        </select>
      </label>
      <Link href="/" aria-current={path === "/" ? "page" : undefined}>Início</Link>
      <Link href="/chamadas" aria-current={path === "/chamadas" ? "page" : undefined}>Painel de chamadas</Link>
      <Link href="/emails" aria-current={path === "/emails" ? "page" : undefined}>E-mails ({mails})</Link>
      <button onClick={() => window.confirm("Recomeçar a demonstração? O que você fez será apagado.") && restart()}>Recomeçar</button>
    </div>
  );
}

function Start() {
  return (
    <main className="page demo-start">
      <div>
        <p className="brand">Hospital</p>
        <h1>Escolha por quem você quer entrar</h1>
        <p>Cada perfil vê só o que precisa para trabalhar. O plantão já começou, com pacientes na fila.</p>
      </div>
      <ul className="demo-profiles">
        {listProfiles().map((profile: Profile) => (
          <li key={profile.id}>
            <button onClick={() => open(profile.id)}>
              <span>{roleLabels[profile.role]}</span>
              <strong>{profile.name}</strong>
              <span>{purposes[profile.role]}</span>
            </button>
          </li>
        ))}
      </ul>
      <section aria-labelledby="live">
        <h2 id="live">Veja a fila ao vivo</h2>
        <p>Abra este arquivo em duas janelas, lado a lado, com um perfil em cada. O que você faz em uma aparece na outra, inclusive no <Link href="/chamadas">painel de chamadas</Link>.</p>
      </section>
      <section aria-labelledby="login">
        <h2 id="login">Teste a tela de acesso</h2>
        <p><Link href="/entrar">Abrir a tela de acesso</Link>. Use <strong>recepcao@hospital.test</strong>, qualquer senha e quaisquer 6 números. No sistema completo, a senha e o código são conferidos de verdade.</p>
      </section>
    </main>
  );
}

function Mails() {
  const mails = listMails();
  return (
    <main className="page">
      <h1>E-mails enviados</h1>
      <p>Nada é enviado de verdade: aqui ficam as mensagens que o paciente receberia.</p>
      {mails.length === 0 && <p>Nenhuma mensagem.</p>}
      <ul className="rows">
        {mails.map((mail) => (
          <li key={mail.id}>
            <div className="row-main"><strong className="break">{mail.to}</strong><span>Crie sua senha do Hospital</span></div>
            <div className="row-meta"><time dateTime={new Date(mail.at).toISOString()}>{dateTime.format(new Date(mail.at))}</time></div>
            <div className="row-actions">
              {mail.open ? <Link className="button button-quiet" href={`/ativar?${mail.token}`}>Abrir o link</Link> : <span className="hint">Link usado ou substituído</span>}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

const Access = ({ children }: { children: ReactNode }) => <main className="access"><p className="brand">Hospital</p>{children}</main>;

function panelPage(path: string): ReactNode {
  const [, , area, id] = path.split("/");
  switch (area) {
    case undefined: return <PanelPage />;
    case "senha": return <PasswordPage />;
    case "acessos": return <RoleGate role="PATIENT"><AccessLog /></RoleGate>;
    case "equipe": return <RoleGate role="ADMIN"><StaffPanel /></RoleGate>;
    case "auditoria": return <RoleGate role="ADMIN"><AuditPanel /></RoleGate>;
    case "pacientes": return id === "novo" ? <NewPatientPage /> : <RoleGate role="RECEPTION"><PatientRecord key={id} id={id!} /></RoleGate>;
    case "triagem": return <RoleGate role="NURSE"><TriageRecord key={id} id={id!} /></RoleGate>;
    case "atendimento": return <RoleGate role="DOCTOR"><CareRecord key={id} id={id!} /></RoleGate>;
    default: return <h1>Página não encontrada</h1>;
  }
}

function Screen({ path }: { path: string }) {
  if (path === "/chamadas") return <CallBoard />;
  if (path === "/emails") return <Mails />;
  if (path === "/entrar") return <Access><LoginFlow /></Access>;
  if (path === "/ativar") return <Access><ActivationForm /></Access>;
  // Trocar de perfil recria a tela, para nada do perfil anterior continuar visível
  if (path.startsWith("/painel")) return <PanelShell key={currentProfile()}>{panelPage(path)}</PanelShell>;
  return <Start />;
}

function Demo() {
  const path = usePathname();
  useSyncExternalStore(watchDemo, demoVersion);
  return <><DemoBar path={path} /><Screen path={path} /></>;
}

installBackend();
createRoot(document.getElementById("root")!).render(<Demo />);
