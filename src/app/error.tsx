"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="mx-auto max-w-xl px-4 py-32 text-center">
      <h1 className="h-display text-3xl font-bold text-gold-light">حدث خطأ غير متوقع</h1>
      <p className="mt-4 text-ivory/70">لم تتأثر بياناتك. حاول مرة أخرى.</p>
      <button onClick={reset} className="btn-gold mt-8">إعادة المحاولة</button>
    </section>
  );
}
