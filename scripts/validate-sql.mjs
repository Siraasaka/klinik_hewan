// Validasi sintaks SQL dengan parser PostgreSQL asli (libpg-query / WASM).
// Ini menangkap salah tulis, tanda kurung, dan statement yang tidak valid,
// tetapi tidak menggantikan uji ke database sungguhan.
//
// Jalankan: npm run validate:sql

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "libpg-query";

const roots = ["supabase/migrations", "supabase"];
const files = [];

for (const root of roots) {
  if (!existsSync(root)) continue;
  for (const name of readdirSync(root)) {
    if (!name.endsWith(".sql")) continue;
    const path = join(root, name);
    if (!files.includes(path)) files.push(path);
  }
}

if (files.length === 0) {
  console.error("Tidak ada file SQL ditemukan.");
  process.exit(1);
}

let failed = 0;

for (const file of files.sort()) {
  const sql = readFileSync(file, "utf8");
  try {
    await parse(sql);
    console.log(`ok    ${file}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${file}`);
    console.error(`      ${error.message ?? error}`);
  }
}

console.log(`\n${files.length - failed}/${files.length} file valid.`);
process.exit(failed === 0 ? 0 : 1);
