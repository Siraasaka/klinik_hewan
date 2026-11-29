"use server";

import { revalidatePath } from "next/cache";
import { guardStaff, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { requeueNotification, runDailyNotificationsNow } from "@/lib/db/notifications";

const PATH = "/admin/pengingat";

export async function requeueAction(id: string): Promise<FormState> {
  const g = await guardStaff(["admin", "receptionist"], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  try {
    await requeueNotification(id);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "notification.requeue",
      entityType: "notification_outbox",
      entityId: id,
    });
  } catch (error) {
    console.error("[pengingat.requeue]", error);
    return { ok: false, message: "Gagal mengantrekan ulang." };
  }
  return { ok: true };
}

export async function runNowAction(): Promise<FormState> {
  const g = await guardStaff(["admin"], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  try {
    const count = await runDailyNotificationsNow();
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "notification.run_daily",
      entityType: "notification_outbox",
      after: { count },
    });
    return {
      ok: true,
      message: count === 0 ? "Tidak ada pengingat baru hari ini." : `${count} pengingat masuk antrean.`,
    };
  } catch (error) {
    console.error("[pengingat.run]", error);
    return { ok: false, message: "Gagal menjalankan pengingat." };
  }
}
