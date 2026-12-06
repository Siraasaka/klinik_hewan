import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ImageUp,
  Mail,
  MapPin,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { FormSheet } from "@/components/form-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import {
  getOwnerPortalUserId,
  getOwnerWithPets,
  getProfilePhotoUrl,
  type PetWithWarnings,
} from "@/lib/db/patients";
import {
  ALLERGY_SEVERITY_LABEL,
  idSchema,
  PET_SEX_LABEL,
  PET_SPECIES_LABEL,
  petAgeLabel,
  type AllergySeverity,
  type PetSex,
  type PetSpecies,
} from "@/lib/domain/patient";
import { archiveOwnerAction, archivePetAction } from "../../actions";
import { AllergyForm, ConditionForm, LinkPortalForm, OwnerForm, PetForm } from "../../forms";
import { ProfilePhotoForm } from "../../photo-form";
import { BackLink } from "@/components/back-link";

export const instant = false;

const CLINICAL_ROLES = ["admin", "vet", "paramedic"];

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

function sexLabel(value: string): string {
  return PET_SEX_LABEL[value as PetSex] ?? value;
}

function weightLabel(value: number | string | null): string {
  if (value == null) return "—";
  const weight = Number(value);
  if (!Number.isFinite(weight)) return "—";
  return `${weight.toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg`;
}

function dateLabel(value: string | null): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date);
}

function AllergyChip({
  allergen,
  severity,
}: {
  allergen: string;
  severity: string;
}) {
  const label = ALLERGY_SEVERITY_LABEL[severity as AllergySeverity] ?? severity;
  const isSevere = severity === "berat";
  return (
    <span
      className={
        isSevere
          ? "bg-destructive/10 text-destructive inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
          : "bg-warning/10 text-warning inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
      }
    >
      <AlertTriangle className="size-3" />
      {allergen} · {label}
    </span>
  );
}

