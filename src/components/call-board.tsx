"use client";

import { useEffect, useRef, useState } from "react";
import { getPanelCalls } from "@/lib/api";
import type { PanelCall } from "@/lib/types";
import { useLive } from "@/lib/use-live";

const time = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const place = (call: PanelCall) => `${call.destination === "TRIAGE" ? "Triagem" : "Consultório"}, sala ${call.room}`;

function speak(call: PanelCall) {
  const digits = call.ticket.split("").join(" ");
  const message = new SpeechSynthesisUtterance(`Senha ${digits}. ${place(call)}.`);
  message.lang = "pt-BR";
  message.rate = 0.9;
  window.speechSynthesis.speak(message);
}

export function CallBoard() {
  const { data: calls, error } = useLive("call", getPanelCalls);
  const [voice, setVoice] = useState(false);
  const announced = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!calls) return;
    // Na primeira carga nada é falado: são chamadas que já aconteceram.
    const known = announced.current;
    announced.current = new Set(calls.map((call) => call.id));
    if (known && voice) [...calls].reverse().filter((call) => !known.has(call.id)).forEach(speak);
  }, [calls, voice]);

  const [latest, ...previous] = calls ?? [];
  return (
    <main className="board">
      <h1 className="sr-only">Chamadas</h1>
      <div aria-live="assertive" aria-atomic="true" className="board-now">
        {latest ? (
          <div key={latest.id} className="board-call">
            <p>Senha</p>
            <p className="board-ticket">{latest.ticket}</p>
            <p className="board-place">{place(latest)}</p>
          </div>
        ) : <p className="board-place">{calls ? "Aguarde a chamada da sua senha" : "Carregando…"}</p>}
      </div>
      {previous.length > 0 && (
        <section aria-labelledby="previous">
          <h2 id="previous">Últimas chamadas</h2>
          <ol>
            {previous.map((call) => (
              <li key={call.id}><strong>{call.ticket}</strong><span>{place(call)}</span><time dateTime={call.calledAt}>{time.format(new Date(call.calledAt))}</time></li>
            ))}
          </ol>
        </section>
      )}
      <footer>
        <button className="button" aria-pressed={voice} onClick={() => setVoice(!voice)}>
          {voice ? "Desligar chamada por voz" : "Ligar chamada por voz"}
        </button>
        <p role="status">{error && "Painel sem conexão. Se a sua vez demorar, procure a recepção."}</p>
      </footer>
    </main>
  );
}
