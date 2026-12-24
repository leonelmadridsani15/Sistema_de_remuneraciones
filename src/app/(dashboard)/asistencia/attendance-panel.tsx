"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { attendanceStatuses } from "@/lib/validations/attendance";
import { saveAttendanceBatch } from "./actions";

type WorkerAttendance = {
  id: string;
  name: string;
  rut: string;
  record: {
    turno_id: string | null;
    hora_entrada: string | null;
    hora_salida: string | null;
    estado: (typeof attendanceStatuses)[number];
    observacion: string | null;
    horas_extras: number;
  } | null;
};

type ShiftOption = {
  id: string;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  activo: boolean;
};

const statusLabels: Record<(typeof attendanceStatuses)[number], string> = {
  presente: "Presente",
  ausente: "Ausente",
  atraso: "Atraso",
  licencia: "Licencia",
  vacaciones: "Vacaciones",
  permiso: "Permiso",
};

export function AttendancePanel({
  date,
  workers,
  shifts,
}: {
  date: string;
  workers: WorkerAttendance[];
  shifts: ShiftOption[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selected = new Set(formData.getAll("selected_worker").map(String));
    const entries = workers
      .filter((worker) => selected.has(worker.id))
      .map((worker) => ({
        trabajador_id: worker.id,
        turno_id: String(formData.get(`shift_${worker.id}`) ?? ""),
        hora_entrada: String(formData.get(`start_${worker.id}`) ?? ""),
        hora_salida: String(formData.get(`end_${worker.id}`) ?? ""),
        estado: String(formData.get(`status_${worker.id}`) ?? "presente"),
        observacion: String(formData.get(`note_${worker.id}`) ?? ""),
        horas_extras: String(formData.get(`overtime_${worker.id}`) ?? ""),
      }));

    setPending(true);
    setMessage("");
    setSuccess(false);
    try {
      const result = await saveAttendanceBatch(date, entries);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="worker-card attendance-card" onSubmit={submit}>
      {message && <p className={`worker-form-message ${success ? "form-success" : ""}`} role={success ? "status" : "alert"}>{message}</p>}
      <p className="worker-no-contract">Marca una o varias filas para registrar o actualizar la asistencia de {date}.</p>
      <div className="worker-table-wrap">
        <table className="worker-table attendance-table">
          <thead>
            <tr><th>Sel.</th><th>Trabajador</th><th>Turno</th><th>Estado</th><th>Entrada</th><th>Salida</th><th>Horas extra</th><th>Observación</th></tr>
          </thead>
          <tbody>
            {workers.map((worker) => (
              <tr key={worker.id}>
                <td><input aria-label={`Seleccionar ${worker.name}`} defaultChecked={Boolean(worker.record)} name="selected_worker" type="checkbox" value={worker.id} /></td>
                <td className="worker-name-cell">{worker.name}<small className="attendance-rut">{worker.rut}</small></td>
                <td>
                  <select defaultValue={worker.record?.turno_id ?? ""} name={`shift_${worker.id}`}>
                    <option value="">Sin turno</option>
                    {shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.nombre}{shift.activo ? "" : " (inactivo)"}</option>)}
                  </select>
                </td>
                <td>
                  <select defaultValue={worker.record?.estado ?? "presente"} name={`status_${worker.id}`}>
                    {attendanceStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </td>
                <td><input aria-label={`Entrada de ${worker.name}`} defaultValue={worker.record?.hora_entrada?.slice(0, 5) ?? ""} name={`start_${worker.id}`} type="time" /></td>
                <td><input aria-label={`Salida de ${worker.name}`} defaultValue={worker.record?.hora_salida?.slice(0, 5) ?? ""} name={`end_${worker.id}`} type="time" /></td>
                <td><input aria-label={`Horas extra de ${worker.name}`} defaultValue={worker.record?.horas_extras ?? ""} min="0" name={`overtime_${worker.id}`} placeholder="Auto" step="0.25" type="number" /></td>
                <td><input aria-label={`Observación de ${worker.name}`} defaultValue={worker.record?.observacion ?? ""} maxLength={500} name={`note_${worker.id}`} /></td>
              </tr>
            ))}
            {workers.length === 0 && <tr><td className="worker-empty" colSpan={8}>No hay trabajadores activos para mostrar.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="worker-form-actions attendance-actions">
        <button className="button button-primary" disabled={pending || workers.length === 0} type="submit">{pending ? "Guardando..." : "Guardar seleccionados"}</button>
      </div>
    </form>
  );
}
