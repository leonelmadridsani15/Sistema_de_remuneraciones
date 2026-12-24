"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Empresa } from "@/types/database";
import { formatRut, isValidRut } from "@/lib/utils/rut";
import { updateCompanySettings } from "./actions";

type SettingsFields = Pick<
  Empresa,
  | "razon_social"
  | "rut"
  | "giro"
  | "direccion"
  | "comuna"
  | "ciudad"
  | "telefono"
  | "email_rrhh"
  | "representante_legal_nombre"
  | "representante_legal_rut"
  | "mutual_seguridad"
  | "jornada_semanal_hrs"
  | "dia_pago_habitual"
  | "mostrar_logo_documentos"
>;

function readText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function FieldError({ message, id }: { message?: string; id: string }) {
  if (!message) return null;
  return (
    <span className="worker-field-error" id={id} role="alert">
      {message}
    </span>
  );
}

export function CompanySettingsForm({ initial }: { initial: SettingsFields }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setErrors({});
    setSuccess(false);

    try {
      const result = await updateCompanySettings({
        razon_social: readText(formData, "razon_social"),
        rut: readText(formData, "rut"),
        giro: readText(formData, "giro"),
        direccion: readText(formData, "direccion"),
        comuna: readText(formData, "comuna"),
        ciudad: readText(formData, "ciudad"),
        telefono: readText(formData, "telefono"),
        email_rrhh: readText(formData, "email_rrhh"),
        representante_legal_nombre: readText(formData, "representante_legal_nombre"),
        representante_legal_rut: readText(formData, "representante_legal_rut"),
        mutual_seguridad: readText(formData, "mutual_seguridad"),
        jornada_semanal_hrs: readText(formData, "jornada_semanal_hrs"),
        dia_pago_habitual: readText(formData, "dia_pago_habitual"),
        mostrar_logo_documentos: formData.get("mostrar_logo_documentos") === "on",
      });

      setMessage(result.message);
      if (!result.success) {
        setErrors(result.errors ?? {});
        return;
      }

      setSuccess(true);
      router.refresh();
    } catch {
      setMessage("No se pudieron guardar los cambios. Revisa tu conexión e inténtalo nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="company-settings-form" onSubmit={onSubmit} noValidate>
      {message && (
        <p
          className={`worker-form-message ${success ? "form-success" : ""}`}
          role={success ? "status" : "alert"}
        >
          {message}
        </p>
      )}

      <section aria-labelledby="company-legal-heading" className="company-settings-card">
        <div className="worker-section-heading">
          <h2 id="company-legal-heading">Datos legales</h2>
          <p>Identificación e información de contacto de la empresa.</p>
        </div>
        <div className="company-settings-grid">
          <label className="worker-field">
            Razón social <span aria-hidden="true">*</span>
            <input
              aria-describedby={errors.razon_social ? "settings-razon-social-error" : undefined}
              aria-invalid={Boolean(errors.razon_social)}
              autoComplete="organization"
              maxLength={200}
              name="razon_social"
              required
              defaultValue={initial.razon_social}
            />
            <FieldError id="settings-razon-social-error" message={errors.razon_social} />
          </label>
          <label className="worker-field">
            RUT <span aria-hidden="true">*</span>
            <input
              aria-describedby={errors.rut ? "settings-rut-error" : undefined}
              aria-invalid={Boolean(errors.rut)}
              autoComplete="off"
              maxLength={12}
              name="rut"
              required
              defaultValue={initial.rut}
              onBlur={(event) => {
                const value = event.currentTarget.value;
                if (isValidRut(value)) event.currentTarget.value = formatRut(value);
              }}
            />
            <FieldError id="settings-rut-error" message={errors.rut} />
          </label>
          <label className="worker-field">
            Giro
            <input defaultValue={initial.giro ?? ""} maxLength={200} name="giro" />
            <FieldError id="settings-giro-error" message={errors.giro} />
          </label>
          <label className="worker-field">
            Teléfono
            <input
              autoComplete="tel"
              defaultValue={initial.telefono ?? ""}
              maxLength={40}
              name="telefono"
              type="tel"
            />
            <FieldError id="settings-telefono-error" message={errors.telefono} />
          </label>
          <label className="worker-field">
            Dirección
            <input
              autoComplete="street-address"
              defaultValue={initial.direccion ?? ""}
              maxLength={200}
              name="direccion"
            />
            <FieldError id="settings-direccion-error" message={errors.direccion} />
          </label>
          <label className="worker-field">
            Comuna
            <input defaultValue={initial.comuna ?? ""} maxLength={100} name="comuna" />
            <FieldError id="settings-comuna-error" message={errors.comuna} />
          </label>
          <label className="worker-field">
            Ciudad
            <input defaultValue={initial.ciudad ?? ""} maxLength={100} name="ciudad" />
            <FieldError id="settings-ciudad-error" message={errors.ciudad} />
          </label>
          <label className="worker-field">
            Correo de RR. HH.
            <input
              autoComplete="email"
              defaultValue={initial.email_rrhh ?? ""}
              maxLength={254}
              name="email_rrhh"
              type="email"
            />
            <FieldError id="settings-email-rrhh-error" message={errors.email_rrhh} />
          </label>
        </div>
      </section>

      <section aria-labelledby="company-representative-heading" className="company-settings-card">
        <div className="worker-section-heading">
          <h2 id="company-representative-heading">Representante legal</h2>
          <p>Estos datos pueden incluirse en contratos y finiquitos.</p>
        </div>
        <div className="company-settings-grid">
          <label className="worker-field">
            Nombre completo
            <input
              autoComplete="name"
              defaultValue={initial.representante_legal_nombre ?? ""}
              maxLength={150}
              name="representante_legal_nombre"
            />
            <FieldError
              id="settings-representante-nombre-error"
              message={errors.representante_legal_nombre}
            />
          </label>
          <label className="worker-field">
            RUT
            <input
              autoComplete="off"
              defaultValue={initial.representante_legal_rut ?? ""}
              maxLength={12}
              name="representante_legal_rut"
              onBlur={(event) => {
                const value = event.currentTarget.value;
                if (isValidRut(value)) event.currentTarget.value = formatRut(value);
              }}
            />
            <FieldError
              id="settings-representante-rut-error"
              message={errors.representante_legal_rut}
            />
          </label>
        </div>
      </section>

      <section aria-labelledby="company-labor-heading" className="company-settings-card">
        <div className="worker-section-heading">
          <h2 id="company-labor-heading">Parámetros laborales</h2>
          <p>Valores de referencia utilizados por la organización.</p>
        </div>
        <div className="company-settings-grid">
          <label className="worker-field">
            Mutual de seguridad
            <select defaultValue={initial.mutual_seguridad} name="mutual_seguridad">
              <option value="ACHS">ACHS</option>
              <option value="Mutual de Seguridad">Mutual de Seguridad</option>
              <option value="IST">IST</option>
              <option value="ISL">ISL</option>
            </select>
            <FieldError id="settings-mutual-error" message={errors.mutual_seguridad} />
          </label>
          <label className="worker-field">
            Jornada semanal (horas)
            <input
              defaultValue={initial.jornada_semanal_hrs}
              max={60}
              min={1}
              name="jornada_semanal_hrs"
              type="number"
            />
            <FieldError id="settings-jornada-error" message={errors.jornada_semanal_hrs} />
          </label>
          <label className="worker-field">
            Día de pago habitual
            <input
              defaultValue={initial.dia_pago_habitual}
              max={31}
              min={1}
              name="dia_pago_habitual"
              type="number"
            />
            <FieldError id="settings-dia-pago-error" message={errors.dia_pago_habitual} />
          </label>
        </div>
      </section>

      <section aria-labelledby="company-documents-heading" className="company-settings-card">
        <div className="worker-section-heading">
          <h2 id="company-documents-heading">Apariencia en documentos</h2>
          <p>Controla la inclusión del logo F-STACK en documentos imprimibles.</p>
        </div>
        <label className="company-settings-switch">
          <input
            defaultChecked={initial.mostrar_logo_documentos}
            name="mostrar_logo_documentos"
            role="switch"
            type="checkbox"
          />
          <span>
            <strong>Mostrar logo F-STACK</strong>
            <small>Contratos, liquidaciones, finiquitos y reportes.</small>
          </span>
        </label>
      </section>

      <div className="company-settings-submit">
        <button className="button button-primary" disabled={pending} type="submit">
          {pending ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
