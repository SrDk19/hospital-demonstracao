"use client";

import { useEffect, useRef } from "react";

export type Issued = { name: string; password: string };

export function IssuedPassword({ issued, onClose }: { issued: Issued; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), [issued]);
  return (
    <div ref={box} tabIndex={-1} role="status" className="notice issued no-print">
      <div>
        <p>Senha temporária de <strong>{issued.name}</strong>. Anote agora: ela não será mostrada de novo.</p>
        <code>{issued.password}</code>
      </div>
      <button className="button button-quiet" onClick={onClose}>Já anotei</button>
    </div>
  );
}
