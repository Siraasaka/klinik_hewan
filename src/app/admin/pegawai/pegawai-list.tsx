"use client";

import { useState, useTransition } from "react";
import { HeartPulse, MailCheck, Pencil, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { StaffRow } from "@/lib/db/staff";
import {
  inviteStaffAction,
  resendInviteAction,
  sendStaffPasswordResetAction,
  setStaffActiveAction,
  updateStaffAction,
} from "./actions";

type CreatableRole = StaffRole;

const ROLES: Array<{ value: CreatableRole; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: "vet", label: "Dokter", icon: Stethoscope },
  { value: "receptionist", label: "Resepsionis", icon: UserRound },
  { value: "paramedic", label: "Paramedis", icon: HeartPulse },
  { value: "admin", label: "Admin", icon: ShieldCheck },
];

const ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Admin",
  vet: "Dokter",
  receptionist: "Resepsionis",
  paramedic: "Paramedis",
};

const ROLE_TONE: Record<StaffRole, string> = {
  admin: "bg-pastel-lilac text-[oklch(0.42_0.13_300)]",
  vet: "bg-pastel-mint text-primary",
  receptionist: "bg-pastel-sky text-[oklch(0.42_0.12_240)]",
  paramedic: "bg-pastel-rose text-[oklch(0.48_0.15_15)]",
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Sebagian data lama sudah menulis gelar di nama ("drh. Sari"); jangan dobel.
const displayName = (s: StaffRow) =>
  s.title && !s.full_name.toLowerCase().startsWith(s.title.toLowerCase()) ? `${s.title} ${s.full_name}` : s.full_name;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const first = (errors: Record<string, string[]> | undefined) =>
  Object.fromEntries(Object.entries(errors ?? {}).map(([k, v]) => [k, v[0]]));

function RoleStatus({ row, pending }: { row: StaffRow; pending: boolean }) {
  if (pending) return <Badge variant="outline">Belum gabung</Badge>;
  if (!row.active) return <Badge variant="outline">Nonaktif</Badge>;
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", ROLE_TONE[row.role])}>
      {ROLE_LABEL[row.role]}
    </span>
  );
}

