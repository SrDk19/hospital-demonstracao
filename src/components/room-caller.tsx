"use client";

import { useSyncExternalStore } from "react";

const ROOM_KEY = "room";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = () => localStorage.getItem(ROOM_KEY) ?? "";
const save = (room: string) => {
  localStorage.setItem(ROOM_KEY, room);
  listeners.forEach((listener) => listener());
};

/** A sala fica guardada neste computador. */
export const useRoom = (): string => useSyncExternalStore(subscribe, read, () => "");

export function roomNumber(room: string): number | null {
  const number = Number(room);
  return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null;
}

export const ROOM_REQUIRED = "Informe a sua sala, de 1 a 99, antes de chamar.";

type Props = { busy: boolean; disabled: boolean; onCall: () => void };

export function RoomCaller({ busy, disabled, onCall }: Props) {
  const room = useRoom();
  return (
    <div className="caller">
      <label htmlFor="room">Minha sala</label>
      <input id="room" inputMode="numeric" maxLength={2} value={room} autoComplete="off"
        onChange={(event) => save(event.target.value.replace(/\D/g, ""))} />
      <button className="button" disabled={busy || disabled} onClick={onCall}>{busy ? "Chamando…" : "Chamar próximo"}</button>
    </div>
  );
}
