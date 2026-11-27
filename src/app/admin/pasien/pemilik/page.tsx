import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { searchPatients } from "@/lib/db/patients";

export const instant = false;

type OwnerRow = {
  id: string;
  name: string;
  phone: string;
  petCount: number;
};

export default async function PemilikPage() {
  await connection();
  await requireStaff();
  const rows = await searchPatients("");

  const owners = new Map<string, OwnerRow>();
  for (const row of rows) {
    const owner = owners.get(row.owner_id);
    if (owner) {
      owner.petCount += 1;
    } else {
      owners.set(row.owner_id, {
        id: row.owner_id,
        name: row.owner_name,
        phone: row.owner_phone,
        petCount: 1,
      });
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Pemilik</h1>
        <p className="text-muted-foreground mt-1">
          Daftar pemilik hewan terdaftar. Klik untuk melihat hewan dan riwayatnya.
        </p>
      </div>

      <Card>
        <CardContent className="px-0">
          {owners.size === 0 ? (
            <div className="px-6 py-12 text-center">
              <Users className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">Belum ada pemilik</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Tambahkan pemilik dari halaman Pasien.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {[...owners.values()].map((owner) => (
                <li key={owner.id}>
                  <Link
                    href={`/admin/pasien/pemilik/${owner.id}`}
                    className="hover:bg-muted/50 flex items-center gap-3 px-5 py-3.5 transition-colors"
                  >
                    <span className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-full">
                      <Users className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{owner.name}</p>
                      <p className="text-muted-foreground truncate text-sm">
                        <span className="tabular">{owner.phone}</span> ·{" "}
                        {owner.petCount} hewan
                      </p>
                    </div>
                    <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
