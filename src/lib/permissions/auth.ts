import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Perfil, UserRole } from "@/types/database";

export type CurrentUserProfile = Perfil & {
  razon_social: string | null;
};

export async function getCurrentUserProfile(): Promise<CurrentUserProfile | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && userError.name !== "AuthSessionMissingError") throw userError;
  if (!user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("perfiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  if (!profile || !profile.activo || (profile.rol === "admin" && !profile.empresa_id)) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return null;
  }

  let razon_social: string | null = null;
  if (profile.empresa_id) {
    const { data: empresa, error: empresaError } = await supabase
      .from("empresas")
      .select("razon_social")
      .eq("id", profile.empresa_id)
      .maybeSingle();

    if (empresaError) throw empresaError;

    if (!empresa && profile.rol === "admin") {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      return null;
    }

    razon_social = empresa?.razon_social ?? null;
  }

  return { ...profile, razon_social };
}

export async function requireAuth(): Promise<CurrentUserProfile> {
  const profile = await getCurrentUserProfile();
  if (!profile) redirect("/login");
  return profile;
}

export async function requireRole(roles: UserRole[]): Promise<CurrentUserProfile> {
  const profile = await requireAuth();
  if (roles.includes(profile.rol)) return profile;

  redirect("/dashboard");
}