function PetCard({
  pet,
  ownerId,
  canManageClinical,
}: {
  pet: PetWithWarnings;
  ownerId: string;
  canManageClinical: boolean;
}) {
  const age = petAgeLabel(pet.birth_date);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="bg-secondary grid size-10 shrink-0 place-items-center rounded-full">
            <PawPrint className="size-5" />
          </span>
          <Link href={`/admin/pasien/hewan/${pet.id}`} className="group">
            <CardTitle className="text-lg group-hover:underline">
              {pet.name}
            </CardTitle>
            <CardDescription>
              {speciesLabel(pet.species)}
              {pet.breed ? ` · ${pet.breed}` : ""} · {sexLabel(pet.sex)}
              {age ? ` · ${age}` : ""}
            </CardDescription>
          </Link>
        </div>
        {pet.allergies.some((allergy) => allergy.severity === "berat") && (
          <Badge variant="destructive">
            <AlertTriangle className="size-3" />
            Alergi berat
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground text-xs">Berat</dt>
            <dd className="tabular mt-0.5 font-medium">{weightLabel(pet.weight_kg)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Lahir</dt>
            <dd className="mt-0.5 font-medium">{dateLabel(pet.birth_date)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Warna</dt>
            <dd className="mt-0.5 font-medium">{pet.color || "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Microchip</dt>
            <dd className="mt-0.5 font-medium">{pet.microchip || "—"}</dd>
          </div>
        </dl>

        {pet.notes && (
          <p className="text-muted-foreground border-l-2 pl-3 text-sm">{pet.notes}</p>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide">Alergi aktif</p>
          {pet.allergies.length === 0 ? (
            <p className="text-muted-foreground text-sm">Tidak ada alergi tercatat.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {pet.allergies.map((allergy) => (
                <AllergyChip
                  key={allergy.id}
                  allergen={allergy.allergen}
                  severity={allergy.severity}
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide">Kondisi kronis</p>
          {pet.conditions.length === 0 ? (
            <p className="text-muted-foreground text-sm">Tidak ada kondisi kronis tercatat.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {pet.conditions.map((condition) => (
                <Badge key={condition.id} variant="secondary">
                  {condition.name}
                  {condition.diagnosed_on ? ` · ${dateLabel(condition.diagnosed_on)}` : ""}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button variant="default" size="sm" asChild>
            <Link href={`/admin/pasien/hewan/${pet.id}`}>
              Detail hewan
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <FormSheet
            label="Ubah hewan"
            title={`Ubah ${pet.name}`}
            variant="outline"
            size="sm"
            icon={<Pencil className="size-4" />}
            iconOnlyOnMobile
          >
            <PetForm ownerId={ownerId} pet={pet} />
          </FormSheet>
          <form action={archivePetAction.bind(null, pet.id)}>
            <ConfirmSubmit
              label="Arsipkan"
              message={`Arsipkan ${pet.name}? Riwayat medisnya tetap tersimpan.`}
            >
              <Trash2 className="size-4" />
              <span className="hidden sm:inline">Arsipkan</span>
            </ConfirmSubmit>
          </form>

          {canManageClinical && (
            <div className="grid w-full gap-2 sm:grid-cols-2">
              <details>
                <summary className="text-primary cursor-pointer text-sm font-medium">
                  Tambah alergi
                </summary>
                <div className="mt-3">
                  <AllergyForm petId={pet.id} ownerId={ownerId} />
                </div>
              </details>
              <details>
                <summary className="text-primary cursor-pointer text-sm font-medium">
                  Tambah kondisi kronis
                </summary>
                <div className="mt-3">
                  <ConditionForm petId={pet.id} ownerId={ownerId} />
                </div>
              </details>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default async function PasienDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  await connection();
  const staff = await requireStaff();
  const data = await getOwnerWithPets(id);
  if (!data) notFound();

  const { owner, pets } = data;
  const canManageClinical = CLINICAL_ROLES.includes(staff.role);
  const canWriteOwner = ["admin", "receptionist"].includes(staff.role);
  const canLinkPortal = ["admin"].includes(staff.role);
  const portalLinked = canLinkPortal
    ? (await getOwnerPortalUserId(owner.id)) !== null
    : false;
  const photoUrl = await getProfilePhotoUrl(owner.photo_path);
  const severeAllergies = pets.flatMap((pet) =>
    pet.allergies
      .filter((allergy) => allergy.severity === "berat")
      .map((allergy) => `${pet.name}: ${allergy.allergen}`),
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
          <BackLink href="/admin/pasien/klien">
            <ArrowLeft className="size-4" />
            Kembali
          </BackLink>
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL bucket privat, bukan aset statis.
              <img
                src={photoUrl}
                alt={`Foto ${owner.full_name}`}
                className="size-14 shrink-0 rounded-full border object-cover"
              />
            ) : (
              <span className="bg-secondary grid size-14 shrink-0 place-items-center rounded-full">
                <PawPrint className="size-6" aria-hidden="true" />
              </span>
            )}
            <div>
              <h1 className="font-heading text-2xl font-semibold">{owner.full_name}</h1>
              <p className="text-muted-foreground mt-1">
                {pets.length} hewan terdaftar · klien sejak {dateLabel(owner.created_at.slice(0, 10))}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FormSheet
              label={owner.photo_path ? "Ganti foto" : "Foto klien"}
              title="Foto profil klien"
              variant="outline"
              size="sm"
              icon={<ImageUp className="size-4" />}
            >
              <ProfilePhotoForm
                kind="client"
                entityId={owner.id}
                hasPhoto={Boolean(owner.photo_path)}
              />
            </FormSheet>
            <Button variant="outline" asChild>
              <a href={`https://wa.me/${owner.phone}`} target="_blank" rel="noreferrer">
                <Phone className="size-4" />
                WhatsApp
              </a>
            </Button>
            {canWriteOwner && (
              <>
                <FormSheet
                  label="Ubah klien"
                  title={`Ubah ${owner.full_name}`}
                  variant="outline"
                  icon={<Pencil className="size-4" />}
                  iconOnlyOnMobile
                >
                  <OwnerForm owner={owner} />
                </FormSheet>
                <form action={archiveOwnerAction.bind(null, owner.id)}>
                  <ConfirmSubmit
                    label="Arsipkan"
                    message={`Arsipkan ${owner.full_name}? Semua hewannya ikut diarsipkan.`}
                  >
                    <Trash2 className="size-4" />
                    <span className="hidden sm:inline">Arsipkan</span>
                  </ConfirmSubmit>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {severeAllergies.length > 0 && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-3 rounded-xl border p-4"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Peringatan alergi berat</p>
            <p className="mt-1 text-sm">{severeAllergies.join(" · ")}</p>
            <p className="mt-1 text-xs opacity-80">
              Konfirmasi ulang sebelum memberi obat atau tindakan.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data klien</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Phone className="text-muted-foreground mt-0.5 size-4" />
              <div>
                <dt className="text-muted-foreground text-xs">Telepon</dt>
                <dd className="tabular mt-0.5 font-medium">{owner.phone}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Mail className="text-muted-foreground mt-0.5 size-4" />
              <div>
                <dt className="text-muted-foreground text-xs">Email</dt>
                <dd className="mt-0.5 font-medium">{owner.email || "—"}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2 sm:col-span-2">
              <MapPin className="text-muted-foreground mt-0.5 size-4" />
              <div>
                <dt className="text-muted-foreground text-xs">Alamat</dt>
                <dd className="mt-0.5 font-medium">{owner.address || "—"}</dd>
              </div>
            </div>
            {owner.notes && (
              <div className="flex items-start gap-2 sm:col-span-2">
                <CalendarDays className="text-muted-foreground mt-0.5 size-4" />
                <div>
                  <dt className="text-muted-foreground text-xs">Catatan</dt>
                  <dd className="mt-0.5">{owner.notes}</dd>
                </div>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      {canLinkPortal && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Akses portal klien</CardTitle>
            <CardDescription>
              {portalLinked
                ? "Klien ini sudah tertaut ke akun portal."
                : "Tautkan akun yang sudah didaftarkan klien di halaman masuk. Verifikasi identitas sebelum menautkan."}
            </CardDescription>
          </CardHeader>
          {!portalLinked && (
            <CardContent>
              <LinkPortalForm ownerId={owner.id} />
            </CardContent>
          )}
        </Card>
      )}

      <div className="space-y-4">
        <h3 className="font-heading text-lg font-semibold">Hewan</h3>
        {pets.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <PawPrint className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">Belum ada hewan</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Tambahkan hewan pertama untuk klien ini.
              </p>
            </CardContent>
          </Card>
        ) : (
          pets.map((pet) => (
            <PetCard
              key={pet.id}
              pet={pet}
              ownerId={owner.id}
              canManageClinical={canManageClinical}
            />
          ))
        )}
      </div>

      <Card>
        <details>
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" />
              Tambah hewan
            </span>
          </summary>
          <div className="border-t px-4 py-4">
            <PetForm ownerId={owner.id} />
          </div>
        </details>
      </Card>
    </div>
  );
}
