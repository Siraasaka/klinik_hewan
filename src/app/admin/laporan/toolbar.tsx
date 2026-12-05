"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ListFilter, RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  PERIOD_GRANULARITIES,
  PERIOD_LABEL,
  fitPeriodValue,
  type PeriodGranularity,
} from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import { laporanHref } from "./href";

const PERIOD_INPUT: Record<PeriodGranularity, "date" | "month" | "number"> = {
  day: "date",
  month: "month",
  year: "number",
};

const PERIOD_FIELD_LABEL: Record<PeriodGranularity, string> = {
  day: "Tanggal",
  month: "Bulan",
  year: "Tahun",
};

function periodName(mode: PeriodGranularity): "date" | "month" | "year" {
  return mode === "day" ? "date" : mode === "month" ? "month" : "year";
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="bg-accent text-accent-foreground inline-flex h-7 items-center gap-1 rounded-full pr-1 pl-2.5 text-xs font-medium">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Hapus filter ${label}`}
        className="hover:bg-accent-foreground/15 grid size-5 place-items-center rounded-full"
      >
        <X className="size-3" aria-hidden="true" />
      </button>
    </span>
  );
}

/**
 * Toolbar laporan: cari live (debounce 300 ms), popover periode + filter, dan
 * chip hanya untuk filter yang benar-benar aktif. Tanpa JS, form GET tetap jalan.
 */
export function LaporanToolbar({
  mode,
  value,
  query,
  serviceId,
  doctorId,
  services,
  doctors,
}: {
  mode: PeriodGranularity;
  value: string;
  query: string;
  serviceId: string;
  doctorId: string;
  services: Array<{ id: string; name: string }>;
  doctors: Array<{ id: string; full_name: string }>;
}) {
  const router = useRouter();
  const [searchDraft, setSearchDraft] = useState({ applied: query, text: query });
  const [valueDraft, setValueDraft] = useState({ applied: value, text: value });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = searchDraft.applied === query ? searchDraft.text : query;
  const picked = valueDraft.applied === value ? valueDraft.text : value;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const commit = (next: {
    q?: string;
    mode?: PeriodGranularity;
    value?: string;
    service?: string;
    doctor?: string;
  }) => {
    if (timer.current) clearTimeout(timer.current);
    router.replace(
      laporanHref({
        mode: next.mode ?? mode,
        value: next.value ?? picked,
        q: next.q ?? text,
        service: next.service ?? serviceId,
        doctor: next.doctor ?? doctorId,
      }),
      { scroll: false },
    );
  };

  const commitSearch = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit({ q: next }), 300);
  };

  const selectedService = services.find((service) => service.id === serviceId)?.name;
  const selectedDoctor = doctors.find((doctor) => doctor.id === doctorId)?.full_name;
  const hasFilters = Boolean(query.trim() || serviceId || doctorId);

  return (
    <div className="space-y-2.5">
      <form
        action="/admin/laporan"
        onSubmit={(event) => {
          event.preventDefault();
          commit({ q: text });
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name={periodName(mode)} value={picked} />
        <input type="hidden" name="service" value={serviceId} />
        <input type="hidden" name="doctor" value={doctorId} />

        <div className="relative w-full min-w-0 sm:w-80">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            name="q"
            value={text}
            onChange={(event) => {
              const next = event.target.value;
              setSearchDraft({ applied: query, text: next });
              commitSearch(next);
            }}
            placeholder="Cari invoice, layanan, obat, dokter…"
            aria-label="Cari invoice, layanan, obat, atau dokter"
            autoComplete="off"
            className="h-9 pl-8"
          />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5">
              <ListFilter className="size-3.5" />
              Filter
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">Periode</p>
              <p className="text-muted-foreground text-xs">
                Pencarian hanya menyaring periode terpilih.
              </p>
            </div>

            <div
              role="group"
              aria-label="Granularitas periode"
              className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1"
            >
              {PERIOD_GRANULARITIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === mode}
                  onClick={() => {
                    const nextValue = fitPeriodValue(item, picked);
                    setValueDraft({ applied: value, text: nextValue });
                    commit({ mode: item, value: nextValue });
                  }}
                  className={cn(
                    "h-7 rounded-md text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    item === mode
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {PERIOD_LABEL[item]}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="laporan-period-value">{PERIOD_FIELD_LABEL[mode]}</Label>
              <Input
                id="laporan-period-value"
                type={PERIOD_INPUT[mode]}
                min={mode === "year" ? 2000 : undefined}
                max={mode === "year" ? 2100 : undefined}
                step={mode === "year" ? 1 : undefined}
                value={picked}
                onChange={(event) => {
                  const next = event.target.value;
                  setValueDraft({ applied: value, text: next });
                  if (!next) return;
                  if (mode === "year" && !/^\d{4}$/.test(next)) return;
                  commit({ value: next });
                }}
                className="h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="laporan-service">Layanan</Label>
              <select
                id="laporan-service"
                value={serviceId}
                onChange={(event) => commit({ service: event.target.value })}
                className="border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3"
              >
                <option value="">Semua layanan</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="laporan-doctor">Dokter</Label>
              <select
                id="laporan-doctor"
                value={doctorId}
                onChange={(event) => commit({ doctor: event.target.value })}
                className="border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3"
              >
                <option value="">Semua dokter</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctor.full_name}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                setSearchDraft({ applied: query, text: "" });
                setValueDraft({ applied: value, text: value });
                router.replace(
                  laporanHref({ mode, value, q: "", service: "", doctor: "" }),
                  { scroll: false },
                );
              }}
            >
              <RotateCcw className="size-3.5" />
              Reset filter
            </Button>
          </PopoverContent>
        </Popover>
      </form>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground text-[10px] font-semibold tracking-[0.1em] uppercase">
            Filter aktif
          </span>
          {serviceId && (
            <FilterChip
              label={`Layanan: ${selectedService ?? "Terpilih"}`}
              onRemove={() => commit({ service: "" })}
            />
          )}
          {doctorId && (
            <FilterChip
              label={`Dokter: ${selectedDoctor ?? "Terpilih"}`}
              onRemove={() => commit({ doctor: "" })}
            />
          )}
          {query.trim() && (
            <FilterChip
              label={`Cari: ${query.trim()}`}
              onRemove={() => {
                setSearchDraft({ applied: query, text: "" });
                commit({ q: "" });
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
