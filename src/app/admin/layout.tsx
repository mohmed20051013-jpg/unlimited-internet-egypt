import { getAdmin } from "@/lib/auth/admin-session";
import { can, type Permission } from "@/lib/auth/permissions";
import { AdminNav, type NavItem } from "@/components/admin/AdminNav";
import { ReauthResume } from "@/components/admin/ReauthResume";
import { LogoutButton } from "@/components/admin/AdminForms";
import { ADMIN_ROLES } from "@/lib/constants";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const NAV: { href: string; label: string; perm: Permission }[] = [
  { href: "/admin", label: "نظرة عامة", perm: "analytics:read" },
  { href: "/admin/participations", label: "المشاركات", perm: "participations:read" },
  { href: "/admin/security", label: "الأمان والطوارئ", perm: "security:read" },
  { href: "/admin/admins", label: "المشرفون", perm: "admins:manage" },
  { href: "/admin/audit", label: "سجل التدقيق", perm: "audit:read" },
  { href: "/admin/settings", label: "المحافظات والفئات", perm: "settings:manage" },
  { href: "/admin/reports", label: "التقارير", perm: "export:read" }
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdmin();
  if (!admin) return <>{children}</>;

  const items: NavItem[] = NAV.filter((n) => can(admin.role, n.perm)).map(({ href, label }) => ({ href, label }));
  const roleLabel = ADMIN_ROLES.find((r) => r.key === admin.role)?.nameAr ?? admin.role;

  return (
    <div className="min-h-dvh bg-navy-950/40">
      <AdminNav items={items} email={admin.email} role={roleLabel} logout={<LogoutButton />} />
      <div className="mx-auto w-full max-w-7xl overflow-x-hidden px-4 py-6 sm:px-6">
        <ReauthResume />
        {children}
      </div>
    </div>
  );
}
