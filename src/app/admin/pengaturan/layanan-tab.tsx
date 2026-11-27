"use client";

import { useState } from "react";
import { AlertTriangle, Pencil, Tag } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/domain/money";
import { addDays, todayWib } from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import type { ServicePrice, ServiceRow } from "./dummy";
import { Field, Toggle } from "./ui";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fmtDate = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`));

function currentPrice(row: ServiceRow): ServicePrice | undefined {
  return row.prices.find((p) => p.valid_to === null);
}

/** "150.000" → 150000. Hanya digit, tanpa float. */
function parseRupiahInput(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

export function LayananTab({ initial }: { initial: ServiceRow[] }) {
  // TODO(backend): ganti state lokal dengan data + server action dari services.ts.
  const [rows, setRows] = useState(initial);
  const update = (id: string, patch: Partial<ServiceRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const unpriced = rows.filter((r) => r.active && !currentPrice(r));
  const categories = [...new Set(rows.map((r) => r.category))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {unpriced.length > 0 ? (
          <p className="text-warning inline-flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="size-4" />
            {unpriced.length} layanan aktif belum bertarif
          </p>
        ) : (
          <span />
        )}
        <ServiceSheet
          categories={categories}
          existingCodes={rows.map((r) => r.code)}
          onSave={(data) =>
            setRows((rs) => [...rs, { ...data, id: crypto.randomUUID(), active: true, prices: [] }])
          }
        />
      </div>

      <Card>
        <CardContent className="px-0">
          {/* Desktop: tabel */}
          <table className="hidden w-full text-sm md:table">
            <thead className="text-muted-foreground text-left">
              <tr className="border-b">
                <th className="py-3 pl-6 font-medium">Layanan</th>
                <th className="py-3 font-medium">Kategori</th>
                <th className="py-3 text-right font-medium">Durasi</th>
                <th className="py-3 pr-4 text-right font-medium">Tarif berlaku</th>
                <th className="py-3 font-medium">Aktif</th>
                <th className="py-3 pr-6" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => {
                const price = currentPrice(row);
                return (
                  <tr key={row.id} className={cn(!row.active && "text-muted-foreground")}>
                    <td className="py-3 pl-6">
                      <p className="font-medium">{row.name}</p>
                      <p className="text-muted-foreground font-mono text-xs">{row.code}</p>
                    </td>
                    <td className="py-3">{row.category}</td>
                    <td className="tabular py-3 text-right">{row.duration_minutes} mnt</td>
                    <td className="tabular py-3 pr-4 text-right font-medium">
                      {price ? (
                        formatRupiah(price.price)
                      ) : row.active ? (
                        <Badge variant="destructive">Belum bertarif</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3">
                      <Toggle
                        label={`${row.name} aktif`}
                        checked={row.active}
                        onChange={(active) => update(row.id, { active })}
                      />
                    </td>
                    <td className="py-3 pr-6">
                      <RowActions row={row} categories={categories} rows={rows} update={update} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* HP: daftar ringkas */}
          <ul className="divide-y md:hidden">
            {rows.map((row) => {
              const price = currentPrice(row);
              return (
                <li key={row.id} className={cn("space-y-2 px-4 py-3", !row.active && "text-muted-foreground")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{row.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {row.category} · {row.duration_minutes} mnt
                      </p>
                    </div>
                    <Toggle
                      label={`${row.name} aktif`}
                      checked={row.active}
                      onChange={(active) => update(row.id, { active })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="tabular font-medium">
                      {price ? (
                        formatRupiah(price.price)
                      ) : row.active ? (
                        <Badge variant="destructive">Belum bertarif</Badge>
                      ) : (
                        "—"
                      )}
                    </span>
                    <RowActions row={row} categories={categories} rows={rows} update={update} />
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function RowActions({
  row,
  rows,
  categories,
  update,
}: {
  row: ServiceRow;
  rows: ServiceRow[];
  categories: string[];
  update: (id: string, patch: Partial<ServiceRow>) => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      <PriceSheet row={row} onSave={(prices) => update(row.id, { prices })} />
      <ServiceSheet
        row={row}
        categories={categories}
        existingCodes={rows.filter((r) => r.id !== row.id).map((r) => r.code)}
        onSave={(data) => update(row.id, data)}
      />
    </div>
  );
}

type ServiceInput = Pick<ServiceRow, "code" | "name" | "category" | "duration_minutes" | "description">;

function ServiceSheet({
  row,
  categories,
  existingCodes,
  onSave,
}: {
  row?: ServiceRow;
  categories: string[];
  existingCodes: string[];
  onSave: (data: ServiceInput) => void;
}) {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof ServiceInput, string>>>({});

  function submit(form: FormData) {
    const data: ServiceInput = {
      code: String(form.get("code") ?? "").trim(),
      name: String(form.get("name") ?? "").trim(),
      category: String(form.get("category") ?? "").trim(),
      duration_minutes: Number(form.get("duration")),
      description: String(form.get("description") ?? "").trim(),
    };
    const next: typeof errors = {};
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.code)) next.code = "Huruf kecil, angka, dan tanda minus.";
    else if (existingCodes.includes(data.code)) next.code = "Kode sudah dipakai.";
    if (!data.name) next.name = "Wajib diisi.";
    if (!data.category) next.category = "Wajib diisi.";
    if (!Number.isInteger(data.duration_minutes) || data.duration_minutes < 1 || data.duration_minutes > 480)
      next.duration_minutes = "1–480 menit.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSave(data);
    setOpen(false);
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setErrors({});
      }}
      label={row ? "Ubah" : "Tambah layanan"}
      title={row ? `Ubah ${row.name}` : "Tambah layanan"}
      variant={row ? "ghost" : "default"}
      size={row ? "sm" : "default"}
      icon={row ? <Pencil className="size-4" /> : undefined}
    >
      <form action={submit} className="space-y-4">
        <Field label="Nama layanan" htmlFor="svc-name" error={errors.name}>
          <Input id="svc-name" name="name" defaultValue={row?.name} aria-invalid={!!errors.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode" htmlFor="svc-code" error={errors.code}>
            <Input
              id="svc-code"
              name="code"
              defaultValue={row?.code}
              placeholder="periksa-umum"
              className="font-mono"
              aria-invalid={!!errors.code}
            />
          </Field>
          <Field label="Durasi (menit)" htmlFor="svc-duration" error={errors.duration_minutes}>
            <Input
              id="svc-duration"
              name="duration"
              type="number"
              min={1}
              max={480}
              defaultValue={row?.duration_minutes ?? 30}
              aria-invalid={!!errors.duration_minutes}
            />
          </Field>
        </div>
        <Field label="Kategori" htmlFor="svc-category" error={errors.category}>
          <Input
            id="svc-category"
            name="category"
            list="svc-categories"
            defaultValue={row?.category}
            aria-invalid={!!errors.category}
          />
          <datalist id="svc-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Deskripsi (opsional)" htmlFor="svc-desc">
          <Textarea id="svc-desc" name="description" rows={2} defaultValue={row?.description} />
        </Field>
        <Button type="submit">{row ? "Simpan" : "Tambah layanan"}</Button>
      </form>
    </FormSheet>
  );
}

function PriceSheet({ row, onSave }: { row: ServiceRow; onSave: (prices: ServicePrice[]) => void }) {
  const today = todayWib();
  const current = currentPrice(row);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const price = parseRupiahInput(amount);
    if (price === null) return setError("Isi tarif.");
    if (from < today) return setError("Tanggal berlaku tidak boleh di masa lalu.");
    // Aturan spec §3.1: tarif baru = baris baru; koreksi di hari yang sama menimpa.
    // TODO(backend): pindahkan aturan ini ke server (services.ts) + audit log.
    const rest = row.prices.filter((p) => p.valid_from !== from);
    const closed = rest.map((p) => (p.valid_to === null ? { ...p, valid_to: addDays(from, -1) } : p));
    onSave([{ price, valid_from: from, valid_to: null }, ...closed]);
    setOpen(false);
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setAmount("");
          setFrom(today);
          setError(null);
        }
      }}
      label="Tarif"
      title={`Tarif ${row.name}`}
      variant="ghost"
      size="sm"
      icon={<Tag className="size-4" />}
    >
      <div className="space-y-6">
        <div className="bg-muted/60 rounded-xl p-4">
          <p className="text-muted-foreground text-sm">Tarif berlaku</p>
          <p className="tabular font-heading mt-1 text-2xl font-semibold">
            {current ? formatRupiah(current.price) : "Belum bertarif"}
          </p>
        </div>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tarif baru (Rp)" htmlFor="price-amount">
              <Input
                id="price-amount"
                inputMode="numeric"
                placeholder="150.000"
                className="tabular"
                value={amount}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setAmount(n === null ? "" : n.toLocaleString("id-ID"));
                }}
              />
            </Field>
            <Field label="Berlaku mulai" htmlFor="price-from">
              <Input id="price-from" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button type="button" onClick={submit}>
            Simpan tarif
          </Button>
        </div>

        {row.prices.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Riwayat</p>
            <ul className="divide-y rounded-xl border text-sm">
              {row.prices.map((p) => (
                <li key={p.valid_from} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-muted-foreground">
                    {fmtDate(p.valid_from)} – {p.valid_to ? fmtDate(p.valid_to) : "sekarang"}
                  </span>
                  <span className="tabular font-medium">{formatRupiah(p.price)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </FormSheet>
  );
}
