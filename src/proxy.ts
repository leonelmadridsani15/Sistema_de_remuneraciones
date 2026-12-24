import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const protectedRoutes = [
  "/dashboard",
  "/platform",
  "/administradores",
  "/trabajadores",
  "/empresas",
  "/departamentos",
  "/contratos",
  "/remuneraciones",
  "/liquidaciones",
  "/asistencia",
  "/vacaciones",
  "/documentos",
  "/pagos",
  "/informes",
  "/configuracion",
];

function matchesRoute(pathname: string, routes: string[]) {
  return routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function redirectWithCookies(
  request: NextRequest,
  response: NextResponse,
  pathname: string,
  error?: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  if (error) url.searchParams.set("error", error);

  const redirectResponse = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(header);
    if (value) redirectResponse.headers.set(header, value);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isLogin = pathname === "/login";
  const isHome = pathname === "/";
  const isProtected = matchesRoute(pathname, protectedRoutes);
  let supabaseResponse = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseConfig();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => {
          supabaseResponse.headers.set(name, value);
        });
      },
    },
  });

  const { data, error: claimsError } = await supabase.auth.getClaims();
  const invalidSession = claimsError
    ? ["AuthSessionMissingError", "AuthInvalidJwtError", "AuthInvalidTokenResponseError"].includes(
        claimsError.name,
      )
    : false;

  if (claimsError && !invalidSession) {
    throw claimsError;
  }

  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (!userId) {
    if (invalidSession && claimsError?.name !== "AuthSessionMissingError") {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
    }

    if (isProtected) {
      return redirectWithCookies(request, supabaseResponse, "/login");
    }
    return supabaseResponse;
  }

  const { data: profile, error: profileError } = await supabase
    .from("perfiles")
    .select("empresa_id, rol, activo")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;

  if (!profile || !profile.activo || (profile.rol === "admin" && !profile.empresa_id)) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return redirectWithCookies(
      request,
      supabaseResponse,
      "/login",
      profile?.activo === false ? "inactive" : "profile",
    );
  }

  if (matchesRoute(pathname, ["/platform", "/empresas"])) {
    return redirectWithCookies(request, supabaseResponse, "/dashboard");
  }

  if (profile.rol === "admin" && matchesRoute(pathname, ["/administradores"])) {
    return redirectWithCookies(request, supabaseResponse, "/dashboard");
  }

  if (isLogin || isHome) {
    return redirectWithCookies(request, supabaseResponse, "/dashboard");
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
