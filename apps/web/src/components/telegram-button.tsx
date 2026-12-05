"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    onTelegramAuth?: (user: Record<string, unknown>) => void;
  }
}

/** Rasmiy Telegram Login Widget. Faqat BotFather da roʻyxatdan oʻtgan domenda ishlaydi. */
export function TelegramButton({
  botUsername,
  onAuth,
}: {
  botUsername: string;
  onAuth: (user: Record<string, unknown>) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onAuth);
  handler.current = onAuth;

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    window.onTelegramAuth = (user) => handler.current(user);
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.dataset.telegramLogin = botUsername;
    script.dataset.size = "large";
    script.dataset.radius = "12";
    // Tayyor fayllarni bot orqali yuborish uchun ruxsat
    script.dataset.requestAccess = "write";
    script.dataset.onauth = "onTelegramAuth(user)";
    node.replaceChildren(script);
    return () => {
      node.replaceChildren();
      delete window.onTelegramAuth;
    };
  }, [botUsername]);

  return <div ref={box} className="flex min-h-11 justify-center" />;
}
