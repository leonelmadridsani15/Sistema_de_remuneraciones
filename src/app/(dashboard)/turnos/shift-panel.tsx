"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { saveShift, toggleShift } from "./actions";
import type { Turno } from "@/types/database";

export function ShiftPanel({ shifts }: { shifts: Turno[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    try {
      const result = await saveShift(new FormData(form));
      if (!result.success) {
        setMessage(result.message);
        return;
      }
      form.reset();
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function changeActive(shift: Turno) {
    setPending(true);
    setMessage("");
    try {
      const result = await toggleShift(shift.id, !shift.activo);
      if (!result.success) {
        setMessage(result.message);
        return;
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="worker-detail-grid">
      <section className="worker-detail-card">
        <h2>Crear turno</h2>
        {message && <p className="worker-form-message" role="alert">{message}</p>}
        <form className="management-create-form" onSubmit={submit}>
          <label className="worker-field">Nombre del turno<input maxLength={100} name="nombre" placeholder="Turno Mañana" required /></label>
          <div className="worker-form-grid">
            <label className="worker-field">Entrada<input name="hora_entrada" required type="time" /></label>
            <label className="worker-field">Salida<input name="hora_salida" required type="time" /></label>
          </div>
          <label className="worker-field">Minutos de colación<input defaultValue={60} max={240} min={0} name="minutos_colacion" required type="number" /></label>
          <input name="id" type="hidden" value="" />
          <button className="button button-primary" disabled={pending} type="submit">{pending ? "Guardando..." : "Crear turno"}</button>
        </form>
      </section>
      <section className="worker-detail-card">
        <h2>Turnos de la empresa</h2>
        <div className="management-list">
          {shifts.map((shift) => (
            <details className="management-row" key={shift.id}>
              <summary>
                <strong>{shift.nombre}</strong>
                <span>{shift.activo ? "Activo" : "Inactivo"} · {shift.hora_entrada.slice(0, 5)}–{shift.hora_salida.slice(0, 5)}</span>
              </summary>
              <form className="management-edit-form" onSubmit={submit}>
                <input name="id" type="hidden" value={shift.id} />
                <label className="worker-field">Nombre<input defaultValue={shift.nombre} maxLength={100} name="nombre" required /></label>
                <div className="worker-form-grid">
                  <label className="worker-field">Entrada<input defaultValue={shift.hora_entrada.slice(0, 5)} name="hora_entrada" required type="time" /></label>
                  <label className="worker-field">Salida<input defaultValue={shift.hora_salida.slice(0, 5)} name="hora_salida" required type="time" /></label>
                </div>
                <label className="worker-field">Minutos de colación<input defaultValue={shift.minutos_colacion} max={240} min={0} name="minutos_colacion" required type="number" /></label>
                <div className="worker-form-actions">
                  <button className="button button-secondary" disabled={pending} type="submit">Guardar cambios</button>
                  <button className="button button-quiet" disabled={pending} onClick={() => changeActive(shift)} type="button">{shift.activo ? "Desactivar" : "Activar"}</button>
                </div>
              </form>
            </details>
          ))}
          {shifts.length === 0 && <p className="worker-no-contract">Aún no hay turnos definidos.</p>}
        </div>
      </section>
    </div>
  );
}
