"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client/api";

type ChatState = { telegram: boolean; chat: "yes" | "no" | "unknown"; botUsername: string | null };

/**
 * Warns a visitor who signed in with Telegram but never pressed Start on the bot.
 * Telegram refuses bot messages to those accounts, so without this they would finish the survey
 * and then wait for a card that can never arrive.
 */
export function TelegramStartNotice() {
  const [state, setState] = useState<ChatState | null>(null);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME) return;
    void (async () => {
      const r = await apiFetch<ChatState>("/api/telegram/chat");
      if (r.ok) setState(r.data);
    })();
  }, []);

  // Screenshot aid only: set NEXT_PUBLIC_TG_NOTICE_PREVIEW=1 and ?tgnotice=1 to see the notice without a Telegram login.
  const preview =
    process.env.NEXT_PUBLIC_TG_NOTICE_PREVIEW === "1" &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("tgnotice") === "1";

  if (preview) {
    return <Notice botUsername={process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME as string} />;
  }

  if (!state?.telegram || state.chat !== "no" || !state.botUsername) return null;
  return <Notice botUsername={state.botUsername} />;
}

function Notice({ botUsername }: { botUsername: string }) {

  return (
    <div className="rounded-xl border border-warn-border bg-warn-bg p-4">
      <p className="flex items-center gap-2 text-[14px] font-bold text-ink">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#FBBF24" aria-hidden="true">
          <path d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L6.9 12.9 2.4 11.5c-1-.3-1-1 .2-1.4l18-6.9c.8-.3 1.5.2 1.3 1.1z" />
        </svg>
        خطوة واحدة قبل ما تشارك: اضغط Start في البوت
      </p>
      <p className="mt-1.5 text-[13px] leading-6 text-ink-muted">
        سجّلت دخولك بتيليجرام، لكن البوت لسه مالوش محادثة معاك — وتيليجرام مش بيسمح لأي بوت يبعت لك قبل ما تبدأ المحادثة بنفسك.
        افتح{" "}
        <span dir="ltr" className="font-semibold text-ink">@{botUsername}</span> واضغط «Start»، وبعدها بطاقتك هتوصلك على تيليجرام.
      </p>
      <a
        href={`https://t.me/${botUsername}?start=card`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary btn-sm mt-3"
      >
        افتح البوت واضغط Start
      </a>
    </div>
  );
}
