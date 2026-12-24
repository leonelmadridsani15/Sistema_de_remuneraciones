"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createWorker, updateWorker } from "./actions";
import type { Trabajador } from "@/types/database";
import {
  ACCOUNT_TYPE_OPTIONS,
  AFP_OPTIONS,
  type TrabajadorFormValues,
} from "@/lib/validations/trabajador";
import { formatRut, isValidRut } from "@/lib/utils/rut";

type Props = {
  initial?: Trabajador;
};

function FieldError({ message, id }: { message?: string; id: string }) {
  if (!message) return null;
  return (
    <span className="worker-field-error" id={id} role="alert">
      {message}
    </span>
  );
}

function readText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function WorkerForm({ initial }: Props) {
  const router = useRouter();
  const [health, setHealth] = useState<"Fonasa" | "Isapre">(
    initial?.sistema_salud ?? "Fonasa",
  );
  const [rut, setRut] = useState(initial?.rut ?? "");
  const [rutTouched, setRutTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const rutError =
    errors.rut ?? (rutTouched && rut.length > 0 && !isValidRut(rut) ? "Ingresa un RUT válido." : "");

  function onRutBlur() {
    setRutTouched(true);
    if (isValidRut(rut)) setRut(formatRut(rut));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setErrors({});

    const formData = new FormData(event.currentTarget);
    const input: TrabajadorFormValues = {
      rut: readText(formData, "rut"),
      nombres: readText(formData, "nombres"),
      apellido_paterno: readText(formData, "apellido_paterno"),
      apellido_materno: readText(formData, "apellido_materno"),
      fecha_nacimiento: readText(formData, "fecha_nacimiento"),
      email: readText(formData, "email"),
      telefono: readText(formData, "telefono"),
      direccion: readText(formData, "direccion"),
      afp: readText(formData, "afp") as TrabajadorFormValues["afp"],
      sistema_salud: readText(formData, "sistema_salud") as "Fonasa" | "Isapre",
      isapre_nombre: readText(formData, "isapre_nombre"),
      plan_isapre_uf: readText(formData, "plan_isapre_uf"),
      cargas_familiares: readText(formData, "cargas_familiares"),
      banco: readText(formData, "banco"),
      tipo_cuenta: readText(formData, "tipo_cuenta") as TrabajadorFormValues["tipo_cuenta"],
      numero_cuenta: readText(formData, "numero_cuenta"),
      activo: formData.has("activo"),
    };

    try {
      const result = initial
        ? await updateWorker(initial.id, input)
        : await createWorker(input);

      if (!result.success) {
        setMessage(result.message);
        setErrors(result.errors ?? {});
        return;
      }

      router.push(`/dashboard/trabajadores/${result.id}`);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="worker-form" onSubmit={onSubmit} noValidate>
      {message && (
        <p className="worker-form-message" role="alert">
          {message}
        </p>
      )}

      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Datos personales</h2>
          <p>Identificación e información de contacto del trabajador.</p>
        </div>
        <div className="worker-form-grid">
          <label className="worker-field">
            RUT <span aria-hidden="true">*</span>
            <input
              aria-describedby={rutError ? "rut-error" : undefined}
              aria-invalid={Boolean(rutError)}
              autoComplete="off"
              maxLength={12}
              name="rut"
              onBlur={onRutBlur}
              onChange={(event) => {
                setRut(event.currentTarget.value);
                setErrors((previous) => ({ ...previous, rut: "" }));
              }}
              placeholder="12.345.678-5"
              required
              value={rut}
            />
            <FieldError id="rut-error" message={rutError} />
          </label>
          <label className="worker-field">
            Nombres <span aria-hidden="true">*</span>
            <input defaultValue={initial?.nombres ?? ""} maxLength={100} name="nombres" required />
            <FieldError id="nombres-error" message={errors.nombres} />
          </label>
          <label className="worker-field">
            Apellido paterno <span aria-hidden="true">*</span>
            <input
              defaultValue={initial?.apellido_paterno ?? ""}
              maxLength={100}
              name="apellido_paterno"
              required
            />
            <FieldError id="apellido-paterno-error" message={errors.apellido_paterno} />
          </label>
          <label className="worker-field">
            Apellido materno
            <input
              defaultValue={initial?.apellido_materno ?? ""}
              maxLength={100}
              name="apellido_materno"
            />
            <FieldError id="apellido-materno-error" message={errors.apellido_materno} />
          </label>
          <label className="worker-field">
            Fecha de nacimiento
            <input
              defaultValue={initial?.fecha_nacimiento ?? ""}
              name="fecha_nacimiento"
              type="date"
            />
            <FieldError id="fecha-nacimiento-error" message={errors.fecha_nacimiento} />
          </label>
          <label className="worker-field">
            Correo electrónico
            <input
              autoComplete="email"
              defaultValue={initial?.email ?? ""}
              name="email"
              type="email"
            />
            <FieldError id="email-error" message={errors.email} />
          </label>
          <label className="worker-field">
            Teléfono
            <input
              autoComplete="tel"
              defaultValue={initial?.telefono ?? ""}
              name="telefono"
              type="tel"
            />
            <FieldError id="telefono-error" message={errors.telefono} />
          </label>
          <label className="worker-field worker-field-wide">
            Dirección
            <input
              autoComplete="street-address"
              defaultValue={initial?.direccion ?? ""}
              name="direccion"
            />
            <FieldError id="direccion-error" message={errors.direccion} />
          </label>
        </div>
      </section>

      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Previsión y salud</h2>
          <p>Antecedentes previsionales para la administración de remuneraciones.</p>
        </div>
        <div className="worker-form-grid">
          <label className="worker-field">
            AFP
            <select defaultValue={initial?.afp ?? ""} name="afp">
              <option value="">Seleccionar AFP</option>
              {AFP_OPTIONS.map((afp) => (
                <option key={afp} value={afp}>
                  {afp}
                </option>
              ))}
            </select>
            <FieldError id="afp-error" message={errors.afp} />
          </label>
          <label className="worker-field">
            Sistema de salud <span aria-hidden="true">*</span>
            <select
              name="sistema_salud"
              onChange={(event) => setHealth(event.currentTarget.value as "Fonasa" | "Isapre")}
              value={health}
            >
              <option value="Fonasa">Fonasa</option>
              <option value="Isapre">Isapre</option>
            </select>
            <FieldError id="sistema-salud-error" message={errors.sistema_salud} />
          </label>
          <label className="worker-field">
            Nombre de Isapre
            <input
              defaultValue={initial?.isapre_nombre ?? ""}
              disabled={health !== "Isapre"}
              name="isapre_nombre"
            />
            <FieldError id="isapre-nombre-error" message={errors.isapre_nombre} />
          </label>
          <label className="worker-field">
            Plan Isapre (UF)
            <input
              defaultValue={initial?.plan_isapre_uf ?? 0}
              disabled={health !== "Isapre"}
              min="0"
              name="plan_isapre_uf"
              step="0.001"
              type="number"
            />
            <FieldError id="plan-isapre-uf-error" message={errors.plan_isapre_uf} />
          </label>
          <label className="worker-field">
            Cargas familiares
            <input
              defaultValue={initial?.cargas_familiares ?? 0}
              min="0"
              name="cargas_familiares"
              step="1"
              type="number"
            />
            <FieldError id="cargas-familiares-error" message={errors.cargas_familiares} />
          </label>
        </div>
      </section>

      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Datos bancarios</h2>
          <p>Información opcional para registrar la cuenta de pago del trabajador.</p>
        </div>
        <div className="worker-form-grid">
          <label className="worker-field">
            Banco
            <input defaultValue={initial?.banco ?? ""} name="banco" />
            <FieldError id="banco-error" message={errors.banco} />
          </label>
          <label className="worker-field">
            Tipo de cuenta
            <select defaultValue={initial?.tipo_cuenta ?? ""} name="tipo_cuenta">
              <option value="">Seleccionar tipo de cuenta</option>
              {ACCOUNT_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <FieldError id="tipo-cuenta-error" message={errors.tipo_cuenta} />
          </label>
          <label className="worker-field">
            Número de cuenta
            <input
              defaultValue={initial?.numero_cuenta ?? ""}
              inputMode="numeric"
              name="numero_cuenta"
            />
            <FieldError id="numero-cuenta-error" message={errors.numero_cuenta} />
          </label>
        </div>
      </section>

      <label className="worker-checkbox">
        <input defaultChecked={initial?.activo ?? true} name="activo" type="checkbox" />
        <span>Trabajador activo</span>
      </label>

      <div className="worker-form-actions">
        <button className="button button-primary" disabled={pending} type="submit">
          {pending ? "Guardando…" : initial ? "Guardar cambios" : "Crear trabajador"}
        </button>
        <button
          className="button button-secondary"
          disabled={pending}
          onClick={() => router.back()}
          type="button"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
