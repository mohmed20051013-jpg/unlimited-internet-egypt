"use client";

import { useEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
};

/**
 * Six-box TOTP field.
 * Supports paste of "123456" or "123 456", arrow keys, Backspace that walks back,
 * and per-digit replacement. The joined value is what the server verifies; nothing here
 * weakens server-side TOTP checks.
 */
export function TotpInput({ value, onChange, onComplete, label, disabled, invalid, autoFocus }: Props) {
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  // A local buffer keeps fast typing (or several quick fills) from reading a stale render.
  const buf = useRef<string[]>(Array.from({ length: 6 }, (_, i) => value[i] ?? ""));
  useEffect(() => {
    const fromProp = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
    if (fromProp.join("") !== buf.current.join("")) buf.current = fromProp;
  }, [value]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const setAt = (i: number, d: string) => {
    const next = buf.current.slice();
    next[i] = d;
    buf.current = next;
    const joined = next.join("").slice(0, 6);
    onChange(joined);
    if (d && joined.length === 6) onComplete?.(joined);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!text) return;
    e.preventDefault();
    buf.current = Array.from({ length: 6 }, (_, i) => text[i] ?? "");
    onChange(text);
    const focusAt = Math.min(text.length, 5);
    boxes.current[focusAt]?.focus();
    if (text.length === 6) onComplete?.(text);
  };

  const handleKeyDown = (i: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      boxes.current[i - 1]?.focus();
      setAt(i - 1, "");
    } else if (e.key === "ArrowLeft" && i < 5) {
      e.preventDefault();
      boxes.current[i + 1]?.focus();
    } else if (e.key === "ArrowRight" && i > 0) {
      e.preventDefault();
      boxes.current[i - 1]?.focus();
    }
  };

  return (
    <div>
      <span className="label" id="totp-label">{label}</span>
      <div role="group" aria-labelledby="totp-label" dir="ltr" className="flex justify-between gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => { boxes.current[i] = el; }}
            value={d}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, "");
              if (!raw) return setAt(i, "");
              // Typing into a filled box replaces it and advances.
              setAt(i, raw.slice(-1));
              if (i < 5) boxes.current[i + 1]?.focus();
            }}
            onKeyDown={handleKeyDown(i)}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            disabled={disabled}
            aria-label={`الخانة ${i + 1} من 6`}
            aria-invalid={invalid || undefined}
            autoFocus={autoFocus && i === 0}
            className={`tnum h-12 w-full min-w-0 rounded-xl border bg-navy-900/70 text-center text-lg font-semibold text-ink focus:outline-none focus:ring-2 ${
              invalid ? "border-danger-border focus:border-danger focus:ring-danger/25" : "border-strong focus:border-teal-500 focus:ring-teal-500/35"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
