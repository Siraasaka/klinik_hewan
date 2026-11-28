"use client";

import { useActionState, useState } from "react";
import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resolveLanding, signUpAction } from "./actions";

const INITIAL: FormState = { ok: false };

/** Pesan login yang aman ditampilkan; pesan mentah GoTrue tidak bocor ke UI. */
function signInMessage(message: string): string {
  const raw = message.toLowerCase();
  if (raw.includes("invalid login credentials")) return "Email atau kata sandi salah.";
  if (raw.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Cek kotak masuk Anda, lalu coba lagi.";
  }
  if (raw.includes("rate limit") || raw.includes("too many")) {
    return "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.";
  }
  return "Gagal masuk. Coba lagi atau hubungi admin.";
}

type Mode = "login" | "signup";

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className={
        state.ok
          ? "border-primary/30 bg-primary/5 text-primary rounded-lg border px-3 py-2 text-sm"
          : "border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
      }
    >
      {state.message}
    </p>
  );
}

/** Input kata sandi dengan tombol mata untuk menampilkan/menyembunyikan. */
function PasswordInput({
  id,
  name,
  autoComplete,
  disabled,
  invalid,
}: {
  id: string;
  name: string;
  autoComplete: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        disabled={disabled}
        aria-invalid={invalid || undefined}
       
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-pressed={visible}
        disabled={disabled}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg outline-none focus-visible:ring-3 disabled:opacity-50"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

export function LoginForm({ configured }: { configured: boolean }) {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const [mode, setMode] = useState<Mode>(
    searchParams.get("tab") === "daftar" ? "signup" : "login",
  );

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Masuk atau daftar"
        className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1"
      >
        {(
          [
            { value: "login", label: "Masuk" },
            { value: "signup", label: "Daftar pemilik hewan" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            role="tab"
            type="button"
            aria-selected={mode === tab.value}
            onClick={() => setMode(tab.value)}
            className={
              mode === tab.value
                ? "bg-background text-foreground h-10 rounded-md px-3 text-sm font-medium shadow-sm md:h-9"
                : "text-muted-foreground hover:text-foreground h-10 rounded-md px-3 text-sm font-medium md:h-9"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!configured && (
        <div
          role="status"
          className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning"
        >
          <p className="font-medium">Mode demo</p>
          <p className="mt-1 text-warning/90">
            Database belum tersambung. Login dan pendaftaran dinonaktifkan sampai
            kredensial Supabase diisi.
          </p>
        </div>
      )}

      {mode === "login" ? (
        <LoginPanel configured={configured} next={next} />
      ) : (
        <SignUpPanel configured={configured} />
      )}
    </div>
  );
}

function LoginPanel({
  configured,
  next,
}: {
  configured: boolean;
  next: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setError(null);

    if (!configured) {
      setError(
        "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local, lalu restart server.",
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        if (signInError.message !== "Invalid login credentials") {
          console.error("[login]", signInError.message);
        }
        setError(signInMessage(signInError.message));
        return;
      }

      router.push(await resolveLanding(next));
      router.refresh();
    } catch (cause) {
      console.error("[login]", cause);
      setError("Gagal masuk. Coba lagi atau hubungi admin.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@klinik.id"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={loading}
        />
      </Field>

      <Field label="Kata sandi" htmlFor="password">
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          disabled={loading}
        />
      </Field>

      {error && (
        <p role="alert" className="text-destructive flex items-start gap-2 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={loading}>
        {loading && <Loader2 className="size-4 animate-spin" />}
        {loading ? "Memeriksa…" : "Masuk"}
      </Button>
    </form>
  );
}

function SignUpPanel({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(signUpAction, INITIAL);
  const disabled = pending || !configured;

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      <Field label="Nama lengkap" htmlFor="full_name" error={state.errors?.full_name}>
        <Input
          id="full_name"
          name="full_name"
          autoComplete="name"
          required
          placeholder="Nama Anda"
          disabled={disabled}
        />
      </Field>

      <Field label="Nomor WhatsApp" htmlFor="phone" error={state.errors?.phone}>
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="0812 3456 7890"
          disabled={disabled}
        />
      </Field>

      <Field label="Email" htmlFor="signup_email" error={state.errors?.email}>
        <Input
          id="signup_email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@email.com"
          disabled={disabled}
        />
      </Field>

      <Field label="Kata sandi" htmlFor="signup_password" error={state.errors?.password}>
        <PasswordInput
          id="signup_password"
          name="password"
          autoComplete="new-password"
          disabled={disabled}
          invalid={Boolean(state.errors?.password)}
        />
      </Field>

      <p className="text-muted-foreground text-xs">
        Minimal 8 karakter. Nomor WhatsApp dipakai klinik untuk konfirmasi jadwal.
      </p>

      <Button type="submit" className="w-full" disabled={disabled}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? "Mendaftar…" : "Buat akun"}
      </Button>
    </form>
  );
}
