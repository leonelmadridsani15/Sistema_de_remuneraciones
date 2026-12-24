"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type AuthActionResult = {
  error?: string;
  message?: string;
};

function getLoginError(message: string, code?: string) {
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) {
    return "El correo o la contraseña no son correctos.";
  }

  if (code === "email_not_confirmed") {
    return "Debes confirmar tu correo antes de iniciar sesión.";
  }

  if (code === "over_request_rate_limit" || /too many requests/i.test(message)) {
    return "Hubo demasiados intentos. Espera un momento e inténtalo nuevamente.";
  }

  return "No pudimos iniciar sesión. Inténtalo nuevamente más tarde.";
}

export async function login(email: string, password: string): Promise<AuthActionResult> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail || !password) {
    return { error: "Ingresa tu correo y contraseña." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    return { error: getLoginError(error.message, error.code) };
  }

  if (!data.user) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { error: "No pudimos validar tu sesión. Inténtalo nuevamente." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("perfiles")
    .select("empresa_id, rol, activo")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { error: "No pudimos verificar tu perfil. Inténtalo nuevamente." };
  }

  if (!profile) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { error: "Tu usuario no tiene un perfil habilitado. Contacta al administrador." };
  }

  if (!profile.activo) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { error: "Tu cuenta está inactiva. Contacta al administrador." };
  }

  if (profile.rol === "admin" && !profile.empresa_id) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { error: "Tu perfil no tiene una empresa asignada. Contacta al administrador." };
  }

  redirect("/dashboard");
}

export async function logout(): Promise<never> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) throw error;

  redirect("/login");
}

export async function resetPassword(email: string): Promise<AuthActionResult> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) {
    return { error: "Ingresa tu correo electrónico." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);

  if (error) {
    return {
      error: "No pudimos iniciar la recuperación. Verifica la configuración e inténtalo nuevamente.",
    };
  }

  return {
    message: "Si el correo está registrado, recibirás instrucciones para recuperar tu contraseña.",
  };
}