export function PegawaiList({
  initial: rows,
  pendingIds,
  selfId,
}: {
  initial: StaffRow[];
  pendingIds: string[];
  selfId: string;
}) {
  const pending = new Set(pendingIds);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader title="Pegawai">
        <InviteStaffSheet />
      </PageHeader>

      <Card>
        <CardContent className="px-0">
          <ul className="divide-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className={cn(
                  "flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5",
                  !row.active && "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold",
                    row.active ? ROLE_TONE[row.role] : "bg-muted",
                  )}
                >
                  {initials(row.full_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{displayName(row)}</p>
                  <p className="mt-1 md:hidden">
                    <RoleStatus row={row} pending={pending.has(row.id)} />
                  </p>
                  <p className="text-muted-foreground hidden truncate text-sm md:block">{row.email}</p>
                </div>
                <span className="tabular text-muted-foreground hidden w-32 text-sm lg:block">{row.phone}</span>
                <span className="text-muted-foreground hidden w-28 text-sm md:block">
                  {dateFormat.format(new Date(`${row.created_at}T00:00:00Z`))}
                </span>
                <span className="hidden w-28 justify-start md:flex">
                  <RoleStatus row={row} pending={pending.has(row.id)} />
                </span>
                <EditStaffSheet row={row} self={row.id === selfId} pending={pending.has(row.id)} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function RolePicker({ value, onChange }: { value: CreatableRole; onChange: (v: CreatableRole) => void }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium">Peran</legend>
      <div className="grid grid-cols-2 gap-2">
        {ROLES.map(({ value: v, label, icon: Icon }) => (
          <label
            key={v}
            className={cn(
              "has-focus-visible:ring-ring/50 flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors has-focus-visible:ring-3",
              value === v ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="role"
              value={v}
              checked={value === v}
              onChange={() => onChange(v)}
              className="sr-only"
            />
            <span className={cn("grid size-8 place-items-center rounded-lg", ROLE_TONE[v])}>
              <Icon className="size-4" />
            </span>
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TextField({
  id,
  label,
  error,
  ...props
}: { id: string; label: string; error?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={!!error} {...props} />
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

function Notice({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("text-sm", state.ok ? "text-success" : "text-destructive")}>
      {state.message}
    </p>
  );
}

function InviteStaffSheet() {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<CreatableRole>("vet");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(form: FormData) {
    start(async () => {
      const res = await inviteStaffAction(form);
      setErrors(first(res.errors));
      setMessage(res.ok ? null : (res.message ?? null));
      if (res.ok) setSentTo(String(form.get("email")));
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setSentTo(null);
          setErrors({});
          setMessage(null);
          setRole("vet");
        }
      }}
      label="Tambah pegawai"
      title={sentTo ? "Undangan terkirim" : "Tambah pegawai"}
    >
      {sentTo ? (
        <div className="space-y-5">
          <div className="bg-muted/60 flex items-start gap-3 rounded-xl p-4">
            <MailCheck className="text-primary mt-0.5 size-5 shrink-0" />
            <p className="text-sm">
              Undangan dikirim ke <span className="font-medium break-all">{sentTo}</span>. Pegawai klik{" "}
              <span className="font-medium">Gabung</span> di email lalu membuat sandi sendiri.
            </p>
          </div>
          <Button type="button" onClick={() => setOpen(false)}>
            Selesai
          </Button>
        </div>
      ) : (
        <form action={submit} className="space-y-4">
          <RolePicker value={role} onChange={setRole} />
          <TextField id="full_name" label="Nama lengkap" autoComplete="off" error={errors.full_name} />
          <TextField id="email" label="Email" type="email" autoComplete="off" error={errors.email} />
          {message && (
            <p role="alert" className="text-destructive text-sm">
              {message}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Mengirim…" : "Kirim undangan"}
          </Button>
        </form>
      )}
    </FormSheet>
  );
}

function EditStaffSheet({ row, self, pending: invitePending }: { row: StaffRow; self: boolean; pending: boolean }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<CreatableRole>(row.role);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();

  function submit(form: FormData) {
    if (!form.get("role")) form.set("role", role);
    start(async () => {
      const res = await updateStaffAction(row.id, form);
      const errs = first(res.errors);
      setError(res.ok ? null : (Object.values(errs)[0] ?? res.message ?? "Gagal menyimpan."));
      if (res.ok) setOpen(false);
    });
  }

  const email = (action: (id: string) => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const res = await action(row.id);
      setNotice({ ok: res.ok, message: res.message ?? (res.ok ? "Terkirim." : "Gagal.") });
    });

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setRole(row.role);
          setError(null);
          setNotice(null);
        }
      }}
      label="Ubah"
      title={displayName(row)}
      variant="ghost"
      size="sm"
      icon={<Pencil className="size-4" />}
      iconOnlyOnMobile
    >
      <div className="space-y-8">
        <form action={submit} className="space-y-4">
          {!self && <RolePicker value={role} onChange={setRole} />}
          <TextField id="full_name" label="Nama lengkap" defaultValue={row.full_name} />
          {role === "vet" && <TextField id="title" label="Gelar (opsional)" placeholder="drh." defaultValue={row.title ?? ""} />}
          <TextField id="phone" label="Telepon (opsional)" inputMode="tel" defaultValue={row.phone} />
          <div className="space-y-1.5">
            <Label htmlFor={`email-${row.id}`}>Email</Label>
            <Input id={`email-${row.id}`} value={row.email} readOnly disabled />
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan"}
          </Button>
        </form>

        <div className="space-y-3 border-t pt-6">
          {invitePending ? (
            <Button type="button" variant="outline" disabled={pending} onClick={() => email(resendInviteAction)}>
              Kirim ulang undangan
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled={pending} onClick={() => email(sendStaffPasswordResetAction)}>
              Kirim email ubah sandi
            </Button>
          )}
          <Notice state={notice} />
          {!self && (
            <Button
              type="button"
              variant={row.active ? "destructive" : "outline"}
              className="block"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await setStaffActiveAction(row.id, !row.active);
                  if (res.ok) setOpen(false);
                  else setError(res.message ?? "Gagal mengubah status.");
                })
              }
            >
              {row.active ? "Nonaktifkan akun" : "Aktifkan kembali"}
            </Button>
          )}
        </div>
      </div>
    </FormSheet>
  );
}
