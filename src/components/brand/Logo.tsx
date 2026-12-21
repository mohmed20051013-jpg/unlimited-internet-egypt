import Image from "next/image";

/** Uses the supplied logo artwork as-is (Wi-Fi + infinity + pyramids + flag ribbon). */
export function Logo({ size = 48, priority = false }: { size?: number; priority?: boolean }) {
  return <Image src="/brand/logo.png" alt="شعار استطلاع إنترنت غير محدود في مصر" width={size} height={Math.round(size * 0.93)} priority={priority} />;
}
