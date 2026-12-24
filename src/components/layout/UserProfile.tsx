import type { CurrentUserProfile } from "@/lib/permissions/auth";

export function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toLocaleUpperCase())
      .join("") || "U"
  );
}

export function UserProfile({
  profile,
  companyName,
}: {
  profile: CurrentUserProfile;
  companyName?: string;
}) {
  return (
    <div className="profile-row">
      <span aria-hidden="true" className="avatar">
        {getInitials(profile.nombre_completo)}
      </span>
      <span className="profile-copy">
        <span className="profile-name">{profile.nombre_completo}</span>
        <span className="profile-email">{profile.email}</span>
        <span className="profile-role">
          {profile.rol === "superadmin" ? "Superadmin" : "Admin"}
          {companyName ? ` · ${companyName}` : ""}
        </span>
      </span>
    </div>
  );
}
