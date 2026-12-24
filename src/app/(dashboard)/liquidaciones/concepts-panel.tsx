"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ConceptoRemuneracion, RemunerationConceptType } from "@/types/database";
import { saveRemunerationConcept, setRemunerationConceptActive } from "./actions";

const conceptTypes: RemunerationConceptType[] = [
  "haber_imponible",
  "haber_no_imponible",
  "descuento_legal",
  "descuento_otro",
];

const typeLabels: Record<RemunerationConceptType, string> = {
  haber_imponible: "Haber imponible",
  haber_no_imponible: "Haber no imponible",
  descuento_legal: "Descuento legal",
  descuento_otro: "Otro descuento",
};

export function ConceptsPanel({ concepts }: { concepts: ConceptoRemuneracion[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setMessage("");
    try {
      const result = await saveRemunerationConcept({
        id: String(form.get("id") ?? ""),
        codigo: String(form.get("codigo") ?? ""),
        nombre: String(form.get("nombre") ?? ""),
        tipo: String(form.get("tipo") ?? ""),
        monto_default: String(form.get("monto_default") ?? ""),
        es_fijo: form.has("es_fijo"),
        activo: form.has("activo"),
      });
      setMessage(result.message);
      if (result.success) {
        formElement.reset();
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  async function toggleActive(concept: ConceptoRemuneracion) {
    setPending(true);
    setMessage("");
    try {
      const result = await setRemunerationConceptActive({
        id: concept.id,
        activo: !concept.activo,
      });
      setMessage(result.message);
      if (result.success) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="worker-detail-grid">
      <section className="worker-detail-card">
        <h2>Crear concepto</h2>
        {message && <p className="worker-form-message" role="status">{message}</p>}
        <form className="management-create-form" onSubmit={save}>
          <input name="id" type="hidden" value="" />
          <label className="worker-field">Código<input maxLength={50} name="codigo" required /></label>
          <label className="worker-field">Nombre<input maxLength={100} name="nombre" required /></label>
          <label className="worker-field">
            Tipo
            <select defaultValue="haber_no_imponible" name="tipo">
              {conceptTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
            </select>
          </label>
          <label className="worker-field">
            Monto por período (CLP)
            <input min="0" name="monto_default" required step="1" type="number" />
          </label>
          <label className="worker-checkbox"><input name="es_fijo" type="checkbox" />Aplicar automáticamente a todos los trabajadores</label>
          <label className="worker-checkbox"><input defaultChecked name="activo" type="checkbox" />Activo</label>
          <button className="button button-primary" disabled={pending} type="submit">Guardar concepto</button>
        </form>
        <p className="worker-no-contract">
          Los conceptos fijos activos se aplican a cada liquidación. Los conceptos variables quedan disponibles para ajustes individuales.
        </p>
      </section>
      <section className="worker-detail-card">
        <h2>Conceptos configurados</h2>
        <div className="management-list">
          {concepts.map((concept) => (
            <details className="management-row" key={concept.id}>
              <summary>
                <strong>{concept.nombre}</strong>
                <span>{typeLabels[concept.tipo]} · {concept.es_fijo ? "Fijo" : "Variable"} · {concept.activo ? "Activo" : "Inactivo"}</span>
              </summary>
              <form className="management-edit-form" onSubmit={save}>
                <input name="id" type="hidden" value={concept.id} />
                <label className="worker-field">Código<input defaultValue={concept.codigo} maxLength={50} name="codigo" required /></label>
                <label className="worker-field">Nombre<input defaultValue={concept.nombre} maxLength={100} name="nombre" required /></label>
                <label className="worker-field">
                  Tipo
                  <select defaultValue={concept.tipo} name="tipo">
                    {conceptTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
                  </select>
                </label>
                <label className="worker-field">
                  Monto por período (CLP)
                  <input defaultValue={concept.monto_default} min="0" name="monto_default" required step="1" type="number" />
                </label>
                <label className="worker-checkbox"><input defaultChecked={concept.es_fijo} name="es_fijo" type="checkbox" />Aplicar automáticamente</label>
                <label className="worker-checkbox"><input defaultChecked={concept.activo} name="activo" type="checkbox" />Activo</label>
                <div className="worker-form-actions">
                  <button className="button button-secondary" disabled={pending} type="submit">Guardar cambios</button>
                  <button className="button button-quiet" disabled={pending} onClick={() => void toggleActive(concept)} type="button">
                    {concept.activo ? "Desactivar" : "Activar"}
                  </button>
                </div>
              </form>
            </details>
          ))}
          {!concepts.length && <p className="worker-no-contract">Todavía no hay conceptos configurados.</p>}
        </div>
      </section>
    </div>
  );
}
