import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { requireRole } from "@/lib/permissions/auth";

async function AdminContent({ children }: { children: ReactNode }) {
  await connection();
  const profile = await requireRole(["admin", "superadmin"]);
  return <AppShell profile={profile}>{children}</AppShell>;
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminContent>{children}</AdminContent>
    </Suspense>
  );
}
