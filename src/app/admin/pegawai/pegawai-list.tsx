"use client";

import { useState } from "react";
import { Check, Copy, HeartPulse, Pencil, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { StaffRow } from "./dummy";

// Owner dan admin digabung di UI (spec §4.6): keduanya tampil "Admin".
type CreatableRole = Exclude<StaffRole, "owner">;

const ROLES: Array<{ value: CreatableRole; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: "vet", label: "Dokter", icon: Stethoscope },
  { value: "receptionist", label: "Resepsionis", icon: UserRound },
  { value: "paramedic", label: "Paramedis", icon: HeartPulse },
  { value: "admin", label: "Admin", icon: ShieldCheck },
];

const ROLE_LABEL: Record<StaffRole, string> = {
  owner: "Admin",
  admin: "Admin",
  vet: "Dokter",
  receptionist: "Resepsionis",
  paramedic: "Paramedis",
};

const ROLE_TONE: Record<StaffRole, string> = {
  owner: "bg-pastel-lilac text-[oklch(0.42_0.13_300)]",
  admin: "bg-pastel-lilac text-[oklch(0.42_0.13_300)]",
  vet: "bg-pastel-mint text-primary",
  receptionist: "bg-pastel-sky text-[oklch(0.42_0.12_240)]",
  paramedic: "bg-pastel-rose text-[oklch(0.48_0.15_15)]",
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const displayName = (s: StaffRow) => (s.title ? `${s.title} ${s.full_name}` : s.full_name);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** TODO(backend): password sementara dibuat di server (spec §4.3), bukan di browser. */
function tempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function PegawaiList({ initial, selfId }: { initial: StaffRow[]; selfId: string }) {
  // TODO(backend): ganti state lokal dengan server action (createStaffAction, dll.).
  const [rows, setRows] = useState(initial);
  const update = (id: string, patch: Partial<StaffRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader title="Pegawai">
        <CreateStaffSheet
          emails={rows.map((r) => r.email.toLowerCase())}
          onCreate={(row) => setRows((rs) => [...rs, row])}
        />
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
                  <p className="text-muted-foreground truncate text-sm">{row.email}</p>
                </div>
                <span className="tabular text-muted-foreground hidden w-32 text-sm lg:block">{row.phone}</span>
                <span className="text-muted-foreground hidden w-28 text-sm md:block">
                  {dateFormat.format(new Date(`${row.created_at}T00:00:00Z`))}
                </span>
                <span className="flex w-28 justify-start">
                  {row.active ? (
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", ROLE_TONE[row.role])}>
                      {ROLE_LABEL[row.role]}
                    </span>
                  ) : (
                    <Badge variant="outline">Nonaktif</Badge>
                  )}
                </span>
                <EditStaffSheet row={row} self={row.id === selfId} onSave={(patch) => update(row.id, patch)} />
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

function CreateStaffSheet({ emails, onCreate }: { emails: string[]; onCreate: (row: StaffRow) => void }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<CreatableRole>("vet");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  function submit(form: FormData) {
    const full_name = String(form.get("full_name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const phone = String(form.get("phone") ?? "").trim();
    const title = String(form.get("title") ?? "").trim();
    const next: Record<string, string> = {};
    if (!full_name) next.full_name = "Wajib diisi.";
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Email tidak valid.";
    else if (emails.includes(email.toLowerCase())) next.email = "Email sudah dipakai.";
    if (role === "vet" && !title) next.title = "Wajib untuk dokter.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    onCreate({
      id: crypto.randomUUID(),
      full_name,
      email,
      phone,
      role,
      title: role === "vet" ? title : null,
      active: true,
      created_at: new Date().toISOString().slice(0, 10),
    });
    setCreated({ email, password: tempPassword() });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setCreated(null);
          setErrors({});
          setRole("vet");
        }
      }}
      label="Tambah pegawai"
      title={created ? "Akun dibuat" : "Tambah pegawai"}
    >
      {created ? (
        <PasswordCard email={created.email} password={created.password} onDone={() => setOpen(false)} />
      ) : (
        <form action={submit} className="space-y-4">
          <RolePicker value={role} onChange={setRole} />
          <TextField id="full_name" label="Nama lengkap" autoComplete="off" error={errors.full_name} />
          {role === "vet" && <TextField id="title" label="Gelar" placeholder="drh." error={errors.title} />}
          <TextField id="email" label="Email" type="email" autoComplete="off" error={errors.email} />
          <TextField id="phone" label="Telepon (opsional)" inputMode="tel" />
          <Button type="submit">Buat akun</Button>
        </form>
      )}
    </FormSheet>
  );
}

