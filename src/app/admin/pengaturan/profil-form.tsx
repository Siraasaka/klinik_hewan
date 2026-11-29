"use client";

import { useState, useTransition } from "react";
import { ImageUp, Link2, Plus, X } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ClinicProfile, OpeningHour, SocialRow } from "@/lib/domain/clinic-profile";
import { saveClinicProfileAction, uploadClinicImageAction } from "./actions";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Toggle } from "./ui";

// Urutan tampil Senin → Minggu (0 = Minggu, sesuai Date.getDay()).
const DAYS: Array<{ day: number; label: string }> = [
  { day: 1, label: "Senin" },
  { day: 2, label: "Selasa" },
  { day: 3, label: "Rabu" },
  { day: 4, label: "Kamis" },
  { day: 5, label: "Jumat" },
  { day: 6, label: "Sabtu" },
  { day: 0, label: "Minggu" },
];

const KNOWN_SOCIALS = ["Instagram", "TikTok", "LinkedIn", "Facebook", "YouTube", "X"] as const;
const BRAND: Record<string, "instagram" | "tiktok" | "facebook" | "youtube" | "x"> = {
  instagram: "instagram",
  tiktok: "tiktok",
  facebook: "facebook",
  youtube: "youtube",
  x: "x",
};

const MAX_BYTES = 2 * 1024 * 1024;

function SocialIcon({ label }: { label: string }) {
  const brand = BRAND[label.trim().toLowerCase()];
  return brand ? <BrandIcon name={brand} className="size-4" /> : <Link2 className="size-4" />;
}

