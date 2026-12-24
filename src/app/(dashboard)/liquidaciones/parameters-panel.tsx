"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ParametroPrevisional } from "@/types/database";
import { savePayrollParameters } from "./actions";

export function ParametersPanel({
  periodo,
  parameter,
  history,
}: {
  periodo: string;
  parameter: ParametroPrevisional | null;
  history: ParametroPrevisional[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setErrors({});
    try {
      const result = await savePayrollParameters({
        periodo: String(form.get("periodo") ?? ""),
        sueldo_minimo: String(form.get("sueldo_minimo") ?? ""),
        valor_uf: String(form.get("valor_uf") ?? ""),
        valor_utm: String(form.get("valor_utm") ?? ""),
        tope_imponible_afp_uf: String(form.get("tope_imponible_afp_uf") ?? ""),
        tope_imponible_afc_uf: String(form.get("tope_imponible_afc_uf") ?? ""),
        sis_porcentaje: String(form.get("sis_porcentaje") ?? ""),
      });
      setMessage(result.message);
      setErrors(result.errors ?? {});
      if (result.success) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="worker-detail-grid payroll-settings-grid">
      <section className="worker-detail-card">
        <h2>Parámetros previsionales</h2>
        <p className="worker-no-contract">
          Estos valores pertenecen a la empresa y al mes seleccionado. Confírmalos con la fuente oficial antes de generar remuneraciones.
        </p>
        {message && <p className="worker-form-message" role="status">{message}</p>}
        <form className="management-create-form payroll-settings-form" onSubmit={submit}>
          <label className="worker-field">
            Período
            <input defaultValue={periodo} name="periodo" required type="month" />
            {errors.periodo && <small className="worker-field-error">{errors.periodo}</small>}
          </label>
          <label className="worker-field">
            Sueldo mínimo (CLP)
            <input
              defaultValue={parameter?.sueldo_minimo ?? ""}
              min="1"
              name="sueldo_minimo"
              required
              step="1"
              type="number"
            />
            {errors.sueldo_minimo && <small className="worker-field-error">{errors.sueldo_minimo}</small>}
          </label>
          <div className="worker-form-grid">
            <label className="worker-field">
              Valor UF (CLP)
              <input defaultValue={parameter?.valor_uf ?? ""} min="0.01" name="valor_uf" required step="0.01" type="number" />
              {errors.valor_uf && <small className="worker-field-error">{errors.valor_uf}</small>}
            </label>
            <label className="worker-field">
              Valor UTM (CLP)
              <input defaultValue={parameter?.valor_utm ?? ""} min="0.01" name="valor_utm" required step="0.01" type="number" />
              {errors.valor_utm && <small className="worker-field-error">{errors.valor_utm}</small>}
            </label>
          </div>
          <div className="worker-form-grid">
            <label className="worker-field">
              Tope AFP / Salud (UF)
              <input
                defaultValue={parameter?.tope_imponible_afp_uf ?? 84.3}
                min="0.01"
                name="tope_imponible_afp_uf"
                required
                step="0.001"
                type="number"
              />
              {errors.tope_imponible_afp_uf && <small className="worker-field-error">{errors.tope_imponible_afp_uf}</small>}
            </label>
            <label className="worker-field">
              Tope AFC (UF)
              <input
                defaultValue={parameter?.tope_imponible_afc_uf ?? 126.6}
                min="0.01"
                name="tope_imponible_afc_uf"
                required
                step="0.001"
                type="number"
              />
              {errors.tope_imponible_afc_uf && <small className="worker-field-error">{errors.tope_imponible_afc_uf}</small>}
            </label>
          </div>
          <label className="worker-field">
            SIS empleador (%)
            <input
              defaultValue={parameter?.sis_porcentaje ?? 1.78}
              min="0"
              max="100"
              name="sis_porcentaje"
              required
              step="0.001"
              type="number"
            />
            <small>Aporte de cargo del empleador; no se descuenta del sueldo líquido.</small>
            {errors.sis_porcentaje && <small className="worker-field-error">{errors.sis_porcentaje}</small>}
          </label>
          <button className="button button-primary" disabled={pending} type="submit">
            {pending ? "Guardando..." : "Guardar parámetros"}
          </button>
        </form>
      </section>
      <section className="worker-detail-card">
        <h2>Períodos guardados</h2>
        {history.length ? (
          <div className="management-list">
            {history.map((item) => (
              <a
                className="management-row payroll-period-link"
                href={`/liquidaciones/parametros?periodo=${encodeURIComponent(item.periodo)}`}
                key={item.id}
              >
                <strong>{item.periodo}</strong>
                <span>
                  {item.valor_uf ? `UF ${Number(item.valor_uf).toLocaleString("es-CL")}` : "Faltan valores"}
                </span>
              </a>
            ))}
          </div>
        ) : (
          <p className="worker-no-contract">Aún no hay parámetros guardados.</p>
        )}
      </section>
    </div>
  );
}
