"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  useUserPreferences,
  type ColorTheme,
  type TableDensity,
} from "@/components/preferences/UserPreferencesProvider";
import {
  updateProfileName,
  updateProfilePassword,
  type ProfileActionResult,
} from "./actions";

function ValidationMessage({ message, id }: { message?: string; id: string }) {
  if (!message) return null;
  return (
    <span className="worker-field-error" id={id} role="alert">
      {message}
    </span>
  );
}

function ResultMessage({
  result,
}: {
  result: ProfileActionResult | null;
}) {
  if (!result) return null;
  return (
    <p
      className={`worker-form-message${result.success ? " form-success" : ""}`}
      role={result.success ? "status" : "alert"}
    >
      {result.message}
    </p>
  );
}

export function ProfileNameForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [result, setResult] = useState<ProfileActionResult | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setResult(null);

    try {
      const nextResult = await updateProfileName({ nombre_completo: name });
      setResult(nextResult);
      if (nextResult.success) router.refresh();
    } finally {
      setPending(false);
    }
  }

  const nameError = result && !result.success
    ? result.errors?.nombre_completo
    : undefined;

  return (
    <form className="profile-form" onSubmit={onSubmit} noValidate>
      <ResultMessage result={result?.success ? result : null} />
      <label className="worker-field" htmlFor="profile-name">
        Nombre completo
        <input
          autoComplete="name"
          id="profile-name"
          maxLength={120}
          name="nombre_completo"
          onChange={(event) => setName(event.currentTarget.value)}
          required
          value={name}
        />
        <ValidationMessage id="profile-name-error" message={nameError} />
      </label>
      {!result?.success && <ResultMessage result={result} />}
      <button className="button button-primary" disabled={pending} type="submit">
        {pending ? "Guardando..." : "Guardar nombre"}
      </button>
    </form>
  );
}

export function ProfilePasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [result, setResult] = useState<ProfileActionResult | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setResult(null);

    try {
      const nextResult = await updateProfilePassword({
        nueva_contrasena: password,
        confirmar_contrasena: confirmation,
      });
      setResult(nextResult);
      if (nextResult.success) {
        setPassword("");
        setConfirmation("");
      }
    } finally {
      setPending(false);
    }
  }

  const errors = result && !result.success ? result.errors : undefined;

  return (
    <form className="profile-form" onSubmit={onSubmit} noValidate>
      <ResultMessage result={result} />
      <label className="worker-field" htmlFor="profile-new-password">
        Nueva contraseña
        <input
          autoComplete="new-password"
          id="profile-new-password"
          minLength={8}
          name="nueva_contrasena"
          onChange={(event) => setPassword(event.currentTarget.value)}
          required
          type="password"
          value={password}
        />
        <ValidationMessage
          id="profile-new-password-error"
          message={errors?.nueva_contrasena}
        />
      </label>
      <label className="worker-field" htmlFor="profile-confirm-password">
        Confirmar nueva contraseña
        <input
          autoComplete="new-password"
          id="profile-confirm-password"
          minLength={8}
          name="confirmar_contrasena"
          onChange={(event) => setConfirmation(event.currentTarget.value)}
          required
          type="password"
          value={confirmation}
        />
        <ValidationMessage
          id="profile-confirm-password-error"
          message={errors?.confirmar_contrasena}
        />
      </label>
      <button className="button button-primary" disabled={pending} type="submit">
        {pending ? "Actualizando..." : "Cambiar contraseña"}
      </button>
    </form>
  );
}

function isColorTheme(value: string): value is ColorTheme {
  return value === "light" || value === "dark" || value === "system";
}

function isTableDensity(value: string): value is TableDensity {
  return value === "comfortable" || value === "compact";
}

export function ProfilePreferences() {
  const {
    theme,
    density,
    sidebarCollapsed,
    setTheme,
    setDensity,
    setSidebarCollapsed,
  } = useUserPreferences();

  return (
    <div className="profile-preferences">
      <label className="worker-field" htmlFor="profile-theme">
        Tema visual
        <select
          id="profile-theme"
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isColorTheme(value)) setTheme(value);
          }}
          value={theme}
        >
          <option value="light">Claro</option>
          <option value="dark">Oscuro</option>
          <option value="system">Sistema</option>
        </select>
      </label>
      <label className="worker-field" htmlFor="profile-density">
        Densidad de tablas
        <select
          id="profile-density"
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isTableDensity(value)) setDensity(value);
          }}
          value={density}
        >
          <option value="comfortable">Cómoda</option>
          <option value="compact">Compacta</option>
        </select>
      </label>
      <label className="profile-preference-toggle">
        <span>
          <strong>Menú lateral colapsado</strong>
          <small>Aplicar como preferencia predeterminada en escritorio.</small>
        </span>
        <input
          checked={sidebarCollapsed}
          onChange={(event) => setSidebarCollapsed(event.currentTarget.checked)}
          type="checkbox"
        />
      </label>
    </div>
  );
}
