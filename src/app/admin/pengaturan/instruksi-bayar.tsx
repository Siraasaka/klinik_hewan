"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { savePaymentInstructionsAction } from "./actions";

/** Instruksi pembayaran yang tercetak di invoice belum lunas. */
export function InstruksiBayar({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <Card>
      <CardContent className="space-y-3">
        <label htmlFor="payment_instructions" className="block font-medium">
          Instruksi pembayaran di invoice
        </label>
        <Textarea
          id="payment_instructions"
          rows={3}
          maxLength={600}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Mis. Transfer BCA 1234567890 a.n. Klinik Hewan, atau scan QRIS di kasir."
        />
        <div className="flex items-center gap-2">
          <Button
            disabled={pending || value === initial}
            onClick={() =>
              start(async () => {
                const res = await savePaymentInstructionsAction(value);
                setMessage(res.ok ? "Tersimpan." : (res.message ?? "Gagal menyimpan."));
              })
            }
          >
            Simpan
          </Button>
          {message && <span className="text-muted-foreground text-sm">{message}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
