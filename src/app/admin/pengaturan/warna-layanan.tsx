"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DEFAULT_SERVICE_COLORS } from "@/lib/domain/agenda";
import { SERVICE_CATEGORIES, type ServiceCategory } from "@/lib/domain/service";
import { saveServiceColorsAction } from "./actions";

const KEYS = Object.keys(SERVICE_CATEGORIES) as ServiceCategory[];

/** Warna kotak kunjungan di beranda, per kategori layanan. */
export function WarnaLayanan({ initial }: { initial: Record<ServiceCategory, string> }) {
  const [colors, setColors] = useState(initial);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const dirty = KEYS.some((k) => colors[k] !== initial[k]);

  return (
    <Card>
      <CardContent className="space-y-4">
        <h2 className="font-medium">Warna di beranda</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {KEYS.map((key) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="color"
                value={colors[key]}
                onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
                className="size-9 shrink-0 cursor-pointer rounded-lg border bg-transparent p-0.5"
              />
              {SERVICE_CATEGORIES[key]}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                const res = await saveServiceColorsAction(colors);
                setMessage(res.ok ? "Tersimpan." : (res.message ?? "Gagal menyimpan."));
              })
            }
          >
            Simpan warna
          </Button>
          <Button variant="ghost" disabled={pending} onClick={() => setColors(DEFAULT_SERVICE_COLORS)}>
            Warna bawaan
          </Button>
          {message && <span className="text-muted-foreground text-sm">{message}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
