"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type NavigationApi = { canGoBack?: boolean };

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
