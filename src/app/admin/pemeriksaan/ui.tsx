import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { StaffRole } from "@/lib/nav";

/** Peran yang boleh membuka pemeriksaan — sejalan dengan policy RLS baca rekam medis. */
export const EXAM_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];

export function NoAccess() {
  return (
    <Card className="border-warning/40 bg-warning/5 mx-auto max-w-3xl">
      <CardContent className="space-y-2 py-10 text-center">
        <ShieldAlert className="text-warning mx-auto size-10" aria-hidden="true" />
        <p className="font-medium">Akses terbatas</p>
        <p className="text-muted-foreground text-sm">
          Pemeriksaan hanya dapat dibuka oleh admin, dokter, dan paramedis.
        </p>
      </CardContent>
    </Card>
  );
}
