"use client";
import { forwardRef, useEffect, useRef, useState } from "react";
import { MemberCard, type MemberCardProps } from "./MemberCard";

/**
 * The card at the widest size its column allows, up to `max`.
 *
 * The card is a fixed 360x480 design, so it is scaled as a whole: the preview and the real card
 * stay pixel-identical and the text grows with it. The scale lives on a wrapper, never on the card
 * node, so the PNG export still renders 360x480 at 2x/3x.
 */
export const ScaledCard = forwardRef<HTMLDivElement, { card: MemberCardProps; max?: number }>(function ScaledCard({ card, max = 480 }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setScale(Math.min(max, Math.max(288, el.clientWidth)) / 360);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);

  return (
    <div ref={boxRef} style={{ width: "100%", maxWidth: max }}>
      {/* Centred origin: an RTL parent would otherwise push a left-origin scale off its column. */}
      <div style={{ height: 480 * scale, display: "flex", justifyContent: "center" }}>
        <div style={{ width: 360, height: 480, flex: "0 0 auto", transform: `scale(${scale})`, transformOrigin: "top center" }}>
          <MemberCard ref={ref} {...card} />
        </div>
      </div>
    </div>
  );
});
