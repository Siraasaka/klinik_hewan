"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { DoctorOption } from "@/lib/db/public-booking";
import { WEEKDAY_LABEL } from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import {
  createScheduleAction,
  createTimeOffAction,
  decideBookingAction,
  deleteTimeOffAction,
  toggleScheduleAction,
} from "./actions";

const INITIAL: FormState = { ok: false };

type ServerAction = (prev: FormState, formData: FormData) => Promise<FormState>;

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

function Field({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-input bg-card md:h-9 px-2.5 text-sm outline-none",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "rounded-lg border px-3 py-2 text-sm sm:col-span-2",
        state.ok
          ? "border-primary/30 bg-primary/5 text-primary"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {state.message}
    </p>
  );
}

export function ScheduleForm({ doctors }: { doctors: DoctorOption[] }) {
  const [state, action, pending] = useActionState(createScheduleAction, INITIAL);

  if (doctors.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Belum ada dokter aktif. Tambahkan staf berperan dokter lebih dulu.
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormAlert state={state} />
      <Field label="Dokter" htmlFor="sched-doctor" error={state.errors?.staff_id}>
        <NativeSelect id="sched-doctor" name="staff_id" required>
          {doctors.map((doctor) => (
            <option key={doctor.id} value={doctor.id}>
              {doctor.full_name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Hari" htmlFor="sched-weekday" error={state.errors?.weekday}>
        <NativeSelect id="sched-weekday" name="weekday" defaultValue="1" required>
          {WEEKDAY_LABEL.map((label, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Jam mulai" htmlFor="sched-start" error={state.errors?.start_time}>
        <Input id="sched-start" name="start_time" type="time" defaultValue="09:00" required />
      </Field>
      <Field label="Jam selesai" htmlFor="sched-end" error={state.errors?.end_time}>
        <Input id="sched-end" name="end_time" type="time" defaultValue="16:00" required />
      </Field>
      <Field
        label="Durasi slot (menit)"
        htmlFor="sched-slot"
        error={state.errors?.slot_minutes}
      >
        <Input
          id="sched-slot"
          name="slot_minutes"
          type="number"
          min={5}
          max={240}
          step={5}
          defaultValue={30}
          required
        />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Tambah jadwal"}
        </Button>
      </div>
    </form>
  );
}

export function TimeOffForm({ doctors }: { doctors: DoctorOption[] }) {
  const [state, action, pending] = useActionState(createTimeOffAction, INITIAL);

  if (doctors.length === 0) return null;

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormAlert state={state} />
      <Field label="Dokter" htmlFor="off-doctor" error={state.errors?.staff_id}>
        <NativeSelect id="off-doctor" name="staff_id" required>
          {doctors.map((doctor) => (
            <option key={doctor.id} value={doctor.id}>
              {doctor.full_name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Alasan (opsional)" htmlFor="off-reason" error={state.errors?.reason}>
        <Input id="off-reason" name="reason" placeholder="Cuti, operasi, seminar…" />
      </Field>
      <Field label="Mulai (WIB)" htmlFor="off-start" error={state.errors?.start}>
        <Input id="off-start" name="start" type="datetime-local" required />
      </Field>
      <Field label="Selesai (WIB)" htmlFor="off-end" error={state.errors?.end}>
        <Input id="off-end" name="end" type="datetime-local" required />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Blokir jam"}
        </Button>
      </div>
    </form>
  );
}

/** Tombol aksi satu baris tabel; pesan galat tampil tepat di bawahnya. */
export function RowAction({
  action,
  fields,
  label,
  variant = "outline",
  children,
}: {
  action: ServerAction;
  fields: Record<string, string>;
  label: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);

  return (
    <form action={formAction} className="flex flex-wrap items-center justify-end gap-1.5">
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      {children}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? "…" : label}
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive w-full text-right text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}

/** Keputusan booking: catatan + pilihan status dalam satu form. */
export function DecisionForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideBookingAction, INITIAL);

  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-1.5">
      <input type="hidden" name="id" value={id} />
      <Textarea
        name="note"
        rows={1}
        placeholder="Catatan (opsional)"
        aria-label="Catatan keputusan"
        className="min-h-8 w-40 py-1 text-xs"
      />
      <NativeSelect name="decision" defaultValue="confirm" aria-label="Keputusan" className="w-32">
        <option value="confirm">Konfirmasi</option>
        <option value="reject">Tolak</option>
        <option value="cancel">Batalkan</option>
      </NativeSelect>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Simpan"}
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive w-full text-right text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function ToggleScheduleButton({
  id,
  active,
  label,
}: {
  id: string;
  active: boolean;
  label: string;
}) {
  return (
    <RowAction
      action={toggleScheduleAction}
      fields={{ id, active: String(!active) }}
      label={label}
      variant={active ? "ghost" : "outline"}
    />
  );
}

export function DeleteTimeOffButton({ id }: { id: string }) {
  return (
    <RowAction
      action={deleteTimeOffAction}
      fields={{ id }}
      label="Hapus"
      variant="ghost"
    />
  );
}
