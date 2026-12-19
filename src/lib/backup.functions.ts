import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const exportAllData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const {
      assertAdminRole,
      fetchAllRows,
      fetchProfileMap,
      fetchHolidayOverrides,
    } = await import("./backup.server");
    await assertAdminRole(context.supabase, context.userId);
    const [rows, profiles, holidayData] = await Promise.all([
      fetchAllRows(),
      fetchProfileMap(),
      fetchHolidayOverrides(),
    ]);
    const attendance = rows.map((r) => {
      const p = profiles[r.user_id] ?? {};
      return {
        nama_siswa: p.nama_siswa ?? "",
        kelas: p.kelas ?? "",
        tempat_magang: p.tempat_magang ?? "",
        no_hp_siswa: p.no_hp_siswa ?? "",
        no_hp_ortu: p.no_hp_ortu ?? "",
        no_hp_guru: p.no_hp_guru ?? "",
        no_hp_dudi: p.no_hp_dudi ?? "",
        jenis: r.jenis,
        tanggal: r.tanggal,
        waktu: r.waktu,
        nama_lokasi: r.nama_lokasi,
        latitude: r.latitude,
        longitude: r.longitude,
        ada_foto: r.photo_url ? "ya" : "tidak",
      };
    });
    const holidays = holidayData.nationalHolidays.map((tanggal) => ({
      user_id: "",
      nama_siswa: "Seluruh siswa",
      kelas: "",
      tanggal,
      jenis_libur: "Libur nasional",
      sumber: "Sistem",
    }));
    for (const override of holidayData.overrides) {
      const p = profiles[override.siswa_user_id] ?? {};
      for (const tanggal of override.tanggal_libur) {
        holidays.push({
          user_id: override.siswa_user_id,
          nama_siswa: p.nama_siswa ?? "-",
          kelas: p.kelas ?? "",
          tanggal,
          jenis_libur: "Libur siswa/kantor",
          sumber: "Pengaturan libur",
        });
      }
    }
    return { attendance, holidays, total: rows.length };
  });

export const listAllPhotos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminRole, fetchAllRows, fetchProfileMap, toPath, signPhotos } =
      await import("./backup.server");
    await assertAdminRole(context.supabase, context.userId);
    const [rows, profiles] = await Promise.all([fetchAllRows(), fetchProfileMap()]);
    const meta: Record<string, string> = {};
    const paths: string[] = [];
    for (const r of rows) {
      const p = toPath(r.photo_url);
      if (!p) continue;
      const nama = (profiles[r.user_id]?.nama_siswa ?? "tanpa-nama").replace(/[^\w\s-]/g, "").trim();
      const ext = p.split(".").pop()?.slice(0, 5) || "jpg";
      meta[p] = `${r.tanggal}/${nama}-${r.jenis}-${r.id.slice(0, 6)}.${ext}`;
      paths.push(p);
    }
    const signed = await signPhotos(paths);
    return signed.map((s) => ({ url: s.url, name: meta[s.path] ?? s.path }));
  });

export const deleteAllPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminRole, removeAllPhotos } = await import("./backup.server");
    await assertAdminRole(context.supabase, context.userId);
    const removed = await removeAllPhotos();
    return { removed };
  });
