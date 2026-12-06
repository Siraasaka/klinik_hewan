"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Tombol submit yang meminta konfirmasi sebelum form dijalankan. */
export function ConfirmSubmit({
  message,
  label,
  children,
}: {
  message: string;
  /** Bila diisi, tombol tampil ikon saja; label dipakai untuk pembaca layar. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      size={label ? "icon-sm" : "sm"}
      variant="destructive"
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
