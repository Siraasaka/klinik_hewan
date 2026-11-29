// Worker WhatsApp (open-wa). Satu proses: login WhatsApp Web (scan QR sekali),
// lalu tiap 15 detik mengambil pesan jatuh tempo dari notification_outbox dan
// mengirimnya. Jalan di PC klinik / VPS, bukan Vercel (butuh Chromium + sesi).
//
// Jalankan:  cd wa-worker && npm install && npm start
// Env (wa-worker/.env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { create } from "@open-wa/wa-automate";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di wa-worker/.env");

const WORKER = `openwa-${process.pid}`;
const POLL_MS = 15_000;
const GAP_MS = 4_000; // jeda antar pesan: nomor biasa gampang diblokir kalau beruntun
const RETRY_DELAYS = [60, 300, 900, 3600];

async function rpc(name, body) {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendOne(client, m) {
  try {
    const chatId = `${m.to_phone.replace(/\D/g, "")}@c.us`;
    const exists = await client.checkNumberStatus(chatId);
    if (exists && exists.numberExists === false) {
      // Nomor tanpa WhatsApp: gagal permanen, jangan diulang.
      await rpc("fail_notification_outbox", { p_id: m.id, p_error: "Nomor tidak terdaftar di WhatsApp", p_retry_at: null, p_dead: true });
      return;
    }
    const id = await client.sendText(chatId, m.body);
    if (!id || typeof id !== "string" || id.startsWith("ERROR")) throw new Error(String(id || "Gagal kirim"));
    await rpc("complete_notification_outbox", { p_id: m.id, p_provider: "openwa", p_provider_message_id: id });
    console.log(new Date().toISOString(), "terkirim", m.to_phone);
  } catch (error) {
    const attempts = Number(m.attempts ?? 0) + 1;
    const dead = attempts >= Number(m.max_attempts ?? 5);
    const delay = RETRY_DELAYS[attempts - 1] ?? 3600;
    await rpc("fail_notification_outbox", {
      p_id: m.id,
      p_error: String(error?.message ?? error),
      p_retry_at: dead ? null : new Date(Date.now() + delay * 1000).toISOString(),
      p_dead: dead,
    });
    console.error(new Date().toISOString(), "gagal", m.to_phone, String(error?.message ?? error));
  }
}

const client = await create({
  sessionId: "klinik-hewan",
  multiDevice: true,
  headless: true,
  qrTimeout: 0,
  authTimeout: 0,
  killProcessOnBrowserClose: true,
  disableSpins: true,
});
console.log("WhatsApp tersambung. Menunggu pesan di antrean…");

for (;;) {
  try {
    const messages = await rpc("claim_notification_outbox", { p_worker: WORKER, p_limit: 10 });
    for (const m of messages) {
      await sendOne(client, m);
      await sleep(GAP_MS);
    }
  } catch (error) {
    console.error(new Date().toISOString(), "polling gagal:", String(error?.message ?? error));
  }
  await sleep(POLL_MS);
}
