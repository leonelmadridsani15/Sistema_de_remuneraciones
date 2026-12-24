"use client";

import { useState, useTransition, type FormEvent } from "react";
import { login, resetPassword } from "./actions";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState(initialError ?? "");
  const [statusMessage, setStatusMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    startTransition(async () => {
      const result = await login(email, password);
      if (result.error) setErrorMessage(result.error);
    });
  }

  function handleResetPassword() {
    setErrorMessage("");
    setStatusMessage("");

    startTransition(async () => {
      const result = await resetPassword(email);
      if (result.error) {
        setErrorMessage(result.error);
      } else if (result.message) {
        setStatusMessage(result.message);
      }
    });
  }

  return (
    <div>
      <form className="login-form" onSubmit={handleLogin}>
        <label className="login-field">
          Correo electrónico
          <input
            autoComplete="email"
            autoFocus
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nombre@empresa.cl"
            required
            type="email"
            value={email}
          />
        </label>

        <label className="login-field">
          Contraseña
          <span className="password-input">
            <input
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type={passwordVisible ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={passwordVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="password-toggle"
              onClick={() => setPasswordVisible((visible) => !visible)}
              type="button"
            >
              {passwordVisible ? "Ocultar" : "Mostrar"}
            </button>
          </span>
        </label>

        {errorMessage ? (
          <p aria-live="polite" className="form-message form-error" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p aria-live="polite" className="form-message form-success" role="status">
            {statusMessage}
          </p>
        ) : null}

        <button className="login-submit" disabled={isPending} type="submit">
          {isPending ? "Verificando..." : "Iniciar sesión"}
        </button>
      </form>

      <button
        className="reset-password-button"
        disabled={isPending}
        onClick={handleResetPassword}
        type="button"
      >
        ¿Olvidaste tu contraseña?
      </button>
    </div>
  );
}
