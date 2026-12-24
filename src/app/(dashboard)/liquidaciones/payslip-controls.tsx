"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PayslipStatus, RemunerationConceptType } from "@/types/database";
import {
  addPayslipAdjustment,
  changePayslipStatus,
  recalculatePayslip,
  type PayrollActionResult,
} from "./actions";

const adjustmentTypes: RemunerationConceptType[] = [
  "haber_imponible",
  "haber_no_imponible",
  "descuento_legal",
  "descuento_otro",
];

const typeLabels: Record<RemunerationConceptType, string> = {
  haber_imponible: "Bono imponible",
  haber_no_imponible: "Haber no imponible",
  descuento_legal: "Descuento legal",
  descuento_otro: "Otro descuento",
};

type VariableConcept = {
  id: string;
  nombre: string;
  tipo: RemunerationConceptType;
  monto_default: number;
};

export function PayslipControls({
  id,
  estado,
  concepts,
}: {
  id: string;
  estado: PayslipStatus;
  concepts: VariableConcept[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const [selectedConcept, setSelectedConcept] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<RemunerationConceptType>("haber_imponible");
  const [amount, setAmount] = useState("");

  async function run(action: () => Promise<PayrollActionResult>) {
    setPending(true);
    setMessage("");
    setWarning("");
    try {
      const result = await action();
      setMessage(result.message);
      setWarning(result.warning ?? "");
      if (result.success) router.refresh();
      return result;
    } finally {
      setPending(false);
    }
  }

  async function addAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const resultAction = () =>
      addPayslipAdjustment({
        id,
        concepto_id: String(form.get("concepto_id") ?? ""),
        descripcion: String(form.get("descripcion") ?? ""),
        tipo: type,
        monto: String(form.get("monto") ?? ""),
      });
    const result = await run(resultAction);
    if (result.success) {
      formElement.reset();
      setSelectedConcept("");
      setDescription("");
      setType("haber_imponible");
      setAmount("");
    }
  }

  return (
    <section className="worker-detail-card payslip-controls no-print">
      <h2>Acciones del borrador</h2>
      {message && <p className="worker-form-message" role="status">{message}</p>}
      {warning && <p className="worker-form-message payroll-warning" role="alert">{warning}</p>}
      <div className="worker-form-actions">
        <button
          className="button button-secondary"
          disabled={pending || estado !== "borrador"}
          onClick={() => void run(() => recalculatePayslip({ id }))}
          type="button"
        >
          Recalcular desde datos actuales
        </button>
        {estado === "borrador" && (
          <button
            className="button button-primary"
            disabled={pending}
            onClick={() => void run(() => changePayslipStatus({ id, accion: "emitir" }))}
            type="button"
          >
            Emitir
          </button>
        )}
        {estado === "emitida" && (
          <button
            className="button button-primary"
            disabled={pending}
            onClick={() => void run(() => changePayslipStatus({ id, accion: "pagar" }))}
            type="button"
          >
            Marcar como pagada
          </button>
        )}
        {(estado === "borrador" || estado === "emitida") && (
          <button
            className="button button-quiet"
            disabled={pending}
            onClick={() => void run(() => changePayslipStatus({ id, accion: "anular" }))}
            type="button"
          >
            Anular
          </button>
        )}
      </div>
      {estado === "borrador" && (
        <form className="management-create-form payslip-adjustment-form" onSubmit={addAdjustment}>
          <h3>Agregar ajuste puntual</h3>
          <label className="worker-field">
            Concepto variable (opcional)
            <select
              name="concepto_id"
              onChange={(event) => {
                const concept = concepts.find((item) => item.id === event.target.value);
                setSelectedConcept(event.target.value);
                if (concept) {
                  setDescription(concept.nombre);
                  setType(concept.tipo);
                  setAmount(String(concept.monto_default));
                }
              }}
              value={selectedConcept}
            >
              <option value="">Ajuste personalizado</option>
              {concepts.map((concept) => <option key={concept.id} value={concept.id}>{concept.nombre}</option>)}
            </select>
          </label>
          <label className="worker-field">
            Descripción
            <input
              maxLength={120}
              name="descripcion"
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Anticipo o bono extraordinario"
              required
              value={description}
            />
          </label>
          <label className="worker-field">
            Tipo
            <select
              disabled={Boolean(selectedConcept)}
              name="tipo"
              onChange={(event) => setType(event.target.value as RemunerationConceptType)}
              value={type}
            >
              {adjustmentTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
            </select>
          </label>
          <label className="worker-field">
            Monto (CLP)
            <input
              min="1"
              name="monto"
              onChange={(event) => setAmount(event.target.value)}
              required
              step="1"
              type="number"
              value={amount}
            />
          </label>
          <button className="button button-secondary" disabled={pending} type="submit">
            {pending ? "Recalculando..." : "Aplicar y recalcular"}
          </button>
        </form>
      )}
    </section>
  );
}
