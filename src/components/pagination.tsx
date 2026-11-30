import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageWindow } from "@/lib/domain/pagination";
import { cn } from "@/lib/utils";

/**
 * Pagination angka dengan elipsis. `hrefForPage` disediakan server component
 * supaya parameter filter lain ikut dipertahankan.
 */
export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  hrefForPage,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  hrefForPage: (page: number) => string;
}) {
  if (totalItems === 0) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
      <p className="text-muted-foreground text-sm">
        Menampilkan <span className="tabular">{first}</span>–
        <span className="tabular">{last}</span> dari{" "}
        <span className="tabular">{totalItems}</span> data
      </p>

      {totalPages > 1 && (
        <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
          <PageArrow
            href={hrefForPage(page - 1)}
            disabled={page <= 1}
            label="Halaman sebelumnya"
          >
            <ChevronLeft className="size-4" />
          </PageArrow>
          {pageWindow(page, totalPages).map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`gap-${index}`}
                className="text-muted-foreground grid size-9 place-items-center text-sm"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <Link
                key={item}
                href={hrefForPage(item)}
                aria-current={item === page ? "page" : undefined}
                className={cn(
                  "grid size-9 place-items-center rounded-lg text-sm font-medium transition-colors",
                  item === page
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted text-foreground",
                )}
              >
                {item}
              </Link>
            ),
          )}
          <PageArrow
            href={hrefForPage(page + 1)}
            disabled={page >= totalPages}
            label="Halaman berikutnya"
          >
            <ChevronRight className="size-4" />
          </PageArrow>
        </nav>
      )}
    </div>
  );
}

function PageArrow({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label={label}
        className="text-muted-foreground/50 grid size-9 place-items-center rounded-lg"
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      className="hover:bg-muted grid size-9 place-items-center rounded-lg transition-colors"
    >
      {children}
    </Link>
  );
}
