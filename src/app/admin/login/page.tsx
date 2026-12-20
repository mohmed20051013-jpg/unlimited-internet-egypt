import { LoginForm } from "@/components/admin/AdminForms";

export const metadata = { title: "دخول الإدارة", robots: { index: false, follow: false } };

export default function AdminLogin() {
  return (
    <section className="mx-auto flex min-h-[70dvh] max-w-md items-center px-4 py-12">
      <LoginForm />
    </section>
  );
}
