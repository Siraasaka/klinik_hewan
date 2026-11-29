"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/action";
import { updatePassword } from "../actions";
import { Field, FormAlert, PasswordInput } from "../login-form";

export function NewPasswordForm({ invite = false }: { invite?: boolean }) {
  const [state, action, pending] = useActionState(updatePassword, { ok: false } as FormState);
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      {invite && <input type="hidden" name="undangan" value="1" />}
      <Field label="Sandi baru" htmlFor="password" error={state.errors?.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" disabled={pending} />
      </Field>
      <Field label="Ulangi sandi baru" htmlFor="confirm" error={state.errors?.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" disabled={pending} />
      </Field>
      <p className="text-muted-foreground text-xs">Minimal 8 karakter, ada huruf kecil, huruf besar, dan angka.</p>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? "Menyimpan…" : invite ? "Simpan & masuk" : "Simpan sandi"}
      </Button>
    </form>
  );
}
