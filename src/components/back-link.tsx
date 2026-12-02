"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type NavigationApi = { canGoBack?: boolean };

/**
 * Tautan "Kembali": kembali ke halaman sebelumnya di web ini bila ada
 * (Navigation API hanya mencatat riwayat situs yang sama), jika tidak —
 * mis. halaman dibuka dari link email atau tab baru — menuju `href`.
 */
export function BackLink({
  href,
  className,
  children,
  ...rest
}: React.ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      onClick={(event) => {
        const navigation = (window as Window & { navigation?: NavigationApi }).navigation;
        if (navigation?.canGoBack) {
          event.preventDefault();
          router.back();
        }
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
