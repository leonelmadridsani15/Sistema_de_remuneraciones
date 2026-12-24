"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { FiniquitoCandidate } from "@/lib/finiquitos/server-data";
import {
  createFiniquitoDraft,
  simulateFiniquito,
  type FiniquitoActionResult,
} from "./actions";
import type { TerminationCause } from "@/types/database";
import { terminationCauseLabels } from "@/lib/finiquitos/labels";

const causes = Object.entries(terminationCauseLabels) as [TerminationCause, string][];

type PreviewResult = {
  key: string;
  result: FiniquitoActionResult;
};

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function FiniquitoForm({
  candidates,
  currentDate,
}: {
  candidates: FiniquitoCandidate[];
  currentDate: string;
}) {
  const router = useRouter();
  const [contractId, setContractId] = useState(candidates[0]?.contrato_id ?? "");
  const [fechaTermino, setFechaTermino] = useState(currentDate);
  const [causal, setCausal] = useState<TerminationCause>("renuncia_voluntaria_159_2");
  const [avisoPrevenido, setAvisoPrevenido] = useState(false);
  const [baseCalculo, setBaseCalculo] = useState(
    String(candidates[0]?.base_calculo_mensual ?? ""),
  );
  const [diasVacaciones, setDiasVacaciones] = useState("");
  const [otrosHaberes, setOtrosHaberes] = useState("0");
  const [descuentoAfc, setDescuentoAfc] = useState("0");
  const [otrosDescuentos, setOtrosDescuentos] = useState("0");
  const [observacion, setObservacion] = useState("");
  const [simulationPending, setSimulationPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewState, setPreviewState] = useState<PreviewResult | null>(null);
  const [message, setMessage] = useState("");

  const candidate = candidates.find((item) => item.contrato_id === contractId);
  const canDeductAfc = causal === "necesidades_empresa_161_1" &&
    candidate?.tipo_contrato === "indefinido";
  const formInput = useMemo(() => ({
    trabajador_id: candidate?.trabajador_id ?? "",
    contrato_id: candidate?.contrato_id ?? "",
    fecha_termino: fechaTermino,
    causal_termino: causal,
    aviso_previo_dado: avisoPrevenido,
    base_calculo_mensual: Number(baseCalculo),
    dias_vacaciones_pendientes: diasVacaciones.trim() === "" ? null : Number(diasVacaciones),
    otros_haberes: Number(otrosHaberes),
    descuentos_afc_empleador: canDeductAfc ? Number(descuentoAfc) : 0,
    otros_descuentos: Number(otrosDescuentos),
    observacion,
  }), [
    avisoPrevenido,
    baseCalculo,
    canDeductAfc,
    causal,
    candidate,
    descuentoAfc,
    diasVacaciones,
    fechaTermino,
    observacion,
    otrosDescuentos,
    otrosHaberes,
  ]);
  const formKey = JSON.stringify(formInput);
  const preview = previewState?.key === formKey ? previewState.result : null;
  const calculation = preview?.success ? preview.calculation : undefined;

  useEffect(() => {
    if (!candidate || !fechaTermino || !Number.isFinite(Number(baseCalculo)) || Number(baseCalculo) <= 0) {
      return;
    }

    let active = true;
    const timeout = window.setTimeout(async () => {
      setSimulationPending(true);
      try {
        const result = await simulateFiniquito(formInput);
        if (active) setPreviewState({ key: formKey, result });
      } catch {
        if (active) {
          setPreviewState({
            key: formKey,
            result: { success: false, message: "No se pudo actualizar la simulación." },
          });
        }
      } finally {
        if (active) setSimulationPending(false);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [baseCalculo, candidate, fechaTermino, formInput, formKey]);

  function changeContract(value: string) {
    const nextCandidate = candidates.find((item) => item.contrato_id === value);
    setContractId(value);
    setBaseCalculo(String(nextCandidate?.base_calculo_mensual ?? ""));
    setDescuentoAfc("0");
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!calculation || simulationPending) {
      setMessage("Espera a que la simulación termine correctamente antes de guardar.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const result = await createFiniquitoDraft(formInput);
      if (!result.success) {
        setMessage(
          result.errors ? `${result.message} ${Object.values(result.errors).join(" ")}` : result.message,
        );
        return;
      }
      if (!result.id) {
        setMessage("El borrador se guardó, pero no se recibió su identificador.");
        return;
      }
      router.push(`/finiquitos/${result.id}`);
      router.refresh();
    } catch {
      setMessage("No se pudo guardar el borrador. Intenta nuevamente.");
    } finally {
      setSaving(false);
    }
  }

  if (!candidates.length) {
    return (
      <section className="worker-card worker-company-required">
        <h2>No hay contratos vigentes disponibles</h2>
        <p>Para crear un finiquito se requiere un trabajador activo con contrato vigente que no sea a honorarios.</p>
      </section>
    );
  }

  return (
    <div className="finiquito-editor">
      <form className="worker-form" onSubmit={saveDraft}>
        <section className="worker-card worker-form-section">
          <div className="worker-section-heading">
            <h2>Datos del término</h2>
            <p>Selecciona al trabajador y confirma los antecedentes antes de guardar.</p>
          </div>
          <div className="worker-form-grid">
            <label className="worker-field worker-field-wide">
              Trabajador y contrato
              <select onChange={(event) => changeContract(event.target.value)} value={contractId}>
                {candidates.map((item) => (
                  <option key={item.contrato_id} value={item.contrato_id}>
                    {item.nombre} · {item.rut} · {item.tipo_contrato.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            {candidate && (
              <div className="finiquito-contract-facts">
                <span>Inicio del contrato</span>
                <strong>{candidate.fecha_inicio}</strong>
                <span>Sueldo base contractual</span>
                <strong>{money(candidate.sueldo_base)}</strong>
              </div>
            )}
            <label className="worker-field">
              Fecha de término
              <input
                max={currentDate}
                min={candidate?.fecha_inicio}
                onChange={(event) => setFechaTermino(event.target.value)}
                required
                type="date"
                value={fechaTermino}
              />
            </label>
            <label className="worker-field">
              Causal legal
              <select
                onChange={(event) => setCausal(event.target.value as TerminationCause)}
                value={causal}
              >
                {causes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="worker-checkbox worker-field-wide">
              <input
                checked={avisoPrevenido}
                onChange={(event) => setAvisoPrevenido(event.target.checked)}
                type="checkbox"
              />
              Se dio aviso previo de 30 días
            </label>
          </div>
        </section>

        <section className="worker-card worker-form-section">
          <div className="worker-section-heading">
            <h2>Bases y ajustes</h2>
            <p>La base se prellena con la última liquidación emitida/pagada o el sueldo base contractual.</p>
          </div>
          <div className="worker-form-grid">
            <label className="worker-field">
              Última remuneración mensual (CLP)
              <input
                min="1"
                onChange={(event) => setBaseCalculo(event.target.value)}
                required
                step="1"
                type="number"
                value={baseCalculo}
              />
            </label>
            <label className="worker-field">
              Días de vacaciones pendientes
              <input
                min="0"
                onChange={(event) => setDiasVacaciones(event.target.value)}
                placeholder="Automático: devengados menos tomados"
                step="0.01"
                type="number"
                value={diasVacaciones}
              />
            </label>
            <label className="worker-field">
              Otros haberes (CLP)
              <input
                min="0"
                onChange={(event) => setOtrosHaberes(event.target.value)}
                step="1"
                type="number"
                value={otrosHaberes}
              />
            </label>
            <label className="worker-field">
              Descuento AFC empleador (CLP)
              <input
                disabled={!canDeductAfc}
                min="0"
                onChange={(event) => setDescuentoAfc(event.target.value)}
                step="1"
                type="number"
                value={canDeductAfc ? descuentoAfc : "0"}
              />
            </label>
            <label className="worker-field">
              Otros descuentos (CLP)
              <input
                min="0"
                onChange={(event) => setOtrosDescuentos(event.target.value)}
                step="1"
                type="number"
                value={otrosDescuentos}
              />
            </label>
            <label className="worker-field worker-field-wide">
              Observación
              <textarea
                maxLength={2000}
                onChange={(event) => setObservacion(event.target.value)}
                rows={3}
                value={observacion}
              />
            </label>
          </div>
        </section>

        <section aria-live="polite" className="worker-card finiquito-preview">
          <div className="worker-section-heading">
            <h2>Vista previa</h2>
            <p>{simulationPending ? "Recalculando con datos del período…" : "Montos referenciales en pesos chilenos."}</p>
          </div>
          {preview && !preview.success && (
            <div className="worker-form-message" role="alert">
              <p>{preview.message}</p>
              {preview.errors && (
                <ul>
                  {Object.entries(preview.errors).map(([field, error]) => (
                    <li key={field}>{error}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {calculation && (
            <>
              <dl className="finiquito-preview-list">
                <div><dt>Años de servicio reconocidos (tope 11)</dt><dd>{calculation.anos_servicio}</dd></div>
                <div><dt>Vacaciones pendientes · {calculation.dias_vacaciones_pendientes.toFixed(2)} días</dt><dd>{money(calculation.monto_vacaciones_proporcionales)}</dd></div>
                <div><dt>Indemnización sustitutiva de aviso previo</dt><dd>{money(calculation.monto_mes_aviso)}</dd></div>
                <div><dt>Indemnización por años de servicio</dt><dd>{money(calculation.monto_anos_servicio)}</dd></div>
                <div><dt>Otros haberes</dt><dd>{money(calculation.otros_haberes)}</dd></div>
                <div><dt>Descuento AFC empleador</dt><dd>{money(calculation.descuentos_afc_empleador)}</dd></div>
                <div><dt>Otros descuentos</dt><dd>{money(calculation.otros_descuentos)}</dd></div>
                <div><dt>Total haberes</dt><dd>{money(calculation.total_haberes)}</dd></div>
                <div><dt>Total descuentos</dt><dd>{money(calculation.total_descuentos)}</dd></div>
                <div className="finiquito-preview-total"><dt>Total finiquito</dt><dd>{money(calculation.total_finiquito)}</dd></div>
              </dl>
            </>
          )}
          {!preview && !simulationPending && (
            <p className="worker-no-contract">Completa los datos para consultar la simulación y el valor UF del mes.</p>
          )}
          {message && <p className="worker-form-message" role="alert">{message}</p>}
          <div className="worker-form-actions">
            <button
              className="button button-primary"
              disabled={!calculation || simulationPending || saving}
              type="submit"
            >
              {saving ? "Guardando…" : "Guardar como borrador"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
