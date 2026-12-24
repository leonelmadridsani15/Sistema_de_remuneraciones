"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PayslipStatus } from "@/types/database";
import {
  changePayrollPeriodStatus,
  generatePayrollPeriod,
  type PayrollActionResult,
} from "./actions";

export type PayslipRow = {
  id: string;
  trabajador_id: string;
  trabajador: string;
  rut: string;
  sueldo_base: number;
  total_haberes: number;
  total_descuentos: number;
  sueldo_liquido: number;
  estado: PayslipStatus;
};

const statusLabels: Record<PayslipStatus, string> = {
  borrador: "Borrador",
  emitida: "Emitida",
  pagada: "Pagada",
  anulada: "Anulada",
};

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function PayrollPanel({
  periodo,
  rows,
}: {
  periodo: string;
  rows: PayslipRow[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");

  async function run(action: () => Promise<PayrollActionResult>) {
    setPending(true);
    setMessage("");
    setWarning("");
    try {
      const result = await action();
      setMessage(result.message);
      setWarning(result.warning ?? "");
      if (result.success) router.refresh();
    } finally {
      setPending(false);
    }
  }

  const draftCount = rows.filter((row) => row.estado === "borrador").length;
  const emittedCount = rows.filter((row) => row.estado === "emitida").length;

  return (
    <section className="worker-card payroll-panel">
      {message && <p className="worker-form-message" role="status">{message}</p>}
      {warning && <p className="worker-form-message payroll-warning" role="alert">{warning}</p>}
      <div className="payroll-toolbar">
        <form className="payroll-period-form" method="get">
          <label className="worker-field">
            Período
            <input defaultValue={periodo} name="periodo" type="month" />
          </label>
          <button className="button button-secondary" type="submit">Ver período</button>
        </form>
        <div className="worker-form-actions">
          <Link className="button button-secondary" href={`/liquidaciones/parametros?periodo=${encodeURIComponent(periodo)}`}>
            Parámetros del mes
          </Link>
          <Link className="button button-secondary" href="/liquidaciones/conceptos">Conceptos</Link>
          <button
            className="button button-primary"
            disabled={pending}
            onClick={() => void run(() => generatePayrollPeriod({ periodo }))}
            type="button"
          >
            {pending ? "Procesando..." : "Generar / Recalcular Mes Automático"}
          </button>
        </div>
      </div>
      <div className="payroll-bulk-actions">
        <span>{draftCount} borrador(es) · {emittedCount} emitida(s)</span>
        <div className="worker-form-actions">
          <button
            className="button button-quiet"
            disabled={pending || draftCount === 0}
            onClick={() => void run(() => changePayrollPeriodStatus({ periodo, accion: "emitir" }))}
            type="button"
          >
            Emitir borradores
          </button>
          <button
            className="button button-quiet"
            disabled={pending || emittedCount === 0}
            onClick={() => void run(() => changePayrollPeriodStatus({ periodo, accion: "pagar" }))}
            type="button"
          >
            Marcar emitidas como pagadas
          </button>
          <button
            className="button button-quiet"
            disabled={pending || draftCount + emittedCount === 0}
            onClick={() => void run(() => changePayrollPeriodStatus({ periodo, accion: "anular" }))}
            type="button"
          >
            Anular
          </button>
        </div>
      </div>
      <div className="worker-table-wrap">
        <table className="worker-table payroll-table">
          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Sueldo base</th>
              <th>Haberes</th>
              <th>Descuentos</th>
              <th>Líquido</th>
              <th>Estado</th>
              <th>Comprobante</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="worker-name-cell">{row.trabajador}<small className="attendance-rut">{row.rut}</small></td>
                <td>{money(row.sueldo_base)}</td>
                <td>{money(row.total_haberes)}</td>
                <td>{money(row.total_descuentos)}</td>
                <td><strong>{money(row.sueldo_liquido)}</strong></td>
                <td><span className={`absence-status absence-status-${row.estado}`}>{statusLabels[row.estado]}</span></td>
                <td><Link className="payroll-view-link" href={`/liquidaciones/${row.id}`}>Ver detalle</Link></td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td className="worker-empty" colSpan={7}>No hay liquidaciones para este período. Configura los parámetros y genera el mes.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
