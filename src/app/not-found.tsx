import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl px-4 py-32 text-center">
      <h1 className="h-display text-3xl font-bold text-gold-light">الصفحة غير موجودة</h1>
      <Link href="/" className="btn-gold mt-8">العودة إلى الرئيسية</Link>
    </section>
  );
}