function PasswordCard({ email, password, onDone }: { email: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-5">
      <div className="bg-muted/60 space-y-3 rounded-xl p-4">
        <div>
          <p className="text-muted-foreground text-xs">Email</p>
          <p className="font-medium break-all">{email}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Password sementara</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="bg-card flex-1 rounded-lg border px-3 py-2 font-mono text-base tracking-wide break-all">
              {password}
            </code>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(`Email: ${email}\nPassword: ${password}`);
                setCopied(true);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Tersalin" : "Salin"}
            </Button>
          </div>
        </div>
      </div>
      <p className="text-warning text-sm font-medium">Password ini hanya tampil sekali.</p>
      <Button type="button" onClick={onDone}>
        Selesai
      </Button>
    </div>
  );
}

function EditStaffSheet({
  row,
  self,
  onSave,
}: {
  row: StaffRow;
  self: boolean;
  onSave: (patch: Partial<StaffRow>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<CreatableRole>(row.role === "owner" ? "admin" : row.role);
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState<string | null>(null);

  function submit(form: FormData) {
    const full_name = String(form.get("full_name") ?? "").trim();
    const title = String(form.get("title") ?? "").trim();
    if (!full_name) return setError("Nama wajib diisi.");
    if (role === "vet" && !title) return setError("Gelar wajib untuk dokter.");
    onSave({
      full_name,
      phone: String(form.get("phone") ?? "").trim(),
      title: role === "vet" ? title : null,
      // Pemilik (owner) tetap owner di DB; peran sendiri tidak bisa diubah.
      role: self || row.role === "owner" ? row.role : role,
    });
    setOpen(false);
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setRole(row.role === "owner" ? "admin" : row.role);
          setError(null);
          setReset(null);
        }
      }}
      label="Ubah"
      title={displayName(row)}
      variant="ghost"
      size="sm"
      icon={<Pencil className="size-4" />}
    >
      <div className="space-y-8">
        <form action={submit} className="space-y-4">
          {!self && row.role !== "owner" && <RolePicker value={role} onChange={setRole} />}
          <TextField id="full_name" label="Nama lengkap" defaultValue={row.full_name} />
          {role === "vet" && <TextField id="title" label="Gelar" defaultValue={row.title ?? ""} />}
          <TextField id="phone" label="Telepon" inputMode="tel" defaultValue={row.phone} />
          <div className="space-y-1.5">
            <Label htmlFor={`email-${row.id}`}>Email</Label>
            <Input id={`email-${row.id}`} value={row.email} readOnly disabled />
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button type="submit">Simpan</Button>
        </form>

        <div className="space-y-4 border-t pt-6">
          {reset ? (
            <PasswordCard email={row.email} password={reset} onDone={() => setReset(null)} />
          ) : (
            <Button type="button" variant="outline" onClick={() => setReset(tempPassword())}>
              Buat password sementara baru
            </Button>
          )}
          {!self && (
            <Button
              type="button"
              variant={row.active ? "destructive" : "outline"}
              className="block"
              onClick={() => {
                onSave({ active: !row.active });
                setOpen(false);
              }}
            >
              {row.active ? "Nonaktifkan akun" : "Aktifkan kembali"}
            </Button>
          )}
        </div>
      </div>
    </FormSheet>
  );
}
