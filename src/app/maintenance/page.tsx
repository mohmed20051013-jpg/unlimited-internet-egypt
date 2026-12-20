export const metadata = { title: "الموقع في وضع الصيانة", robots: { index: false } };

export default function Maintenance() {
  return (
    <section className="mx-auto max-w-xl px-4 py-32 text-center">
      <h1 className="h-display text-3xl font-bold text-gold-light">الموقع في وضع الصيانة</h1>
      <p className="mt-4 text-ivory/70">نعمل على تحسين الخدمة. بياناتك المسجلة محفوظة، ونعود قريباً.</p>
    </section>
  );
}
