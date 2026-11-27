"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AuditLogRow } from "@/lib/db/audit";
import { auditActionLabel, auditEntityLabel } from "@/lib/domain/audit";

const DATE_TIME = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function JsonBlock({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <p className="text-muted-foreground text-sm">Tidak ada data.</p>;
  }
  return (
    <pre className="bg-muted/60 max-h-72 overflow-auto rounded-lg p-3 text-xs leading-relaxed">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function AuditDetail({ row, actor }: { row: AuditLogRow; actor: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm">
          <Eye className="size-4" />
          Detail
        </Button>
      </SheetTrigger>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg font-semibold">Detail audit</SheetTitle>
          <SheetDescription>
            {auditActionLabel(row.action)} · {actor} ·{" "}
            {DATE_TIME.format(new Date(row.created_at))} WIB
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 pb-8">
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Aksi</dt>
            <dd>
              {auditActionLabel(row.action)}{" "}
              <span className="text-muted-foreground">({row.action})</span>
            </dd>
            <dt className="text-muted-foreground">Entitas</dt>
            <dd>
              {auditEntityLabel(row.entity_type)}{" "}
              <span className="text-muted-foreground">({row.entity_type})</span>
            </dd>
            <dt className="text-muted-foreground">ID entitas</dt>
            <dd className="break-all font-mono text-xs">{row.entity_id ?? "-"}</dd>
            <dt className="text-muted-foreground">Pelaku</dt>
            <dd>
              {actor}{" "}
              {row.actor_role && (
                <Badge variant="outline" className="ml-1">
                  {row.actor_role}
                </Badge>
              )}
            </dd>
            <dt className="text-muted-foreground">Waktu</dt>
            <dd>{DATE_TIME.format(new Date(row.created_at))} WIB</dd>
            <dt className="text-muted-foreground">IP</dt>
            <dd className="font-mono text-xs">{row.ip ?? "-"}</dd>
            <dt className="text-muted-foreground">User agent</dt>
            <dd className="break-all text-xs">{row.user_agent ?? "-"}</dd>
          </dl>

          <div className="space-y-2">
            <p className="text-sm font-medium">Sebelum</p>
            <JsonBlock value={row.before} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Sesudah</p>
            <JsonBlock value={row.after} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
