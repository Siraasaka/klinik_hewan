"use client";

import { useState } from "react";
import { useActionState } from "react";
import { BedDouble, FileText, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { BoardingLog, BoardingStay, Kennel } from "@/lib/db/boarding";
import type { OwnerPetOption } from "@/lib/db/patients";
import type { QueueRow } from "@/lib/domain/queue";
import { boardingLogKinds, kennelKinds } from "@/lib/domain/boarding";
import { formatRupiah } from "@/lib/domain/money";
import {
  createDailyNote,
  createKennelAction,
  createStay,
  dischargeStayAction,
  updateKennelAction,
} from "./actions";

const logKindLabel: Record<(typeof boardingLogKinds)[number], string> = {
  note: "Catatan",
  feeding: "Makan",
  medication: "Obat",
  vitals: "Tanda vital",
};

const kennelKindLabel: Record<(typeof kennelKinds)[number], string> = {
  inap: "Rawat inap",
  penitipan: "Penitipan",
  isolasi: "Isolasi",
};

const DATE_TIME = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function Message({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role="alert" className={state.ok ? "text-sm text-primary" : "text-sm text-destructive"}>
      {state.message}
    </p>
  );
}

export function CreateStayForm({
  pets,
  kennels,
  visits,
  today,
  defaultPetId = "",
  defaultVisitId = "",
  defaultKind = "inap",
}: {
  pets: OwnerPetOption[];
  kennels: Kennel[];
  visits: QueueRow[];
  today: string;
  defaultPetId?: string;
  defaultVisitId?: string;
  defaultKind?: string;
}) {
  const [state, action, pending] = useActionState(createStay, { ok: false } satisfies FormState);
  const [kennelId, setKennelId] = useState("");
  const [dailyRate, setDailyRate] = useState("0");
  const [kind, setKind] = useState(defaultKind);

  function chooseKennel(id: string) {
    setKennelId(id);
    const kennel = kennels.find((item) => item.id === id);
    if (!kennel) return;
    setDailyRate(String(kennel.daily_rate));
    setKind(kennel.kind === "penitipan" ? "penitipan" : "inap");
  }

  return (
    <form action={action} className="space-y-4 rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">
        Catat hewan yang dirawat inap atau dititipkan.
      </p>
      <Message state={state} />

      {kennels.length === 0 && (
        <p className="rounded-lg bg-warning/10 p-3 text-sm text-warning">
          Semua kandang sedang terisi atau rusak. Kosongkan kandang dulu lewat
          menu Kelola kandang.
        </p>
      )}

      <div>
        <Label htmlFor="pet_id">Hewan</Label>
        <select
          id="pet_id"
          name="pet_id"
          required
          defaultValue={defaultPetId}
          className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
        >
          <option value="">Pilih hewan</option>
          {pets.map((pet) => (
            <option key={pet.pet_id} value={pet.pet_id}>
              {pet.pet_name} · {pet.client_name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <Label htmlFor="visit_id">Kunjungan (opsional)</Label>
        <select
          id="visit_id"
          name="visit_id"
          defaultValue={defaultVisitId}
          className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
        >
          <option value="">Tanpa kunjungan</option>
          {visits.map((visit) => (
            <option key={visit.id} value={visit.id}>
              Antrean {String(visit.queue_number).padStart(2, "0")} · {visit.pet_name} ·{" "}
              {visit.client_name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">
          Jika dipilih, tarif hunian masuk otomatis ke invoice kunjungan.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="kennel_id">Kandang</Label>
          <select
            id="kennel_id"
            name="kennel_id"
            required
            value={kennelId}
            onChange={(event) => chooseKennel(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Pilih kandang</option>
            {kennels.map((kennel) => (
              <option key={kennel.id} value={kennel.id}>
                {kennel.code} · {kennelKindLabel[kennel.kind as keyof typeof kennelKindLabel] ?? kennel.kind}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="stay_kind">Jenis</Label>
          <select
            id="stay_kind"
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="inap">Rawat inap</option>
            <option value="penitipan">Penitipan</option>
          </select>
        </div>
        <div>
          <Label htmlFor="admitted_on">Mulai</Label>
          <Input id="admitted_on" name="admitted_on" type="date" defaultValue={today} required />
        </div>
        <div>
          <Label htmlFor="daily_rate">Tarif harian (Rp)</Label>
          <Input
            id="daily_rate"
            name="daily_rate"
            type="number"
            min="0"
            step="1"
            value={dailyRate}
            onChange={(event) => setDailyRate(event.target.value)}
            required
          />
        </div>
      </div>

      <div>
        <Label htmlFor="notes">Catatan</Label>
        <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
      </div>

      <Button type="submit" disabled={pending || kennels.length === 0}>
        {pending ? "Menyimpan…" : "Catat hunian"}
      </Button>
    </form>
  );
}

export function KennelManager({ kennels }: { kennels: Kennel[] }) {
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">Tambah kandang</h2>
          <p className="text-sm text-muted-foreground">
            Ukuran dan tarif dipakai sebagai informasi di dashboard.
          </p>
        </div>
        <KennelCreateForm />
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Daftar kandang ({kennels.length})</h2>
        {kennels.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada kandang.</p>
        ) : (
          <ul className="space-y-2">
            {kennels.map((kennel) => (
              <li key={kennel.id} className="rounded-xl border">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <div>
                      <p className="font-medium">
                        {kennel.code} · {kennelKindLabel[kennel.kind as keyof typeof kennelKindLabel] ?? kennel.kind}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {kennel.size_label ?? "Ukuran belum diisi"} ·{" "}
                        {formatRupiah(kennel.daily_rate)}/hari · kapasitas {kennel.capacity}
                      </p>
                    </div>
                    <span className="flex items-center gap-2">
                      <span
                        className={
                          kennel.active
                            ? "rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                            : "bg-destructive/10 text-destructive rounded-full px-2 py-0.5 text-xs"
                        }
                      >
                        {kennel.active ? "Tersedia" : "Rusak / nonaktif"}
                      </span>
                      <Pencil className="text-muted-foreground size-3.5" />
                    </span>
                  </summary>
                  <div className="border-t p-3">
                    <KennelEditForm kennel={kennel} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function KennelFields({ kennel }: { kennel?: Kennel }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`code-${kennel?.id ?? "new"}`}>Kode</Label>
        <Input
          id={`code-${kennel?.id ?? "new"}`}
          name="code"
          defaultValue={kennel?.code}
          placeholder="K01"
          required
          maxLength={20}
        />
      </div>
      <div>
        <Label htmlFor={`kind-${kennel?.id ?? "new"}`}>Tipe</Label>
        <select
          id={`kind-${kennel?.id ?? "new"}`}
          name="kind"
          defaultValue={kennel?.kind ?? "inap"}
          className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
        >
          {kennelKinds.map((kind) => (
            <option key={kind} value={kind}>
              {kennelKindLabel[kind]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor={`size-${kennel?.id ?? "new"}`}>Ukuran</Label>
        <Input
          id={`size-${kennel?.id ?? "new"}`}
          name="size_label"
          defaultValue={kennel?.size_label ?? ""}
          placeholder="2 x 2 m"
          maxLength={40}
        />
      </div>
      <div>
        <Label htmlFor={`rate-${kennel?.id ?? "new"}`}>Tarif harian (Rp)</Label>
        <Input
          id={`rate-${kennel?.id ?? "new"}`}
          name="daily_rate"
          type="number"
          min="0"
          step="1"
          defaultValue={kennel?.daily_rate ?? 0}
          required
        />
      </div>
      <div>
        <Label htmlFor={`capacity-${kennel?.id ?? "new"}`}>Kapasitas</Label>
        <Input
          id={`capacity-${kennel?.id ?? "new"}`}
          name="capacity"
          type="number"
          min="1"
          max="50"
          step="1"
          defaultValue={kennel?.capacity ?? 1}
          required
        />
      </div>
      <div>
        <Label htmlFor={`active-${kennel?.id ?? "new"}`}>Status</Label>
        <select
          id={`active-${kennel?.id ?? "new"}`}
          name="active"
          defaultValue={String(kennel?.active ?? true)}
          className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
        >
          <option value="true">Tersedia</option>
          <option value="false">Rusak / nonaktif</option>
        </select>
      </div>
    </div>
  );
}

function KennelCreateForm() {
  const [state, action, pending] = useActionState(createKennelAction, { ok: false } satisfies FormState);
  return (
    <form action={action} className="space-y-3 rounded-xl border bg-card p-4">
      <Message state={state} />
      <KennelFields />
      <Button type="submit" disabled={pending} size="sm">
        <Plus className="size-4" />
        {pending ? "Menyimpan…" : "Tambah kandang"}
      </Button>
    </form>
  );
}

function KennelEditForm({ kennel }: { kennel: Kennel }) {
  const [state, action, pending] = useActionState(updateKennelAction, { ok: false } satisfies FormState);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={kennel.id} />
      <Message state={state} />
      <KennelFields kennel={kennel} />
      <Button type="submit" disabled={pending} size="sm">
        <Pencil className="size-4" />
        {pending ? "Menyimpan…" : "Simpan perubahan"}
      </Button>
    </form>
  );
}

export function StayActions({
  stay,
  logs,
  today,
  canNote,
}: {
  stay: BoardingStay;
  logs: BoardingLog[];
  today: string;
  canNote: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {canNote && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm">
              <FileText className="size-4" />
              Catatan
            </Button>
          </SheetTrigger>
          <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
            <SheetHeader className="border-b px-6 py-5">
              <SheetTitle className="text-lg font-semibold">
                Catatan harian · {stay.pet_name}
              </SheetTitle>
              <SheetDescription>
                Kandang {stay.kennel_code ?? "-"} · {logs.length} catatan tersimpan.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-8">
              <DailyNoteForm stay={stay} />
              <section className="space-y-3">
                <h3 className="text-sm font-semibold">Riwayat catatan</h3>
                {logs.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Belum ada catatan.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {logs.map((log) => (
                      <li key={log.id} className="border-b pb-2 last:border-b-0">
                        <p>
                          <span className="font-medium">{logKindLabel[log.kind as keyof typeof logKindLabel] ?? log.kind}</span>
                          {" · "}
                          {log.body}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {DATE_TIME.format(new Date(log.recorded_at))} WIB
                          {log.recorded_by_name ? ` · ${log.recorded_by_name}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </SheetContent>
        </Sheet>
      )}

      <DischargeButton stayId={stay.id} today={today} />
    </div>
  );
}

function DailyNoteForm({ stay }: { stay: BoardingStay }) {
  const [state, action, pending] = useActionState(createDailyNote, { ok: false } satisfies FormState);
  return (
    <form action={action} className="space-y-3 rounded-xl border bg-card p-4">
      <div>
        <h3 className="font-semibold">Catatan baru</h3>
        <p className="text-sm text-muted-foreground">
          Nafsu makan, obat, atau tanda vital selama dirawat.
        </p>
      </div>
      <Message state={state} />
      <input type="hidden" name="stay_id" value={stay.id} />
      <div>
        <Label htmlFor={`note_kind-${stay.id}`}>Jenis catatan</Label>
        <select
          id={`note_kind-${stay.id}`}
          name="kind"
          className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
        >
          {boardingLogKinds.map((kind) => (
            <option key={kind} value={kind}>
              {logKindLabel[kind]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor={`body-${stay.id}`}>Catatan</Label>
        <Textarea id={`body-${stay.id}`} name="body" rows={4} required maxLength={2000} />
      </div>
      <Button type="submit" disabled={pending} size="sm">
        <BedDouble className="size-4" />
        {pending ? "Menyimpan…" : "Simpan catatan"}
      </Button>
    </form>
  );
}

export function DischargeButton({ stayId, today }: { stayId: string; today: string }) {
  const [state, action, pending] = useActionState(dischargeStayAction, { ok: false } satisfies FormState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="stay_id" value={stayId} />
      <input type="hidden" name="discharged_on" value={today} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Memproses…" : "Pulangkan"}
      </Button>
      <Message state={state} />
    </form>
  );
}
