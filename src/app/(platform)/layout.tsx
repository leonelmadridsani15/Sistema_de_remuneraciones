import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/permissions/auth";

async function SuperadminContent({ children }: { children: ReactNode }) {
  await connection();
  const profile = await requireRole(["admin", "superadmin"]);
  return <AppShell profile={profile}>{children}</AppShell>;
}

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<main className="auth-loading">Verificando acceso...</main>}>
      <SuperadminContent>{children}</SuperadminContent>
    </Suspense>
  );
}
