import Image from "next/image";
import Link from "next/link";
import heroPhoto from "../../public/hero-klinik.jpg";
import { Fredoka } from "next/font/google";
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  Cat,
  Clock,
  Dog,
  Heart,
  MapPin,
  MessageCircle,
  PawPrint,
  Rabbit,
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
import { cn } from "@/lib/utils";

// Font bulat khusus landing supaya terasa ramah.
const cute = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"] });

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

const ANIMALS: Array<{ icon: LucideIcon; label: string }> = [
  { icon: Cat, label: "Kucing" },
  { icon: Dog, label: "Anjing" },
  { icon: Rabbit, label: "Kelinci" },
];

function Sticker({
  icon: Icon,
  className,
  index,
}: {
  icon: LucideIcon;
  className: string;
  index: number;
}) {
  return (
    <span
      aria-hidden
      style={{ "--i": index } as React.CSSProperties}
      className={cn(
        "intro-pop bg-card absolute grid size-14 place-items-center rounded-2xl shadow-[0_8px_24px_-8px_oklch(0.4_0.05_180/0.35)] ring-1 ring-foreground/5",
        className,
      )}
    >
      <Icon className="size-7" />
    </span>
  );
}

export default async function Home() {
  const profile = await getPublicClinic();
  const clinic = clinicInfoFromProfile(profile);
  const hours = openingHourLines(clinic.openingHours);
  // Foto dari Pengaturan (Storage); tanpa itu pakai foto bawaan yang di-blur.
  const customHero = profile?.landing_photo_url?.startsWith("https://") ? profile.landing_photo_url : null;
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <RevealOnScroll />
      {/* Animasi pembuka setiap kali halaman dibuka atau di-refresh. */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "var d=document.documentElement;d.dataset.intro='1';setTimeout(function(){delete d.dataset.intro},3000)",
        }}
      />
      <header className="bg-background/90 sticky top-0 z-30 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
              <PawPrint className="size-5" />
            </span>
            <span className={cn(cute.className, "text-xl font-semibold")}>
              {clinic.name}
            </span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <a
              href="#layanan"
              className="text-muted-foreground hover:text-foreground hidden px-3 py-2 md:block"
            >
              Layanan
            </a>
            <a
              href="#cara-booking"
              className="text-muted-foreground hover:text-foreground hidden px-3 py-2 md:block"
            >
              Cara booking
            </a>
            <a
              href="#lokasi"
              className="text-muted-foreground hover:text-foreground hidden px-3 py-2 lg:block"
            >
              Lokasi
            </a>
            <a
              href="#faq"
              className="text-muted-foreground hover:text-foreground hidden px-3 py-2 lg:block"
            >
              FAQ
            </a>
            <Button variant="ghost" asChild>
              <Link href="/masuk">Masuk</Link>
            </Button>
            <Button asChild className="rounded-full px-4">
              <Link href="/booking">Booking</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero: pendek supaya kartu layanan sudah terlihat di layar pertama */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pt-16 pb-20 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:px-6 md:gap-10 md:pt-10 md:pb-10">
          <div>
            <ul
              className="intro-up flex flex-wrap gap-2"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              {ANIMALS.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="bg-card text-foreground/80 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ring-1 ring-foreground/10"
                >
                  <Icon className="text-primary size-4" />
                  {label}
                </li>
              ))}
            </ul>
            <h1
              className={cn(
                cute.className,
                "intro-up mt-5 text-4xl leading-[1.1] font-semibold text-balance md:text-[3.4rem]",
              )}
              style={{ "--i": 2 } as React.CSSProperties}
            >
              Klinik hewan untuk{" "}
              <span className="text-primary">si kesayangan</span> di rumah.
            </h1>
            {clinic.tagline && (
              <p
                className="intro-up text-primary mt-3 text-base font-medium"
                style={{ "--i": 3 } as React.CSSProperties}
              >
                {clinic.tagline}
              </p>
            )}
            <p
              className="intro-up text-muted-foreground mt-4 max-w-md text-lg"
              style={{ "--i": 3 } as React.CSSProperties}
            >
              Periksa, vaksin, grooming, steril, dan rawat inap. Booking jadwal
              dokter dari HP.
            </p>
            <div
              className="intro-up mt-7 flex flex-wrap items-center gap-3"
              style={{ "--i": 4 } as React.CSSProperties}
            >
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full px-6 text-base"
              >
                <Link href="/booking">
                  Booking jadwal
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <span className="text-muted-foreground inline-flex items-center gap-2 text-sm">
                <Clock className="size-4" />
                {hours[0] ? `${hours[0].label}, ${hours[0].value}` : "Jam buka menyusul"}
              </span>
            </div>
          </div>

          {/* Foto sementara dari Unsplash (Alexander Mass). Ganti dengan foto klinik. */}
          <div
            className="intro-up relative order-first mx-auto mt-6 w-full max-w-md md:order-none md:mt-0 md:max-w-none"
            style={{ "--i": 0 } as React.CSSProperties}
          >
            <div className="bg-pastel-mint relative aspect-[16/10] rounded-[2.5rem] p-3 md:aspect-[5/4]">
              <Image
                src={customHero ?? heroPhoto}
                alt={customHero ? "Foto klinik" : "Dokter hewan memeriksa anjing dachshund"}
                priority
                placeholder={customHero ? "empty" : "blur"}
                {...(customHero ? { width: 1040, height: 832 } : {})}
                sizes="(min-width: 768px) 520px, 100vw"
                className="size-full rounded-[2rem] object-cover object-[50%_55%]"
              />
            </div>
            <Sticker
              icon={Cat}
              index={5}
              className="text-primary -top-4 -left-3 -rotate-6"
            />
            <Sticker
              icon={Dog}
              index={6}
              className="-right-3 top-1/3 rotate-6 text-[oklch(0.55_0.12_55)]"
            />
            <Sticker
              icon={Heart}
              index={7}
              className="-bottom-4 left-1/4 -rotate-3 text-[oklch(0.6_0.17_15)]"
            />
          </div>
        </section>

        {/* Layanan */}
        <section
          id="layanan"
          className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pb-16 md:px-6 md:pb-24"
        >
          <h2
            className={cn(cute.className, "reveal", "text-3xl font-semibold")}
          >
            Layanan kami
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {SERVICES.map(
              ({ icon: Icon, title, body, tone, iconTone, span }, index) => (
                <article
                  key={title}
                  style={{ "--i": index % 3 } as React.CSSProperties}
                  className={cn(
                    "reveal group relative isolate flex items-start gap-4 overflow-hidden rounded-[2rem] p-5 transition-[translate,box-shadow] duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_40px_-18px_oklch(0.4_0.05_180/0.45)] sm:block sm:p-7 sm:pb-16",
                    tone,
                    span,
                  )}
                >
                  {/* Ikon besar samar di pojok: memberi "gambar" tanpa foto */}
                  <Icon
                    aria-hidden
                    className={cn(
                      "absolute -right-6 -bottom-8 -z-10 size-28 rotate-12 sm:size-44 opacity-15 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-0",
                      iconTone,
                    )}
                  />
                  <span
                    className={cn(
                      "bg-card grid size-14 shrink-0 -rotate-6 place-items-center sm:size-16 rounded-2xl shadow-[0_8px_24px_-8px_oklch(0.4_0.05_180/0.35)] ring-1 ring-foreground/5 transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110",
                      iconTone,
                    )}
                  >
                    <Icon className="size-7 sm:size-8" />
                  </span>
                  <div className="min-w-0">
                  <h3
                    className={cn(
                      cute.className,
                      "text-xl font-semibold sm:mt-5 sm:text-2xl md:text-[1.7rem]",
                    )}
                  >
                    {title}
                  </h3>
                  <p className="text-foreground/75 mt-1 max-w-xs text-[0.95rem] sm:mt-1.5 sm:text-base">{body}</p>
                  </div>
                </article>
              ),
            )}
          </div>
        </section>

        {/* Cara booking */}
        <section
          id="cara-booking"
          className="bg-card scroll-mt-20 py-16 md:py-24"
        >
          <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
            <h2
              className={cn(cute.className, "reveal", "text-3xl font-semibold")}
            >
              Cara booking
            </h2>
            <ol className="relative mt-10 grid gap-10 md:grid-cols-3 md:gap-6">
              <span
                aria-hidden
                className="border-primary/25 absolute top-8 right-[16%] left-[16%] hidden border-t-2 border-dashed md:block"
              />
              {STEPS.map(({ icon: Icon, title, body }, index) => (
                <li
                  key={title}
                  className="reveal relative flex gap-4 md:flex-col md:items-center md:text-center"
                >
                  <span className="bg-pastel-mint text-primary relative grid size-16 shrink-0 place-items-center rounded-full ring-8 ring-[var(--card)]">
                    <Icon className="size-7" />
                    <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 grid size-7 place-items-center rounded-full text-sm font-semibold">
                      {index + 1}
                    </span>
                  </span>
                  <div>
                    <h3 className={cn(cute.className, "text-xl font-semibold")}>
                      {title}
                    </h3>
                    <p className="text-muted-foreground mt-1 md:mx-auto md:max-w-56">
                      {body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-12 flex justify-center">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full px-6 text-base"
              >
                <Link href="/booking">
                  Booking jadwal
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Kunjungi klinik: bento 3 sel + strip darurat */}
        <section
          id="lokasi"
          className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 md:px-6 md:py-24"
        >
          <h2 className={cn(cute.className, "reveal text-3xl font-semibold")}>
            Kunjungi klinik
          </h2>
          <div className="mt-6 grid items-start gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <div
                id="jam"
                className="reveal bg-primary text-primary-foreground relative scroll-mt-20 overflow-hidden rounded-3xl p-8 md:p-10"
              >
                <PawPrint
                  aria-hidden
                  className="absolute -right-8 -bottom-10 size-52 rotate-12 opacity-10"
                />
                <Clock className="size-8" />
                <h3
                  className={cn(cute.className, "mt-6 text-2xl font-semibold")}
                >
                  Jam buka
                </h3>
                <dl className="relative mt-5 space-y-4">
                  {hours.map((line, index) => (
                    <div key={line.label}>
                      <dt className="opacity-90">{line.label}</dt>
                      <dd
                        className={cn(
                          cute.className,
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
              <div className="reveal bg-pastel-sky overflow-hidden rounded-3xl">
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
                    <h3 className={cn(cute.className, "text-xl font-semibold")}>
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

              <div className="reveal bg-pastel-lilac flex gap-4 rounded-3xl p-6 md:p-8">
                <span className="bg-card grid size-14 shrink-0 place-items-center rounded-2xl text-[oklch(0.5_0.13_300)]">
                  <MessageCircle className="size-7" />
                </span>
                <div className="min-w-0">
                  <h3 className={cn(cute.className, "text-2xl font-semibold")}>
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
                  cute.className,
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
