import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertAdminRole } from "@/lib/backup.server";

const rowSchema = z.object({
  nama_siswa: z.string().min(1).max(200),
  kelas: z.string().min(1).max(100),
  tempat_magang: z.string().min(1).max(200),
  jenis: z.enum(["masuk", "pulang", "izin", "sakit", "peringatan", "sp1", "sp2", "sp3"]),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  waktu: z.string().datetime({ offset: true }),
  nama_lokasi: z.string().max(500),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

const batchSchema = z.object({ rows: z.array(rowSchema).min(1).max(500) });
type ImportRow = z.infer<typeof rowSchema>;
type Profile = { id: string; nama_siswa: string | null; kelas: string | null; tempat_magang: string | null };

function normalize(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("id-ID");
}

function matchKey(row: Pick<ImportRow, "nama_siswa" | "kelas" | "tempat_magang">) {
  return [row.nama_siswa, row.kelas, row.tempat_magang].map(normalize).join("\u0000");
}

async function loadProfileMatches() {
  const studentIds: string[] = [];
  for (let start = 0; start < 100_000; start += 1000) {
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "siswa")
      .order("user_id")
      .range(start, start + 999);
    if (error) throw new Error(`Gagal membaca daftar akun siswa: ${error.message}`);
    studentIds.push(...(roles ?? []).map((row) => row.user_id));
    if (!roles || roles.length < 1000) break;
  }
  const profiles: Profile[] = [];
  const uniqueStudentIds = [...new Set(studentIds)];
  for (let start = 0; start < uniqueStudentIds.length; start += 500) {
    const ids = uniqueStudentIds.slice(start, start + 500);
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id,nama_siswa,kelas,tempat_magang")
      .in("id", ids);
    if (error) throw new Error(`Gagal membaca daftar siswa: ${error.message}`);
    profiles.push(...((data ?? []) as Profile[]));
  }

  const byKey = new Map<string, string[]>();
  for (const profile of profiles) {
    const key = matchKey({
      nama_siswa: profile.nama_siswa ?? "",
      kelas: profile.kelas ?? "",
      tempat_magang: profile.tempat_magang ?? "",
    });
    if (key.startsWith("\u0000") || key.split("\u0000").some((part) => !part)) continue;
    const ids = byKey.get(key) ?? [];
    ids.push(profile.id);
    byKey.set(key, ids);
  }
  return byKey;
}

async function resolveRows(rows: ImportRow[]) {
  const profiles = await loadProfileMatches();
  const records: Array<{
    user_id: string;
    jenis: ImportRow["jenis"];
    tanggal: string;
    waktu: string;
    nama_lokasi: string | null;
    latitude: number | null;
    longitude: number | null;
    photo_url: string;
  }> = [];
  let unmatched = 0;
  let ambiguous = 0;
  for (const row of rows) {
    const matches = profiles.get(matchKey(row)) ?? [];
    if (matches.length === 0) {
      unmatched++;
      continue;
    }
    if (matches.length !== 1) {
      ambiguous++;
      continue;
    }
    records.push({
      user_id: matches[0],
      jenis: row.jenis,
      tanggal: row.tanggal,
      waktu: row.waktu,
      nama_lokasi: row.nama_lokasi || null,
      latitude: row.latitude,
      longitude: row.longitude,
      // The deployed table still requires photo_url; an empty value means no photo exists.
      photo_url: "",
    });
  }
  return { records, unmatched, ambiguous };
}

export const previewAttendanceImportBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => batchSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminRole(context.supabase, context.userId);
    const result = await resolveRows(data.rows);
    return {
      matched: result.records.length,
      unmatched: result.unmatched,
      ambiguous: result.ambiguous,
    };
  });

export const importAttendanceBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => batchSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminRole(context.supabase, context.userId);
    const { records, unmatched, ambiguous } = await resolveRows(data.rows);
    if (!records.length) return { inserted: 0, unmatched, ambiguous };

    const { data: inserted, error } = await supabaseAdmin
      .from("attendance")
      .upsert(records as any, {
        onConflict: "user_id,tanggal,jenis",
        ignoreDuplicates: true,
      })
      .select("id");
    if (error) throw new Error(`Gagal menyimpan sebagian data absensi: ${error.message}`);
    return { inserted: inserted?.length ?? 0, unmatched, ambiguous };
  });
