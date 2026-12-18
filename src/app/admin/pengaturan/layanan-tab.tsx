"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Pencil, Tag, Trash2 } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { FormSheet } from "@/components/form-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ServiceWithPrices } from "@/lib/db/services";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { parseRupiahInput, SERVICE_CATEGORIES, type PriceRow } from "@/lib/domain/service";
import { cn } from "@/lib/utils";
import { deleteServiceAction, saveServiceAction, setServiceActiveAction, setServicePriceAction } from "./actions";
import { Field, Toggle } from "./ui";

type ServiceRow = ServiceWithPrices;

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fmtDate = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`));

function currentPrice(row: ServiceRow): PriceRow | undefined {
  const today = todayWib();
  return row.prices.find((p) => p.valid_from <= today && (p.valid_to === null || p.valid_to >= today));
}

function ActiveToggle({ row }: { row: ServiceRow }) {
  const [pending, start] = useTransition();
  const [checked, setChecked] = useState(row.active);
  return (
    <Toggle
      label={`${row.name} aktif`}
      checked={checked}
      onChange={(active) => {
        if (pending) return;
        setChecked(active);
        start(async () => {
          const res = await setServiceActiveAction(row.id, active);
          if (!res.ok) setChecked(!active);
        });
      }}
    />
  );
}

export function LayananTab({ initial: rows }: { initial: ServiceRow[] }) {
  const unpriced = rows.filter((r) => r.active && !currentPrice(r));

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
        <ServiceSheet />
      </div>

      <Card>
        <CardContent className="px-0">
          { }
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
                    <td className="py-3">{SERVICE_CATEGORIES[row.category]}</td>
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
                      <ActiveToggle key={String(row.active)} row={row} />
                    </td>
                    <td className="py-3 pr-6">
                      <RowActions row={row} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          { }
          <ul className="divide-y md:hidden">
            {rows.map((row) => {
              const price = currentPrice(row);
              return (
                <li key={row.id} className={cn("space-y-2 px-4 py-3", !row.active && "text-muted-foreground")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{row.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {SERVICE_CATEGORIES[row.category]} · {row.duration_minutes} mnt
                      </p>
                    </div>
                    <ActiveToggle key={String(row.active)} row={row} />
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
                    <RowActions row={row} />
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

function RowActions({ row }: { row: ServiceRow }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-1">
        <PriceSheet row={row} />
        <ServiceSheet row={row} />
        <DeleteButton row={row} onError={setError} />
      </div>
      {error && (
        <p role="alert" className="text-destructive max-w-64 text-right text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

function DeleteButton({ row, onError }: { row: ServiceRow; onError: (message: string | null) => void }) {
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        start(async () => {
          const res = await deleteServiceAction(row.id);
          onError(res.ok ? null : (res.message ?? "Gagal menghapus layanan."));
        });
      }}
    >
      <ConfirmSubmit
        label={`Hapus ${row.name}`}
        message={`Hapus layanan ${row.name}? Tindakan ini tidak bisa dibatalkan.`}
      >
        <Trash2 className="size-4" />
      </ConfirmSubmit>
    </form>
  );
}

function ServiceSheet({ row }: { row?: ServiceRow }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [message, setMessage] = useState<string | null>(null);

  function submit(form: FormData) {
    start(async () => {
      const res = await saveServiceAction(row?.id ?? null, form);
      setErrors(res.errors ?? {});
      setMessage(res.ok ? null : (res.message ?? null));
      if (res.ok) setOpen(false);
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setErrors({});
          setMessage(null);
        }
      }}
      label={row ? "Ubah" : "Tambah layanan"}
      title={row ? `Ubah ${row.name}` : "Tambah layanan"}
      variant={row ? "ghost" : "default"}
      size={row ? "sm" : "default"}
      icon={row ? <Pencil className="size-4" /> : undefined}
    >
      <form action={submit} className="space-y-4">
        {message && (
          <p role="alert" className="text-destructive text-sm">
            {message}
          </p>
        )}
        <Field label="Nama layanan" htmlFor="svc-name" error={errors.name?.[0]}>
          <Input id="svc-name" name="name" defaultValue={row?.name} aria-invalid={!!errors.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode" htmlFor="svc-code" error={errors.code?.[0]}>
            <Input
              id="svc-code"
              name="code"
              defaultValue={row?.code}
              placeholder="PERIKSA-UMUM"
              className="font-mono"
              aria-invalid={!!errors.code}
            />
          </Field>
          <Field label="Durasi (menit)" htmlFor="svc-duration" error={errors.duration_minutes?.[0]}>
            <Input
              id="svc-duration"
              name="duration"
              type="number"
              min={1}
              max={1440}
              defaultValue={row?.duration_minutes ?? 30}
              aria-invalid={!!errors.duration_minutes}
            />
          </Field>
        </div>
        <Field label="Kategori" htmlFor="svc-category" error={errors.category?.[0]}>
          <select
            id="svc-category"
            name="category"
            defaultValue={row?.category ?? ""}
            aria-invalid={!!errors.category}
            className="border-input bg-background h-10 w-full rounded-lg border px-3 text-sm"
          >
            <option value="" disabled>
              Pilih kategori
            </option>
            {Object.entries(SERVICE_CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deskripsi (opsional)" htmlFor="svc-desc">
          <Textarea id="svc-desc" name="description" rows={2} defaultValue={row?.description} />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : row ? "Simpan" : "Tambah layanan"}
        </Button>
      </form>
    </FormSheet>
  );
}

function PriceSheet({ row }: { row: ServiceRow }) {
  const today = todayWib();
  const current = currentPrice(row);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit() {
    if (parseRupiahInput(amount) === null) return setError("Isi tarif.");
    if (from < today) return setError("Tanggal berlaku tidak boleh di masa lalu.");
    start(async () => {
      const res = await setServicePriceAction(row.id, amount, from);
      if (res.ok) setOpen(false);
      else setError(res.message ?? "Gagal menyimpan tarif.");
    });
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
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan tarif"}
          </Button>
        </div>

        {row.prices.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Riwayat</p>
            <ul className="divide-y rounded-xl border text-sm">
              {row.prices.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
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
