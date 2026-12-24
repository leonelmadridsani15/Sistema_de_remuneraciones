import type { ReactNode } from "react";
import type { CurrentUserProfile } from "@/lib/permissions/auth";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { Header } from "./Header";
import { MobileNavigationProvider } from "./MobileNavigationProvider";
import { Sidebar } from "./Sidebar";

export async function AppShell({
  children,
  profile,
}: {
  children: ReactNode;
  profile: CurrentUserProfile;
}) {
  const companyContext = await getCurrentCompanyContext(profile);

  return (
    <MobileNavigationProvider>
      <div className="app-shell">
        <Sidebar
          companyContext={companyContext}
          profile={profile}
        />
        <div className="main-area">
          <Header companyName={companyContext?.razon_social} profile={profile} />
          <main className="page-content">{children}</main>
        </div>
      </div>
    </MobileNavigationProvider>
  );
}
