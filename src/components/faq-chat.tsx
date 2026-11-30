"use client";

import { useEffect, useRef, useState } from "react";
import { PawPrint, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

export type FaqItem = { q: string; a: string };

type Message = { from: "klinik" | "kamu"; text: string };

const GREETING: Message = {
  from: "klinik",
  text: "Halo! Mau tanya apa? Pilih pertanyaan di bawah ya.",
};

/** Tanya jawab dalam bentuk kartu chat: klik pertanyaan, klinik membalas. */
export function FaqChat({ items }: { items: FaqItem[] }) {
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [asked, setAsked] = useState<string[]>([]);
  const [typing, setTyping] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Pertanyaan muncul dulu, lalu klinik "mengetik" sebentar sebelum menjawab.
  function ask(item: FaqItem) {
    setAsked((list) => [...list, item.q]);
    setMessages((list) => [...list, { from: "kamu", text: item.q }]);
    setTyping(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(
      () => {
        setTyping(false);
        setMessages((list) => [...list, { from: "klinik", text: item.a }]);
      },
      reduced ? 0 : 900,
    );
  }

  function reset() {
    clearTimeout(timer.current);
    setTyping(false);
    setAsked([]);
    setMessages([GREETING]);
  }

  const remaining = items.filter((item) => !asked.includes(item.q));

  return (
    <div className="bg-card overflow-hidden rounded-3xl shadow-[0_24px_60px_-30px_oklch(0.4_0.06_180/0.45)] ring-1 ring-foreground/10">
      <div className="bg-primary text-primary-foreground flex items-center gap-3 px-5 py-4">
        <span className="bg-primary-foreground text-primary grid size-10 place-items-center rounded-full">
          <PawPrint className="size-5" />
        </span>
        <div className="flex-1">
          <p className="font-semibold">Klinik Hewan</p>
          <p className="text-sm opacity-90">Tanya jawab cepat</p>
        </div>
        {asked.length > 0 && (
          <button
            type="button"
            onClick={reset}
            aria-label="Ulang percakapan"
            className="grid size-10 place-items-center rounded-full hover:bg-white/10"
          >
            <RotateCcw className="size-4" />
          </button>
        )}
      </div>

      <div
        ref={bodyRef}
        aria-live="polite"
        className="no-scrollbar bg-pastel-mint/40 h-80 space-y-3 overflow-y-auto px-4 py-5 md:h-96"
      >
        {messages.map((message, index) => (
          <div
            key={index}
            className={cn("chat-in flex", message.from === "kamu" ? "justify-end" : "justify-start")}
          >
            <p
              className={cn(
                "max-w-[80%] px-4 py-2.5 text-[15px] leading-snug shadow-sm",
                message.from === "kamu"
                  ? "bg-primary text-primary-foreground rounded-2xl rounded-br-md"
                  : "bg-card rounded-2xl rounded-bl-md",
              )}
            >
              {message.text}
            </p>
          </div>
        ))}
        {typing && (
          <div className="chat-in flex justify-start" aria-label="Klinik sedang mengetik">
            <span className="bg-card flex gap-1 rounded-2xl rounded-bl-md px-4 py-3.5 shadow-sm">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${i * 150}ms` }}
                  className="typing-dot bg-primary/50 size-2 rounded-full"
                />
              ))}
            </span>
          </div>
        )}
      </div>

      <div className="border-t px-4 py-4">
        {remaining.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {remaining.map((item) => (
              <button
                key={item.q}
                type="button"
                onClick={() => ask(item)}
                disabled={typing}
                className="disabled:opacity-50 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground min-h-10 rounded-full border px-4 py-2 text-left text-sm font-medium transition-colors"
              >
                {item.q}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            Semua pertanyaan sudah dijawab. Masih ada yang lain? Tanyakan saat konfirmasi booking lewat WhatsApp.
          </p>
        )}
      </div>
    </div>
  );
}