export function ProfilForm({ initial }: { initial: ClinicProfile }) {
  const [profile, setProfile] = useState(initial);
  const set = <K extends keyof ClinicProfile>(key: K, value: ClinicProfile[K]) =>
    setProfile((p) => ({ ...p, [key]: value }));
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const save = () =>
    start(async () => {
      const res = await saveClinicProfileAction(profile);
      setStatus({ ok: res.ok, message: res.message ?? (res.ok ? "Tersimpan" : "Gagal menyimpan.") });
    });

  return (
    <Card>
      <CardContent className="divide-y px-0">
        <Row title="Identitas">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama klinik" htmlFor="name">
              <Input id="name" value={profile.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Tagline" htmlFor="tagline">
              <Input id="tagline" value={profile.tagline} onChange={(e) => set("tagline", e.target.value)} />
            </Field>
          </div>
          <Field label="Alamat" htmlFor="address">
            <Textarea id="address" rows={2} value={profile.address} onChange={(e) => set("address", e.target.value)} />
          </Field>
          <Field label="Link Google Maps" htmlFor="maps">
            <Input
              id="maps"
              type="url"
              placeholder="https://maps.app.goo.gl/…"
              value={profile.maps_url}
              onChange={(e) => set("maps_url", e.target.value)}
            />
          </Field>
        </Row>

        <Row title="Kontak">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp" htmlFor="wa">
              <Input id="wa" inputMode="tel" value={profile.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
            </Field>
            <Field label="Telepon" htmlFor="phone">
              <Input id="phone" inputMode="tel" value={profile.phone} onChange={(e) => set("phone", e.target.value)} />
            </Field>
            <Field label="Email" htmlFor="email" className="sm:col-span-2">
              <Input id="email" type="email" value={profile.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
          </div>
        </Row>

        <Row title="Jam buka">
          <OpeningHours value={profile.opening_hours} onChange={(v) => set("opening_hours", v)} />
        </Row>

        <Row title="Media sosial">
          <Socials value={profile.socials} onChange={(v) => set("socials", v)} />
        </Row>

        <Row title="Gambar">
          <div className="flex flex-wrap items-start gap-4">
            <ImageSlot
              label="Foto landing"
              slot="landing"
              url={profile.landing_photo_url}
              onChange={(v) => set("landing_photo_url", v)}
              wide
            />
            <ImageSlot label="Logo" slot="logo" url={profile.logo_url} onChange={(v) => set("logo_url", v)} />
            <ImageSlot label="Favicon" slot="favicon" url={profile.favicon_url} onChange={(v) => set("favicon_url", v)} />
            <ImageSlot label="Icon aplikasi" slot="app-icon" url={profile.app_icon_url} onChange={(v) => set("app_icon_url", v)} />
          </div>
        </Row>

        <Row title="Struk">
          <Field label="Teks di bawah struk" htmlFor="footer">
            <Textarea
              id="footer"
              rows={2}
              value={profile.receipt_footer}
              onChange={(e) => set("receipt_footer", e.target.value)}
            />
          </Field>
        </Row>

        <div className="px-6 pt-5">
          <div className="flex items-center gap-3 pt-1">
            <Button type="button" onClick={save} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
            {status && (
              <span role="status" className={cn("text-sm", status.ok ? "text-success" : "text-destructive")}>
                {status.message}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Satu baris pengaturan: judul di kiri, isian di kanan (bertumpuk di HP). */
function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 px-6 py-6 first:pt-0 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-8">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="max-w-2xl space-y-4">{children}</div>
    </section>
  );
}

function OpeningHours({ value, onChange }: { value: OpeningHour[]; onChange: (v: OpeningHour[]) => void }) {
  const byDay = new Map(value.map((h) => [h.day, h]));
  const update = (day: number, next: OpeningHour) =>
    onChange(DAYS.map(({ day: d }) => (d === day ? next : (byDay.get(d) ?? { day: d, closed: true }))));

  return (
    <ul className="divide-y">
      {DAYS.map(({ day, label }) => {
        const h = byDay.get(day) ?? { day, closed: true as const };
        const open = !h.closed;
        const bad = open && h.open >= h.close;
        return (
          <li key={day} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <span className="w-16 text-sm font-medium">{label}</span>
            <Toggle
              label={`${label} buka`}
              checked={open}
              onChange={(v) => update(day, v ? { day, open: "09:00", close: "16:00" } : { day, closed: true })}
            />
            {open ? (
              <span className="flex items-center gap-2">
                <Input
                  type="time"
                  aria-label={`${label} buka jam`}
                  value={h.open}
                  onChange={(e) => update(day, { ...h, open: e.target.value })}
                  className="w-28"
                  aria-invalid={bad}
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="time"
                  aria-label={`${label} tutup jam`}
                  value={h.close}
                  onChange={(e) => update(day, { ...h, close: e.target.value })}
                  className="w-28"
                  aria-invalid={bad}
                />
              </span>
            ) : (
              <span className="text-muted-foreground text-sm">Tutup</span>
            )}
            {bad && <span className="text-destructive w-full pl-[4.75rem] text-xs">Jam tutup harus setelah jam buka.</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Socials({ value, onChange }: { value: SocialRow[]; onChange: (v: SocialRow[]) => void }) {
  const used = new Set(value.map((s) => s.label.toLowerCase()));
  const suggestions = KNOWN_SOCIALS.filter((s) => !used.has(s.toLowerCase()));
  const update = (i: number, next: SocialRow) => onChange(value.map((s, j) => (j === i ? next : s)));

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((s, i) => {
            const bad = s.url !== "" && !s.url.startsWith("https://");
            return (
              <li key={i} className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="bg-muted text-foreground/70 grid size-10 shrink-0 place-items-center rounded-lg md:size-9">
                    <SocialIcon label={s.label} />
                  </span>
                  <Input
                    aria-label="Nama platform"
                    value={s.label}
                    onChange={(e) => update(i, { ...s, label: e.target.value })}
                    className="w-28 shrink-0"
                  />
                  <Input
                    aria-label={`Link ${s.label}`}
                    type="url"
                    placeholder="https://"
                    value={s.url}
                    onChange={(e) => update(i, { ...s, url: e.target.value })}
                    aria-invalid={bad}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${s.label}`}
                    onClick={() => onChange(value.filter((_, j) => j !== i))}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
                {bad && <p className="text-destructive pl-12 text-xs">Link harus diawali https://</p>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {suggestions.map((label) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...value, { label, url: "" }])}
          >
            <Plus className="size-3.5" />
            {label}
          </Button>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { label: "", url: "" }])}>
          <Plus className="size-3.5" />
          Lainnya
        </Button>
      </div>
    </div>
  );
}

function ImageSlot({
  label,
  slot,
  url,
  onChange,
  wide,
}: {
  label: string;
  slot: string;
  url: string | null;
  onChange: (url: string | null) => void;
  wide?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, start] = useTransition();
  return (
    <div className={cn("space-y-2", wide ? "w-44" : "w-28")}>
      <p className="text-sm font-medium">{label}</p>
      <label
        className={cn(
          "bg-muted/60 hover:bg-muted group relative grid cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed",
          wide ? "h-28" : "size-28",
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- pratinjau kecil dari Storage, tidak perlu optimasi
          <img src={url} alt="" className={cn("size-full", wide ? "object-cover" : "object-contain p-4")} />
        ) : (
          <ImageUp className="text-muted-foreground size-6" />
        )}
        <span className="bg-card/90 group-hover:text-primary absolute right-2 bottom-2 rounded-md px-2 py-1 text-xs font-medium shadow-sm">
          {uploading ? "Mengunggah…" : url ? "Ganti" : "Unggah"}
        </span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            // Cek cepat di browser; server tetap memeriksa magic bytes. SVG ditolak.
            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
              setError("Gunakan PNG, JPEG, atau WebP.");
              return;
            }
            if (file.size > MAX_BYTES) {
              setError("Maksimal 2 MB.");
              return;
            }
            setError(null);
            const form = new FormData();
            form.set("slot", slot);
            form.set("file", file);
            start(async () => {
              const res = await uploadClinicImageAction(form);
              if (res.ok && res.url) onChange(res.url);
              else setError(res.message ?? "Gagal mengunggah.");
            });
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
