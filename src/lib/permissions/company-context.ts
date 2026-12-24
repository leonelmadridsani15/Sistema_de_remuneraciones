import "server-only";

import { requireRole, type CurrentUserProfile } from "@/lib/permissions/auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type CurrentCompanyContext = {
  empresa_id: string;
  razon_social: string;
};

export type CompanyOption = {
  id: string;
  razon_social: string;
};

export type ActiveCompaniesResult =
  | { available: true; companies: CompanyOption[] }
  | { available: false };

export async function getActiveCompanies(
  profile?: CurrentUserProfile,
): Promise<ActiveCompaniesResult> {
  const currentProfile = profile ?? (await requireRole(["superadmin"]));
  if (currentProfile.rol !== "superadmin") {
    throw new Error("Solo el superadmin puede consultar todas las empresas.");
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { available: false };

  const { data, error } = await supabase
    .from("empresas")
    .select("id, razon_social")
    .eq("activa", true)
    .order("razon_social", { ascending: true });

  if (error) throw error;
  return { available: true, companies: data ?? [] };
}

export async function getCurrentCompanyContext(
  profile?: CurrentUserProfile,
): Promise<CurrentCompanyContext | null> {
  const currentProfile =
    profile ?? (await requireRole(["admin", "superadmin"]));
  const supabase = await createClient();
  let companyId = currentProfile.empresa_id;

  if (currentProfile.rol === "superadmin" && !companyId) {
    const { data: activeCompanies, error: companiesError } = await supabase
      .from("empresas")
      .select("id")
      .eq("activa", true)
      .order("razon_social", { ascending: true })
      .limit(2);

    if (companiesError) throw companiesError;
    if (activeCompanies?.length !== 1) return null;
    companyId = activeCompanies[0].id;
  }

  if (!companyId) return null;
  const { data: company, error } = await supabase
    .from("empresas")
    .select("id, razon_social")
    .eq("id", companyId)
    .eq("activa", true)
    .maybeSingle();

  if (error) throw error;
  if (!company) return null;

  return {
    empresa_id: company.id,
    razon_social: company.razon_social,
  };
}
