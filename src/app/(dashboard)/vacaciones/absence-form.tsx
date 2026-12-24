"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  absenceTypes,
  calculateWorkingDays,
} from "@/lib/validations/absence";
import { createAbsenceRequest } from "./actions";

export type AbsenceWorkerOption = {
  id: string;
  name: string;
  rut: string;
};

const typeLabels: Record<(typeof absenceTypes)[number], string> = {
  vacaciones: "Vacaciones",
  licencia_medica: "Licencia médica",
  permiso_con_goce: "Permiso con goce",
  permiso_sin_goce: "Permiso sin goce",
  dia_administrativo: "Día administrativo",
};

export function AbsenceForm({
  today,
  workers,
}: {
  today: string;
  workers: AbsenceWorkerOption[];
}) {
  const router = useRouter();
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [days, setDays] = useState(1);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  function updateDates(nextStart: string, nextEnd: string) {
    setStart(nextStart);
    setEnd(nextEnd);
    setDays(calculateWorkingDays(nextStart, nextEnd));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setMessage("");
    setErrors({});
    try {
      const result = await createAbsenceRequest({
        trabajador_id: String(form.get("trabajador_id") ?? ""),
        tipo: String(form.get("tipo") ?? ""),
        fecha_inicio: start,
        fecha_fin: end,
        dias_habiles: days,
        motivo: String(form.get("motivo") ?? ""),
      });
      setMessage(result.message);
      setErrors(result.errors ?? {});
      if (result.success) {
        formElement.reset();
        setStart(today);
        setEnd(today);
        setDays(1);
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="worker-detail-card absence-create-card">
      <h2>Nueva solicitud</h2>
      {message && <p className="worker-form-message" role="alert">{message}</p>}
      <form className="management-create-form" onSubmit={submit}>
        <label className="worker-field">
          Trabajador
          <select name="trabajador_id" required defaultValue="">
            <option disabled value="">Selecciona un trabajador</option>
            {workers.map((worker) => (
              <option key={worker.id} value={worker.id}>{worker.name} · {worker.rut}</option>
            ))}
          </select>
          {errors.trabajador_id && <small className="worker-field-error">{errors.trabajador_id}</small>}
        </label>
        <label className="worker-field">
          Tipo de ausencia
          <select name="tipo" required defaultValue="vacaciones">
            {absenceTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
          </select>
          {errors.tipo && <small className="worker-field-error">{errors.tipo}</small>}
        </label>
        <div className="worker-form-grid">
          <label className="worker-field">
            Fecha de inicio
            <input
              name="fecha_inicio"
              onChange={(event) => updateDates(event.target.value, end)}
              required
              type="date"
              value={start}
            />
            {errors.fecha_inicio && <small className="worker-field-error">{errors.fecha_inicio}</small>}
          </label>
          <label className="worker-field">
            Fecha de término
            <input
              name="fecha_fin"
              onChange={(event) => updateDates(start, event.target.value)}
              required
              type="date"
              value={end}
            />
            {errors.fecha_fin && <small className="worker-field-error">{errors.fecha_fin}</small>}
          </label>
        </div>
        <label className="worker-field">
          Días hábiles
          <input
            max="500"
            min="0.01"
            name="dias_habiles"
            onChange={(event) => setDays(Number(event.target.value) || 0)}
            required
            step="0.01"
            type="number"
            value={days}
          />
          <small>Estimación automática sin sábados ni domingos; puedes ajustarla.</small>
          {errors.dias_habiles && <small className="worker-field-error">{errors.dias_habiles}</small>}
        </label>
        <label className="worker-field">
          Motivo (opcional)
          <textarea maxLength={1000} name="motivo" rows={3} />
          {errors.motivo && <small className="worker-field-error">{errors.motivo}</small>}
        </label>
        <button className="button button-primary" disabled={pending || workers.length === 0} type="submit">
          {pending ? "Guardando..." : "Registrar solicitud"}
        </button>
        {workers.length === 0 && <p className="worker-no-contract">No hay trabajadores activos para crear solicitudes.</p>}
      </form>
    </section>
  );
}
