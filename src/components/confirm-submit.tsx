"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function ConfirmSubmit({
  message,
  label,
  children,
}: {
  message: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      size="sm"
      variant="destructive"
      aria-label={label}
      title={label}
      className="max-sm:min-h-11 max-sm:min-w-11"
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
