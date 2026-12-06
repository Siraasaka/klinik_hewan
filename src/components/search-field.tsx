"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** URL daftar: parameter filter dipertahankan, `q` dipangkas dan hanya ditulis bila ada. */
function searchHref(action: string, params: Record<string, string>, q: string): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const keyword = q.trim();
  if (keyword) search.set("q", keyword);
  const query = search.toString();
  return query ? `${action}?${query}` : action;
}

/**
 * Kotak cari untuk semua daftar: mengetik langsung memperbarui URL
 * (debounce 300 ms), Enter segera menerapkan. Tanpa JS, form GET tetap jalan.
 */
export function SearchField({
  q,
  action,
  params = {},
  placeholder,
  ariaLabel,
  className,
}: {
  q: string;
  action: string;
  params?: Record<string, string>;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}) {
  const router = useRouter();
  // Draft menempel pada nilai URL saat mulai diketik; begitu URL berubah
  // (debounce, filter lain, Back/Forward), draft basi otomatis diabaikan.
  const [draft, setDraft] = useState({ applied: q, text: q });
  const text = draft.applied === q ? draft.text : q;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paramsRef = useRef(params);

  useEffect(() => {
    paramsRef.current = params;
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const go = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    router.replace(searchHref(action, paramsRef.current, next), { scroll: false });
  };

  return (
    <form
      action={action}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go(text);
      }}
      className={cn("relative", className)}
    >
      {Object.entries(params).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
      <Input
        name="q"
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setDraft({ applied: q, text: next });
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => go(next), 300);
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        className="pr-8 pl-8"
      />
      {text && (
        <button
          type="button"
          onClick={() => {
            setDraft({ applied: q, text: "" });
            go("");
          }}
          aria-label="Hapus pencarian"
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded"
        >
          <X className="size-3.5" />
        </button>
      )}
    </form>
  );
}
