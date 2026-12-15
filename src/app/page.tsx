import Image from "next/image";
import { Fredoka, Nunito } from "next/font/google";
import Link from "next/link";
import heroPhoto from "../../public/hero-klinik.jpg";
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  PawPrint,
  Scissors,
  Stethoscope,
  Syringe,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { FaqChat } from "@/components/faq-chat";
import { RevealOnScroll } from "@/components/reveal-on-scroll";
import { Button } from "@/components/ui/button";
import { clinicInfoFromProfile, openingHourLines, SOCIAL_LABEL } from "@/lib/clinic-info";
import { getPublicClinic } from "@/lib/db/clinic";
import { PET_SPECIES_LABEL } from "@/lib/domain/patient";
import { cn } from "@/lib/utils";

// Landing saja: huruf bulat. Variabel Poppins/Inter ditimpa di wrapper halaman.
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka" });
const nunito = Nunito({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-nunito" });

const SERVICES: Array<{
  icon: LucideIcon;
  title: string;
  body: string;
  tone: string;
  iconTone: string;
  span: string;
}> = [
  {
    icon: Stethoscope,
    title: "Periksa umum",
    body: "Hewan sakit, lemas, atau tidak mau makan? Dokter periksa dan beri obat.",
    tone: "bg-pastel-mint",
    iconTone: "text-primary",
    span: "lg:col-span-2",
  },
  {
    icon: Syringe,
    title: "Vaksin",
    body: "Vaksin rutin. Jadwal berikutnya diingatkan lewat WhatsApp.",
    tone: "bg-pastel-sky",
    iconTone: "text-[oklch(0.5_0.12_240)]",
    span: "lg:col-span-2",
  },
  {
    icon: Scissors,
    title: "Grooming",
    body: "Mandi, potong kuku, dan rapikan bulu.",
    tone: "bg-pastel-lilac",
    iconTone: "text-[oklch(0.5_0.13_300)]",
    span: "lg:col-span-2",
  },
  {
    icon: Heart,
    title: "Steril",
    body: "Steril kucing dan anjing, dipantau sampai pulih.",
    tone: "bg-pastel-rose",
    iconTone: "text-[oklch(0.55_0.15_15)]",
    span: "lg:col-span-3",
  },
  {
    icon: BedDouble,
    title: "Rawat inap & penitipan",
    body: "Hewan dirawat atau dititipkan. Kabar harian tersedia di portal klien.",
    tone: "bg-pastel-butter",
    iconTone: "text-[oklch(0.5_0.11_80)]",
    span: "sm:col-span-2 lg:col-span-3",
  },
];

const STEPS: Array<{ icon: LucideIcon; title: string; body: string }> = [
  {
    icon: CalendarCheck,
    title: "Pilih jadwal",
    body: "Pilih tanggal dan jam yang kosong. Tanpa akun.",
  },
  {
    icon: MessageCircle,
    title: "Dikonfirmasi",
    body: "Klinik mengirim konfirmasi lewat WhatsApp.",
  },
  {
    icon: Ticket,
    title: "Datang",
    body: "Sebut namamu di klinik, nomor antrean langsung keluar.",
  },
];

const FAQ: Array<{ q: string; a: string }> = [
  {
    q: "Harus booking dulu, atau bisa datang langsung?",
    a: "Bisa datang langsung. Kalau booking, jadwalmu sudah disiapkan jadi menunggunya lebih sebentar.",
  },
  {
    q: "Perlu bikin akun?",
    a: "Tidak perlu. Cukup nama, nomor WhatsApp, dan nama hewan. Akun hanya untuk melihat riwayat dan kartu vaksin.",
  },
  {
    q: "Tahu booking diterima dari mana?",
    a: "Kami kirim konfirmasi lewat WhatsApp. Mau ganti jadwal atau batal, cukup balas pesan itu.",
  },
  {
    q: "Apa yang perlu dibawa?",
    a: "Kartu vaksin lama kalau ada. Kucing dan kelinci di dalam kandang, anjing pakai tali.",
  },
  {
    q: "Bayarnya pakai apa?",
    a: "Tunai, transfer bank, atau QRIS di kasir.",
  },
];

export default async function Home() {
  const profile = await getPublicClinic();
  const clinic = clinicInfoFromProfile(profile);
  const hours = openingHourLines(clinic.openingHours);
  // Foto dari Pengaturan (Storage); tanpa itu pakai foto bawaan.
  const customHero = profile?.landing_photo_url?.startsWith("https://") ? profile.landing_photo_url : null;
  const [main, ...rest] = SERVICES;
  const MainIcon = main.icon;
  return (
    <div
      className={cn("flex min-h-dvh flex-col overflow-x-clip", fredoka.variable, nunito.variable)}
      style={{ "--font-poppins": "var(--font-fredoka)", "--font-inter": "var(--font-nunito)" } as React.CSSProperties}
    >
      <RevealOnScroll />
      {/* Animasi pembuka setiap kali halaman dibuka atau di-refresh. */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "var d=document.documentElement;d.dataset.intro='1';setTimeout(function(){delete d.dataset.intro},3000)",
        }}
      />

      <main className="flex-1">
        {/* Hero: foto penuh, teks di atas gradien gelap */}
        <section className="relative isolate flex min-h-[640px] flex-col overflow-hidden rounded-b-[36px] text-white md:h-[86vh] md:max-h-[820px] md:rounded-b-[56px]">
          {/* Foto sementara dari Unsplash (Alexander Mass). Ganti lewat Pengaturan. */}
          <Image
            src={customHero ?? heroPhoto}
            alt={customHero ? "Foto klinik" : "Dokter hewan memeriksa anjing dachshund"}
            priority
            placeholder={customHero ? "empty" : "blur"}
            {...(customHero ? { width: 1920, height: 1080 } : {})}
            sizes="100vw"
            className="intro-fade absolute inset-0 -z-20 size-full object-cover object-[70%_40%]"
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,oklch(0.22_0.045_186/0.55),oklch(0.22_0.045_186/0.92)_70%)] md:bg-[linear-gradient(90deg,oklch(0.22_0.045_186/0.95)_0%,oklch(0.22_0.045_186/0.8)_42%,oklch(0.22_0.045_186/0.05)_78%)]"
          />

          <header className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="bg-primary grid size-9 place-items-center rounded-xl">
                <PawPrint className="size-5" />
              </span>
              <span className="font-heading text-lg font-semibold">{clinic.name}</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {[
                ["#layanan", "Layanan", "md:block"],
                ["#cara-booking", "Cara booking", "md:block"],
                ["#lokasi", "Lokasi", "lg:block"],
                ["#faq", "FAQ", "lg:block"],
              ].map(([href, label, show]) => (
                <a key={href} href={href} className={cn("hidden px-3 py-2 text-white/85 hover:text-white", show)}>
                  {label}
                </a>
              ))}
              <Link href="/masuk" className="px-3 py-2 font-semibold">
                Masuk
              </Link>
              <Button asChild className="text-foreground rounded-full bg-white px-4 font-bold hover:bg-white/90">
                <Link href="/booking">Booking</Link>
              </Button>
            </nav>
          </header>

          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pb-24 md:px-6 md:pb-28">
            <p
              className="intro-up flex items-center gap-1.5 text-sm font-bold text-[oklch(0.85_0.1_175)]"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              <Heart className="size-4" aria-hidden="true" />
              {Object.entries(PET_SPECIES_LABEL)
                .filter(([key]) => key !== "lainnya")
                .map(([, label]) => label)
                .join(" · ")}
              <span aria-hidden className="ml-2 flex items-center gap-1.5 opacity-60">
                {[-20, 15, -10].map((r) => (
                  <PawPrint key={r} className="size-3.5" style={{ transform: `rotate(${r}deg)` }} />
                ))}
              </span>
            </p>
            <h1
              className="font-heading intro-up mt-4 max-w-2xl text-4xl leading-[1.05] font-semibold text-balance sm:text-5xl lg:text-[4.2rem]"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              Perawatan sepenuh hati untuk si kesayangan.
            </h1>
            <p
              className="intro-up mt-5 max-w-lg text-lg text-white/85"
              style={{ "--i": 3 } as React.CSSProperties}
            >
              {clinic.tagline ? `${clinic.tagline} ` : ""}Periksa, vaksin, grooming, steril, dan rawat
              inap. Booking dari HP, riwayat tersimpan rapi.
            </p>
            <div
              className="intro-up mt-8 flex flex-wrap gap-3"
              style={{ "--i": 4 } as React.CSSProperties}
            >
              <Button asChild size="lg" className="text-foreground h-12 rounded-full bg-white px-6 text-base font-bold hover:bg-white/90">
                <Link href="/booking">
                  Booking jadwal
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-full border-white/50 bg-transparent px-6 text-base font-bold text-white hover:bg-white/10 hover:text-white"
              >
                <a href="#layanan">Lihat layanan</a>
              </Button>
            </div>
          </div>
        </section>

        {/* Info cepat: menempel di bawah hero */}
        <div
          className="intro-up relative z-10 mx-auto -mt-14 w-full max-w-6xl px-4 md:px-6"
          style={{ "--i": 5 } as React.CSSProperties}
        >
          <div className="bg-card grid gap-1 rounded-3xl p-2 shadow-[0_30px_60px_-30px_oklch(0.3_0.05_180/0.5)] ring-1 ring-foreground/5 md:grid-cols-[1fr_1fr_1fr_auto] md:items-center md:rounded-full">
            {[
              { label: "Jam buka", value: hours[0] ? `${hours[0].label} · ${hours[0].value}` : "Menyusul", href: "#lokasi" },
              { label: "Lokasi", value: clinic.address ?? "Alamat menyusul", href: "#lokasi" },
              { label: "Darurat", value: "Langsung datang, tanpa booking", href: "#lokasi" },
            ].map((item, index) => (
              <a
                key={item.label}
                href={item.href}
                className={cn(
                  "min-w-0 rounded-2xl px-5 py-3 hover:bg-muted/60",
                  index > 0 && "md:rounded-none md:border-l-2 md:border-dashed",
                )}
              >
                <span className="text-muted-foreground block text-[11px] font-bold tracking-wider uppercase">
                  {item.label}
                </span>
                <span className="block truncate font-semibold">{item.value}</span>
              </a>
            ))}
            <Button asChild size="lg" className="m-1 h-12 rounded-full px-6 font-bold">
              <Link href="/booking">
                Booking jadwal
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Layanan: bento, Periksa umum paling besar */}
        <section id="layanan" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 md:px-6 md:py-24">
          <p className="text-primary text-xs font-bold tracking-wider uppercase">Layanan</p>
          <h2 className="font-heading reveal mt-2 text-3xl font-semibold md:text-4xl">
            Satu klinik untuk semuanya
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr] lg:grid-rows-2">
            <article className="reveal bg-pastel-mint relative flex flex-col justify-end overflow-hidden rounded-[32px] p-7 sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:min-h-80">
              <MainIcon aria-hidden className="text-primary absolute -top-4 -right-4 size-40 opacity-10" />
              <span className="bg-card text-primary grid size-12 place-items-center rounded-full">
                <MainIcon className="size-6" />
              </span>
              <h3 className="font-heading mt-5 text-2xl font-semibold">{main.title}</h3>
              <p className="text-foreground/70 mt-1.5 max-w-sm">{main.body}</p>
            </article>
            {rest.map(({ icon: Icon, title, body, tone, iconTone }, index) => (
              <article
                key={title}
                style={{ "--i": index % 2 } as React.CSSProperties}
                className={cn("reveal relative overflow-hidden rounded-[32px] p-6", tone)}
              >
                <Icon aria-hidden className={cn("absolute -top-4 -right-4 size-24 opacity-10", iconTone)} />
                <span className={cn("bg-card grid size-12 place-items-center rounded-full", iconTone)}>
                  <Icon className="size-6" />
                </span>
                <h3 className="font-heading mt-5 text-lg font-semibold">{title}</h3>
                <p className="text-foreground/70 mt-1 text-sm">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Cara booking */}
        <section id="cara-booking" className="bg-card scroll-mt-20 border-y py-20 md:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-primary text-xs font-bold tracking-wider uppercase">Cara booking</p>
                <h2 className="font-heading reveal mt-2 text-3xl font-semibold md:text-4xl">
                  Tiga langkah, tanpa antre lama
                </h2>
              </div>
              <Button asChild size="lg" className="h-12 rounded-xl px-6">
                <Link href="/booking">
                  Booking jadwal
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, body }, index) => (
                <li key={title} className="reveal bg-background rounded-3xl border p-6">
                  <div className="flex items-center justify-between">
                    <span className="bg-accent text-primary rounded-full px-3 py-1 text-xs font-bold tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <Icon className="text-primary/60 size-5" />
                  </div>
                  <h3 className="font-heading mt-5 text-lg font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Kunjungi klinik: bento 3 sel + strip darurat */}
        <section
          id="lokasi"
          className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 md:px-6 md:py-24"
        >
          <h2 className={"font-heading reveal text-3xl font-semibold md:text-4xl"}>
            Kunjungi klinik
          </h2>
          <div className="mt-6 grid items-start gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <div
                id="jam"
                className="reveal bg-sidebar text-white relative scroll-mt-20 overflow-hidden rounded-3xl p-8 md:p-10"
              >
                <PawPrint
                  aria-hidden
                  className="absolute -right-8 -bottom-10 size-52 rotate-12 opacity-10"
                />
                <Clock className="size-8" />
                <h3
                  className={cn("font-heading", "mt-6 text-2xl font-semibold")}
                >
                  Jam buka
                </h3>
                <dl className="relative mt-5 space-y-4">
                  {hours.map((line, index) => (
                    <div key={line.label}>
                      <dt className="opacity-90">{line.label}</dt>
                      <dd
                        className={cn(
                          "font-heading",
                          "tabular font-semibold",
                          index === 0 ? "text-4xl" : "text-2xl",
                        )}
                      >
                        {line.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <Button
                  asChild
                  size="lg"
                  variant="secondary"
                  className="text-foreground relative mt-8 h-12 rounded-full px-6 text-base"
                >
                  <Link href="/booking">
                    Booking jadwal
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>

              <div className="reveal bg-pastel-rose flex flex-col gap-3 rounded-3xl p-6 sm:flex-row sm:items-center md:px-8">
                <span className="bg-card grid size-12 shrink-0 place-items-center rounded-2xl text-[oklch(0.55_0.18_25)]">
                  <AlertTriangle className="size-6" />
                </span>
                <p className="text-foreground/80">
                  <span className="text-foreground font-semibold">
                    Darurat?
                  </span>{" "}
                  Kejang, sesak napas, atau berdarah: langsung bawa ke klinik,
                  tidak perlu booking.
                </p>
              </div>
            </div>
            <div className="space-y-4">
              <div className="reveal bg-card overflow-hidden rounded-3xl border">
                {clinic.address ? (
                  <iframe
                    title={`Peta lokasi ${clinic.name}`}
                    src={`https://www.google.com/maps?q=${encodeURIComponent(clinic.address)}&output=embed`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="block h-56 w-full border-0 md:h-60"
                  />
                ) : null}
                <div className="flex gap-4 p-6">
                  <span className="bg-card grid size-12 shrink-0 place-items-center rounded-2xl text-[oklch(0.5_0.12_240)]">
                    <MapPin className="size-6" />
                  </span>
                  <div className="min-w-0">
                    <h3 className={cn("font-heading", "text-xl font-semibold")}>
                      Alamat
                    </h3>
                    <p className="text-foreground/80 mt-0.5">
                      {clinic.address ?? "Alamat lengkap menyusul."}
                    </p>
                    {clinic.address && (
                      <a
                        href={
                          clinic.mapsUrl ??
                          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary mt-2 inline-flex items-center gap-1.5 font-medium hover:underline"
                      >
                        Petunjuk arah
                        <ArrowRight className="size-4" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="reveal bg-card flex gap-4 rounded-3xl border p-6 md:p-8">
                <span className="bg-card grid size-14 shrink-0 place-items-center rounded-2xl text-[oklch(0.5_0.13_300)]">
                  <MessageCircle className="size-7" />
                </span>
                <div className="min-w-0">
                  <h3 className={cn("font-heading", "text-2xl font-semibold")}>
                    Hubungi kami
                  </h3>
                  {clinic.whatsapp ? (
                    <a
                      href={`https://wa.me/${clinic.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-[#1f9d55] px-5 font-medium text-white hover:bg-[#1f9d55]/90"
                    >
                      <BrandIcon name="whatsapp" className="size-4" />
                      Chat WhatsApp
                    </a>
                  ) : (
                    <p className="text-foreground/75 mt-1">
                      Nomor WhatsApp menyusul.
                    </p>
                  )}
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {clinic.socials.length > 0
                      ? clinic.socials.map((social) => (
                          <li key={social.platform + social.handle}>
                            <a
                              href={social.url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`${SOCIAL_LABEL[social.platform]} @${social.handle}`}
                              className="bg-card hover:text-primary grid size-11 place-items-center rounded-full transition-transform hover:-translate-y-0.5"
                            >
                              <BrandIcon
                                name={social.platform}
                                className="size-5"
                              />
                            </a>
                          </li>
                        ))
                      : (["instagram", "tiktok", "facebook"] as const).map(
                          (name) => (
                            <li
                              key={name}
                              title={`${SOCIAL_LABEL[name]} menyusul`}
                              className="bg-card/60 text-foreground/30 grid size-11 place-items-center rounded-full"
                            >
                              <BrandIcon name={name} className="size-5" />
                            </li>
                          ),
                        )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tanya jawab: kartu chat interaktif */}
        <section id="faq" className="bg-card scroll-mt-20 py-16 md:py-24">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:px-6">
            <div>
              <h2
                className={cn(
                  "font-heading",
                  "reveal text-3xl font-semibold text-balance md:text-4xl",
                )}
              >
                Ada pertanyaan?
              </h2>
              <p className="text-muted-foreground mt-3 max-w-sm text-lg">
                Pilih pertanyaanmu di kotak chat.
              </p>
            </div>
            <div className="reveal">
              <FaqChat items={FAQ} />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm md:px-6">
          <span className="flex items-center gap-2">
            <PawPrint className="size-4" />
            {clinic.name}
          </span>
          <nav className="flex items-center gap-5">
            {clinic.socials.map((social) => (
              <a
                key={social.platform + social.handle}
                href={social.url}
                target="_blank"
                rel="noreferrer"
                aria-label={SOCIAL_LABEL[social.platform]}
                className="hover:text-foreground"
              >
                <BrandIcon name={social.platform} className="size-4" />
              </a>
            ))}
            <Link href="/booking" className="hover:text-foreground">
              Booking
            </Link>
            <Link href="/masuk" className="hover:text-foreground">
              Masuk
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
