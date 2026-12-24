"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AbsenceStatus, AbsenceType } from "@/types/database";
import { cancelAbsenceRequest, resolveAbsenceRequest } from "./actions";

export type AbsenceListItem = {
  id: string;
  trabajador_id: string;
  trabajador_nombre: string;
  trabajador_rut: string;
  tipo: AbsenceType;
  fecha_inicio: string;
  fecha_fin: string;
  dias_habiles: number;
  estado: AbsenceStatus;
  motivo: string | null;
  observacion_admin: string | null;
  created_at: string;
};

const typeLabels: Record<AbsenceType, string> = {
  vacaciones: "Vacaciones",
  licencia_medica: "Licencia médica",
  permiso_con_goce: "Permiso con goce",
  permiso_sin_goce: "Permiso sin goce",
  dia_administrativo: "Día administrativo",
};

const statusLabels: Record<AbsenceStatus, string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
};

export function AbsencePanel({ requests }: { requests: AbsenceListItem[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState("");
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");

  async function resolve(id: string, decision: "aprobada" | "rechazada", form: FormData) {
    setPendingId(id);
    setMessage("");
    setWarning("");
    try {
      const result = await resolveAbsenceRequest({
        id,
        decision,
        observacion_admin: String(form.get("observacion_admin") ?? ""),
        sincronizar_asistencia: form.has("sincronizar_asistencia"),
      });
      setMessage(result.message);
      setWarning(result.warning ?? "");
      if (result.success) router.refresh();
    } finally {
      setPendingId("");
    }
  }

  async function cancel(id: string) {
    setPendingId(id);
    setMessage("");
    setWarning("");
    try {
      const result = await cancelAbsenceRequest({ id });
      setMessage(result.message);
      if (result.success) router.refresh();
    } finally {
      setPendingId("");
    }
  }

  return (
    <section className="worker-detail-card absence-list-card">
      <h2>Solicitudes</h2>
      {message && <p className="worker-form-message" role="status">{message}</p>}
      {warning && <p className="worker-form-message absence-warning" role="alert">{warning}</p>}
      {requests.length ? (
        <div className="management-list">
          {requests.map((request) => (
            <article className="absence-request" key={request.id}>
              <div className="absence-request-heading">
                <div>
                  <Link href={`/trabajadores/${request.trabajador_id}`}>
                    <strong>{request.trabajador_nombre}</strong>
                  </Link>
                  <small>{request.trabajador_rut}</small>
                </div>
                <span className={`absence-status absence-status-${request.estado}`}>
                  {statusLabels[request.estado]}
                </span>
              </div>
              <dl className="worker-data-list absence-request-details">
                <div><dt>Tipo</dt><dd>{typeLabels[request.tipo]}</dd></div>
                <div><dt>Fechas</dt><dd>{request.fecha_inicio} al {request.fecha_fin}</dd></div>
                <div><dt>Días hábiles</dt><dd>{Number(request.dias_habiles).toFixed(2)}</dd></div>
              </dl>
              {request.motivo && <p className="absence-note"><strong>Motivo:</strong> {request.motivo}</p>}
              {request.observacion_admin && <p className="absence-note"><strong>Observación:</strong> {request.observacion_admin}</p>}

              {request.estado === "pendiente" && (
                <form
                  className="absence-resolution"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void resolve(request.id, "aprobada", form);
                  }}
                >
                  <label className="worker-field">
                    Observación de administración
                    <textarea maxLength={1000} name="observacion_admin" rows={2} />
                  </label>
                  <label className="absence-sync-option">
                    <input defaultChecked name="sincronizar_asistencia" type="checkbox" />
                    Crear registros de asistencia faltantes al aprobar
                  </label>
                  <div className="worker-form-actions">
                    <button className="button button-primary" disabled={pendingId === request.id} type="submit">
                      Aprobar
                    </button>
                    <button
                      className="button button-secondary"
                      disabled={pendingId === request.id}
                      onClick={(event) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget.form ?? undefined);
                        void resolve(request.id, "rechazada", form);
                      }}
                      type="button"
                    >
                      Rechazar
                    </button>
                    <button
                      className="button button-quiet"
                      disabled={pendingId === request.id}
                      onClick={() => void cancel(request.id)}
                      type="button"
                    >
                      Cancelar solicitud
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="worker-no-contract">No hay solicitudes que coincidan con los filtros.</p>
      )}
    </section>
  );
}
