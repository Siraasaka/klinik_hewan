import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Judul halaman admin yang seragam: tanggal/eyebrow kecil, judul, dan satu
 * tombol aksi utama yang melompat ke form di bawah (form tetap terlihat).
 */
export function PageHeader({
  title,
  eyebrow,
  description,
  actionLabel,
  actionHref,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-muted-foreground text-sm">{eyebrow}</p>}
        <h1 className="font-heading mt-1 text-2xl font-semibold">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-2xl">{description}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {actionLabel && actionHref && (
          <Button asChild>
            <Link href={actionHref}>
              <Plus className="size-4" />
              {actionLabel}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/** Daftar yang menampilkan beberapa item pertama; sisanya lewat "Tampilkan semua". */
export function MoreItems({
  items,
  limit = 5,
  className,
}: {
  items: React.ReactNode[];
  limit?: number;
  className?: string;
}) {
  const rest = items.slice(limit);
  return (
    <>
      <ul className={className}>{items.slice(0, limit)}</ul>
      {rest.length > 0 && (
        <details className="group">
          <summary className="text-primary flex h-10 cursor-pointer list-none items-center text-sm font-medium group-open:hidden">
            Tampilkan semua ({items.length})
          </summary>
          <ul className={className}>{rest}</ul>
        </details>
      )}
    </>
  );
}
