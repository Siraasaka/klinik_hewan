"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Tombol submit yang meminta konfirmasi sebelum form dijalankan. */
export function ConfirmSubmit({
  message,
  children,
}: {
  message: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      size="sm"
      variant="destructive"
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
