"use client";

import { useRef, useState, useTransition } from "react";
import { MessageCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { TemplateRow } from "@/lib/db/services";
import { TEMPLATE_SAMPLES, templateVariables } from "@/lib/domain/notification-template";
import { saveTemplateAction } from "./actions";
import { Field, Toggle } from "./ui";

/** Nama yang dibaca admin untuk tiap variabel. Di database tetap {{key}}. */
const VAR_LABEL: Record<string, string> = {
  client_name: "Nama klien",
  pet_name: "Nama hewan",
  date: "Tanggal",
  time: "Jam",
  vaccine_name: "Nama vaksin",
  due_date: "Tanggal jatuh tempo",
  invoice_number: "Nomor tagihan",
  amount: "Jumlah tagihan",
  days: "Jumlah hari",
  note: "Catatan",
};
const label = (key: string) => VAR_LABEL[key] ?? key;

/** {{client_name}} → [Nama klien] untuk ditampilkan di editor. */
function toFriendly(body: string): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => `[${label(key)}]`);
}

/** [Nama klien] → {{client_name}} sebelum disimpan. */
function toStored(text: string, keys: string[]): string {
  return keys.reduce((acc, key) => acc.replaceAll(`[${label(key)}]`, `{{${key}}}`), text);
}

/** Isi [Nama klien] dengan contoh nilai untuk pratinjau. */
function preview(text: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce((acc, [key, value]) => acc.replaceAll(`[${label(key)}]`, value), text);
}

export function TemplateTab({ initial: rows }: { initial: TemplateRow[] }) {
  const [selectedKey, setSelectedKey] = useState(rows[0]?.key);
  const selected = rows.find((r) => r.key === selectedKey);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <Card>
        <CardContent className="px-2">
          <ul className="space-y-1">
            {rows.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  onClick={() => setSelectedKey(row.key)}
                  aria-current={row.key === selectedKey}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                    row.key === selectedKey ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                  )}
                >
                  <span className="min-w-0 truncate font-medium">{row.title}</span>
                  {!row.active && <Badge variant="outline">Nonaktif</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {selected && (
        <TemplateEditor key={`${selected.key}:${selected.body}:${selected.active}`} row={selected} />
      )}
    </div>
  );
}

function TemplateEditor({ row }: { row: TemplateRow }) {
  const keys = templateVariables(row.key, row.body);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [title, setTitle] = useState(row.title);
  const [active, setActive] = useState(row.active);
  const [text, setText] = useState(() => toFriendly(row.body));
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const known = new Set(keys.map(label));
  const unknown = [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).filter((name) => !known.has(name));

  function insert(key: string) {
    const el = bodyRef.current;
    const token = `[${label(key)}]`;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + token + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="text-base">{row.title}</CardTitle>
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          Aktif
          <Toggle label="Template aktif" checked={active} onChange={setActive} />
        </label>
      </CardHeader>
      <CardContent className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          <Field label="Judul" htmlFor="tpl-title">
            <Input id="tpl-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field
            label="Isi pesan"
            htmlFor="tpl-body"
            error={unknown.length > 0 ? `Tidak dikenal: ${unknown.map((u) => `[${u}]`).join(", ")}` : undefined}
          >
            <Textarea
              id="tpl-body"
              ref={bodyRef}
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={unknown.length > 0}
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {keys.map((key) => (
              <Button key={key} type="button" variant="outline" size="sm" onClick={() => insert(key)}>
                <Plus className="size-3.5" />
                {label(key)}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Button
              type="button"
              disabled={pending || unknown.length > 0}
              onClick={() =>
                start(async () => {
                  const res = await saveTemplateAction(row.key, { title, active, body: toStored(text, keys) });
                  setStatus({ ok: res.ok, message: res.ok ? "Tersimpan" : (res.message ?? "Gagal menyimpan.") });
                })
              }
            >
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
            {status && (
              <span role="status" className={cn("text-sm", status.ok ? "text-success" : "text-destructive")}>
                {status.message}
              </span>
            )}
          </div>
        </div>

        <div>
          <p className="text-muted-foreground mb-2 text-sm">Pratinjau</p>
          <div className="rounded-xl bg-[#efeae2] p-4 dark:bg-[#0b141a]">
            <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-sm whitespace-pre-wrap text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
              {preview(text, TEMPLATE_SAMPLES) || (
                <span className="text-[#667781]">
                  <MessageCircle className="inline size-4" />
                </span>
              )}
            </div>
            {!active && (
              <p className="mt-3 text-center text-xs text-[#667781]">Nonaktif: pesan memakai teks bawaan.</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
