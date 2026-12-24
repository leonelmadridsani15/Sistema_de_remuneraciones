import { Suspense } from "react";
import { FStackLogo } from "@/components/brand/FStackLogo";
import { LoginForm } from "@/modules/auth/login-form";

const loginErrors: Record<string, string> = {
  inactive: "Tu cuenta está inactiva. Contacta al administrador.",
  profile: "Tu usuario no tiene un perfil activo configurado. Contacta al administrador.",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="login-page">
      <section className="simple-card login-card">
        <FStackLogo variant="document" />
        <p className="eyebrow">Sistema de remuneraciones</p>
        <h1>Iniciar sesión</h1>
        <p>Ingresa con las credenciales de tu cuenta.</p>
        <LoginForm initialError={error ? loginErrors[error] : undefined} />
      </section>
    </main>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<main className="auth-loading">Cargando acceso...</main>}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
