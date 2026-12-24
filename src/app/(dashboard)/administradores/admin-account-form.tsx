"use client";

import { useState, type FormEvent } from "react";
import { createAdminAccount } from "./actions";
import type { AdminAccountFormValues } from "@/lib/validations/admin-account";
import type { CompanyOption } from "@/lib/permissions/company-context";

function readText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function generateAdminEmail(fullName: string) {
  const words = fullName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);

  if (!words.length) return "";
  const firstName = words[0].slice(0, 3);
  const emailName = words[1] ? `${firstName}.${words[1]}` : firstName;
  return `${emailName}@fstack.com`;
}

export function AdminAccountForm({
  companies,
  defaultCompanyId,
}: {
  companies: CompanyOption[];
  defaultCompanyId: string;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [email, setEmail] = useState("");
  const [emailEditadoManualmente, setEmailEditadoManualmente] = useState(false);

  function regenerateEmail() {
    setEmail(generateAdminEmail(nombreCompleto));
    setEmailEditadoManualmente(false);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setErrors({});
    setSuccess(false);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const input: AdminAccountFormValues = {
      nombre_completo: readText(formData, "nombre_completo"),
      email: readText(formData, "email"),
      empresa_id: readText(formData, "empresa_id"),
      password: readText(formData, "password"),
      confirmPassword: readText(formData, "confirmPassword"),
    };

    try {
      const result = await createAdminAccount(input);
      if (!result.success) {
        setMessage(result.message);
        setErrors(result.errors ?? {});
        return;
      }

      form.reset();
      setNombreCompleto("");
      setEmail("");
      setEmailEditadoManualmente(false);
      setSuccess(true);
      setMessage("Cuenta de administrador creada y vinculada a la empresa.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="worker-form" onSubmit={onSubmit} noValidate>
      {message && (
        <p
          className={`worker-form-message ${success ? "form-success" : ""}`}
          role={success ? "status" : "alert"}
        >
          {message}
        </p>
      )}
      <section className="worker-form-section">
        <div className="worker-section-heading">
          <h2>Datos del administrador</h2>
          <p>La cuenta se creará con rol admin para la empresa que indiques.</p>
        </div>
        <div className="worker-form-grid">
          <label className="worker-field">
            Nombre completo
            <input
              autoComplete="name"
              maxLength={120}
              name="nombre_completo"
              onChange={(event) => {
                const value = event.currentTarget.value;
                setNombreCompleto(value);
                if (!emailEditadoManualmente) setEmail(generateAdminEmail(value));
              }}
              required
              value={nombreCompleto}
            />
            {errors.nombre_completo && (
              <span className="worker-field-error" role="alert">{errors.nombre_completo}</span>
            )}
          </label>
          <div className="worker-field">
            <label htmlFor="admin-account-email">Correo electrónico</label>
            <input
              autoComplete="email"
              id="admin-account-email"
              name="email"
              onChange={(event) => {
                setEmail(event.currentTarget.value);
                setEmailEditadoManualmente(true);
              }}
              required
              spellCheck={false}
              type="email"
              value={email}
            />
            {errors.email && (
              <span className="worker-field-error" role="alert">{errors.email}</span>
            )}
            <div className="admin-email-helper-row">
              <span>Se genera según el nombre y puedes editarlo.</span>
              {emailEditadoManualmente && (
                <button
                  className="admin-email-regenerate"
                  onClick={regenerateEmail}
                  type="button"
                >
                  Regenerar correo
                </button>
              )}
            </div>
          </div>
          <label className="worker-field worker-field-wide">
            Empresa
            <select defaultValue={defaultCompanyId} name="empresa_id" required>
              <option value="">Selecciona una empresa activa</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.razon_social}
                </option>
              ))}
            </select>
            {errors.empresa_id && (
              <span className="worker-field-error" role="alert">{errors.empresa_id}</span>
            )}
          </label>
          <label className="worker-field">
            Contraseña inicial
            <input autoComplete="new-password" minLength={8} name="password" required type="password" />
            {errors.password && (
              <span className="worker-field-error" role="alert">{errors.password}</span>
            )}
          </label>
          <label className="worker-field">
            Confirmar contraseña
            <input autoComplete="new-password" minLength={8} name="confirmPassword" required type="password" />
            {errors.confirmPassword && (
              <span className="worker-field-error" role="alert">{errors.confirmPassword}</span>
            )}
          </label>
        </div>
      </section>
      <p className="worker-no-contract">
        Esta empresa se usa solo para vincular la cuenta nueva; no cambia el panel actual.
        Comparte la contraseña inicial por un canal seguro.
      </p>
      <div className="worker-form-actions">
        <button
          className="button button-primary"
          disabled={pending || companies.length === 0}
          type="submit"
        >
          {pending ? "Creando cuenta..." : "Crear administrador"}
        </button>
      </div>
    </form>
  );
}
