"use client";

import { useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarPlus, Check, MoreHorizontal, Pencil, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FormState } from "@/lib/action";
import { flowAction, flowStep } from "@/lib/domain/visit-flow";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";
import { createMedicalRecordAction } from "../../medis/actions";
import { advanceVisitAction, saveQuickVitalsAction, saveReceptionNoteAction } from "./actions";
import { FollowUpSheet, type FollowUpOptions } from "./booking-lanjutan";

const STEPS = ["Booking", "Diperiksa", "Selesai"];

/** Alur Booking → Diperiksa → Selesai + tombol utama. Di HP tombol menempel di bawah. */
export function VisitFlow({
  visitId,
  status,
  color,
  followUp,
  invoiceId,
}: {
  visitId: string;
  status: VisitStatus;
  color: string;
  followUp: FollowUpOptions;
  invoiceId: string | null;
}) {
  const step = flowStep(status);
  const action = flowAction(status);
  const [followOpen, setFollowOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    action &&
    start(async () => {
      const res = await advanceVisitAction(visitId, action);
      setError(res.ok ? null : (res.message ?? "Gagal mengubah status."));
    });

  const buttons = (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-xl" aria-label="Lainnya">
            <MoreHorizontal className="size-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setFollowOpen(true)}>
            <CalendarPlus className="size-4" />
            Booking lanjutan
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={invoiceId ? `/admin/kasir/${invoiceId}/struk?format=58` : "/admin/kasir"}>
              {invoiceId ? "Lihat invoice" : "Buka kasir"}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {!action && step === 2 && (
        <Button variant="outline" className="h-11 rounded-xl" onClick={() => setFollowOpen(true)}>
          <CalendarPlus className="size-4" />
          Booking lanjutan
        </Button>
      )}
      {action && (
        <Button
          onClick={run}
          disabled={pending}
          className="bg-foreground text-background hover:bg-foreground/90 font-heading h-11 flex-1 rounded-xl px-6 text-[15px] font-semibold md:flex-none"
        >
          {action === "in_exam" ? <Play className="size-4" /> : <Check className="size-4" />}
          {action === "in_exam" ? "Mulai" : "Selesai"}
        </Button>
      )}
    </>
  );

  return (
    <>
      <div className="bg-card flex items-center gap-3 rounded-2xl border p-3 pl-4" style={{ "--c": color } as CSSProperties}>
        <ol className="flex flex-1 items-center gap-2 text-[13px]" aria-label="Tahap kunjungan">
          {STEPS.map((label, i) => (
            <li key={label} className="contents">
              <span
                className={cn(
                  "flex items-center gap-1.5",
                  i > step ? "text-muted-foreground" : "",
                  i === step && "font-semibold",
                )}
              >
                <span
                  className={cn(
                    "grid size-[22px] place-items-center rounded-full border-2",
                    i < step || (i === step && step === 2) ? "border-[var(--c)] bg-[var(--c)] text-white" : "",
                    i === step && step < 2 && "border-[var(--c)] shadow-[0_0_0_4px_color-mix(in_oklab,var(--c)_20%,transparent)]",
                  )}
                >
                  {(i < step || (i === step && step === 2)) && <Check className="size-3 stroke-[3]" />}
                </span>
                {label}
              </span>
              {i < 2 && <span className={cn("h-0.5 max-w-16 flex-1", i < step ? "bg-[var(--c)]" : "bg-border")} />}
            </li>
          ))}
        </ol>
        <div className={cn("gap-2", action ? "hidden md:flex" : "flex")}>{buttons}</div>
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <FollowUpSheet visitId={visitId} options={followUp} open={followOpen} onOpenChange={setFollowOpen} />
      {action && <div className="bg-card fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t p-3 md:hidden">{buttons}</div>}
    </>
  );
}

const fmtKg = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

/** Angka besar berat & suhu; pensil = ubah langsung. */
export function VitalTiles({
  visitId,
  weight,
  temperature,
  weights,
  canEdit,
}: {
  visitId: string;
  weight: number | null;
  temperature: number | null;
  weights: { kg: number; year: number }[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>({ ok: false });
  const first = weights[0];
  const delta = first && weight !== null && weights.length > 1 ? Math.round((weight - first.kg) * 100) / 100 : 0;
  const max = Math.max(...weights.map((w) => w.kg), 0);
  const min = Math.min(...weights.map((w) => w.kg), max);
  const spark = weights
    .map((w, i) => `${(i / Math.max(weights.length - 1, 1)) * 86 + 2},${34 - ((w.kg - min) / (max - min || 1)) * 30}`)
    .join(" ");

  if (editing) {
    return (
      <form
        className="bg-card grid grid-cols-2 gap-3 rounded-2xl border p-4"
        action={(fd) =>
          start(async () => {
            const res = await saveQuickVitalsAction(visitId, fd);
            setState(res);
            if (res.ok) setEditing(false);
          })
        }
      >
        <label className="text-sm font-medium">
          Berat (kg)
          <input name="weight_kg" inputMode="decimal" defaultValue={weight ?? ""} className="mt-1 h-11 w-full rounded-xl border px-3 text-lg" />
          {state.errors?.weight_kg && <span className="text-destructive text-xs">{state.errors.weight_kg[0]}</span>}
        </label>
        <label className="text-sm font-medium">
          Suhu (°C)
          <input name="temperature_c" inputMode="decimal" defaultValue={temperature ?? ""} className="mt-1 h-11 w-full rounded-xl border px-3 text-lg" />
          {state.errors?.temperature_c && <span className="text-destructive text-xs">{state.errors.temperature_c[0]}</span>}
        </label>
        {state.message && <p className="text-destructive col-span-2 text-sm">{state.message}</p>}
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Batal
          </Button>
          <Button disabled={pending}>Simpan</Button>
        </div>
      </form>
    );
  }

  const tile = "bg-card relative rounded-2xl border p-4 text-left";
  const edit = canEdit ? () => setEditing(true) : undefined;
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" onClick={edit} disabled={!canEdit} className={tile}>
        <span className="text-muted-foreground text-xs font-medium">Berat</span>
        <span className="font-heading block text-3xl leading-tight font-semibold tabular-nums md:text-4xl">
          {weight !== null ? fmtKg(weight) : "-"}
          <span className="text-muted-foreground ml-0.5 text-base font-medium">kg</span>
        </span>
        <span className={cn("text-xs font-medium", delta < 0 ? "text-orange-700" : "text-muted-foreground")}>
          {delta !== 0 && first
            ? `${delta < 0 ? "Turun" : "Naik"} ${fmtKg(Math.abs(delta))} kg sejak ${first.year}`
            : canEdit
              ? "Ketuk untuk isi"
              : " "}
        </span>
        {weights.length > 1 && (
          <svg viewBox="0 0 90 36" className="absolute right-4 bottom-4 hidden h-9 w-24 md:block" aria-hidden="true">
            <polyline points={spark} fill="none" stroke="var(--c)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <button type="button" onClick={edit} disabled={!canEdit} className={tile}>
        <span className="text-muted-foreground text-xs font-medium">Suhu</span>
        <span className="font-heading block text-3xl leading-tight font-semibold tabular-nums md:text-4xl">
          {temperature !== null ? fmtKg(temperature) : "-"}
          <span className="text-muted-foreground ml-0.5 text-base font-medium">°C</span>
        </span>
        <span className="text-muted-foreground text-xs">
          {temperature === null ? (canEdit ? "Ketuk untuk isi" : " ") : temperature > 39.2 ? "Demam" : temperature < 37.5 ? "Rendah" : "Normal"}
        </span>
        {canEdit && <Pencil className="text-muted-foreground absolute top-4 right-4 size-4" />}
      </button>
    </div>
  );
}

const COMMON_DIAGNOSES = ["Gastritis", "FIP", "Panleukopenia", "Cacingan", "Scabies", "Flu kucing", "Bunting"];

const splitDx = (text: string) =>
  text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

type Notes = { subjective: string; objective: string; assessment: string; plan: string };

const IDLE: FormState = { ok: false };

/** Catatan pemeriksaan: tampil sebagai daftar polos, Ubah = form. Simpan = versi baru rekam medis. */
export function VisitNotes({
  visitId,
  recordId,
  initial,
  canWrite,
  canRecord,
  color,
  children,
}: {
  visitId: string;
  recordId: string | null;
  initial: Notes;
  canWrite: boolean;
  canRecord: boolean;
  color: string;
  children?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [dx, setDx] = useState(initial.assessment);
  const [state, setState] = useState<FormState>(IDLE);
  const [pending, start] = useTransition();
  const action = (fd: FormData) =>
    start(async () => {
      const res = await createMedicalRecordAction(IDLE, fd);
      setState(res);
      if (res.ok) setEditing(false);
    });

  const chosen = splitDx(dx);
  const toggle = (name: string) =>
    setDx(chosen.includes(name) ? chosen.filter((d) => d !== name).join(", ") : [...chosen, name].join(", "));
  const editable = canWrite && canRecord;
  const field = "px-4 py-3.5 [&+&]:border-t";
  const label = "text-muted-foreground text-xs font-semibold";

  if (editing) {
    return (
      <form action={action} className="bg-card overflow-hidden rounded-2xl border">
        <input type="hidden" name="visit_id" value={visitId} />
        {recordId && <input type="hidden" name="supersedes_id" value={recordId} />}
        {(
          [
            ["subjective", "Gejala", initial.subjective],
            ["objective", "Temuan", initial.objective],
          ] as const
        ).map(([name, text, value]) => (
          <label key={name} className={cn(field, "block")}>
            <span className={label}>{text}</span>
            <textarea name={name} defaultValue={value} rows={2} className="mt-1 w-full resize-y rounded-xl border px-3 py-2" />
          </label>
        ))}
        <div className={field}>
          <span className={label}>Diagnosis</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[...new Set([...COMMON_DIAGNOSES, ...chosen])].map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => toggle(name)}
                style={{ "--c": color } as CSSProperties}
                className={cn(
                  "rounded-full px-3 py-1 text-[13px]",
                  chosen.includes(name) ? "bg-[var(--c)] font-medium text-white" : "bg-muted",
                )}
              >
                {name}
              </button>
            ))}
          </div>
          <input
            name="assessment"
            value={dx}
            onChange={(e) => setDx(e.target.value)}
            placeholder="Atau ketik, pisahkan dengan koma"
            className="mt-2 h-10 w-full rounded-xl border px-3"
          />
        </div>
        <label className={cn(field, "block")}>
          <span className={label}>Saran obat</span>
          <textarea name="plan" defaultValue={initial.plan} rows={2} className="mt-1 w-full resize-y rounded-xl border px-3 py-2" />
        </label>
        <div className="flex items-center justify-end gap-2 border-t px-4 py-3">
          {state.message && !state.ok && <p className="text-destructive mr-auto text-sm">{state.message}</p>}
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Batal
          </Button>
          <Button disabled={pending}>Simpan catatan</Button>
        </div>
      </form>
    );
  }

  const rows: [string, string, boolean?][] = [
    ["Gejala", initial.subjective],
    ["Temuan", initial.objective],
    ["Diagnosis", initial.assessment, true],
    ["Saran obat", initial.plan],
  ];
  return (
    <section className="bg-card overflow-hidden rounded-2xl border" style={{ "--c": color } as CSSProperties}>
      {rows.map(([title, value, chips], i) => (
        <button
          key={title}
          type="button"
          disabled={!editable}
          onClick={() => setEditing(true)}
          className={cn(field, "hover:bg-muted/40 block w-full text-left disabled:hover:bg-transparent")}
        >
          <span className={label}>{title}</span>
          {value && chips ? (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {splitDx(value).map((d) => (
                <span key={d} className="rounded-full bg-[var(--c)] px-3 py-1 text-[13px] font-medium text-white">
                  {d}
                </span>
              ))}
            </span>
          ) : (
            <span className={cn("mt-1 block text-[15px] whitespace-pre-line", !value && "text-muted-foreground/70")}>
              {value || (editable ? "Ketuk untuk isi" : canWrite && i === 0 ? "Klik Mulai dulu untuk mengisi catatan" : "-")}
            </span>
          )}
        </button>
      ))}
      {children}
    </section>
  );
}

/** Pesan untuk resepsionis: ketuk untuk menulis, simpan inline. */
export function ReceptionNote({ visitId, initial }: { visitId: string; initial: string | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initial ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="border-t px-4 py-3.5">
      <span className="text-muted-foreground text-xs font-semibold">Pesan untuk resepsionis</span>
      {editing ? (
        <div className="mt-1 space-y-2">
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={2}
            maxLength={500}
            autoFocus
            className="w-full rounded-xl border px-3 py-2"
          />
          {error && <p className="text-destructive text-sm">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Batal
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await saveReceptionNoteAction(visitId, value);
                  if (res.ok) setEditing(false);
                  else setError(res.message ?? "Gagal menyimpan.");
                })
              }
            >
              Simpan
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="mt-1 block w-full text-left text-[15px]">
          {initial || <span className="text-muted-foreground/70">Ketuk untuk menulis</span>}
        </button>
      )}
    </div>
  );
}
