import { HOLIDAYS, HOLIDAY_RANGES } from "@/lib/holidays";
import { todayISO } from "@/lib/format";

export type AttendanceDayMap = ReadonlyMap<string, ReadonlySet<string>>;
export type AttendanceHabitRow = { tanggal: string; jenis: string };

export type JadwalKerja = {
  /** Hari kerja siswa (0=Min..6=Sab). null = ikut pengaturan sekolah */
  hari_aktif: number[] | null;
  /** Tanggal libur pribadi/kantor (YYYY-MM-DD) */
  tanggal_libur: string[];
};

export const DEFAULT_HARI_AKTIF = [1, 2, 3, 4, 5, 6];

export function groupAttendanceByDate(rows: readonly AttendanceHabitRow[]): Map<string, Set<string>> {
  const byDate = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.tanggal) continue;
    const kinds = byDate.get(row.tanggal) ?? new Set<string>();
    kinds.add(row.jenis);
    byDate.set(row.tanggal, kinds);
  }
  return byDate;
}

function dowOf(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

/**
 * Buat fungsi pengecek libur untuk seorang siswa.
 * Hari dianggap LIBUR bila: kebiasaan siswa membuat Sabtu libur, bukan hari
 * kerja siswa, masuk tanggal libur siswa, atau termasuk libur nasional.
 */
export function makeIsLibur(
  jadwal: JadwalKerja | null | undefined,
  globalHariAktif: number[] = DEFAULT_HARI_AKTIF,
  sabtuLibur = false,
): (ymd: string) => boolean {
  const hari =
    jadwal?.hari_aktif && jadwal.hari_aktif.length > 0 ? jadwal.hari_aktif : globalHariAktif;
  const libur = new Set([...(jadwal?.tanggal_libur ?? []), ...HOLIDAYS]);
  return (ymd: string) => {
    if (!ymd) return false;
    if (sabtuLibur && dowOf(ymd) === 6) return true;
    if (libur.has(ymd)) return true;
    for (const r of HOLIDAY_RANGES) {
      if (ymd >= r.mulai && ymd <= r.sampai) return true;
    }
    return !hari.includes(dowOf(ymd));
  };
}

/**
 * Kenali pola Sabtu per siswa. Jika mayoritas dari 8 Sabtu terjadwal terakhir
 * berisi ALPA (tanpa absen masuk+pulang, izin, atau sakit), Sabtu dianggap
 * libur untuk siswa tersebut. Minimal 4 Sabtu diperlukan agar cukup data.
 */
export function shouldTreatSaturdaysAsHoliday(
  byDate: AttendanceDayMap,
  jadwal: JadwalKerja | null | undefined,
  globalHariAktif: number[] = DEFAULT_HARI_AKTIF,
  sampai = todayISO(),
): boolean {
  const hari = jadwal?.hari_aktif && jadwal.hari_aktif.length > 0
    ? jadwal.hari_aktif
    : globalHariAktif;
  if (!hari.includes(6) || byDate.size === 0) return false;
  const mulai = [...byDate.keys()].sort()[0];
  if (!mulai || mulai > sampai) return false;

  // Abaikan Sabtu yang memang libur karena tanggal pribadi/libur sekolah.
  const baseIsLibur = makeIsLibur(jadwal, globalHariAktif);
  const eligible: string[] = [];
  const day = new Date(`${mulai}T00:00:00.000Z`);
  const last = new Date(`${sampai}T00:00:00.000Z`);
  while (day <= last) {
    const ymd = day.toISOString().slice(0, 10);
    if (day.getUTCDay() === 6 && !baseIsLibur(ymd)) eligible.push(ymd);
    day.setUTCDate(day.getUTCDate() + 1);
  }

  const recent = eligible.slice(-8);
  if (recent.length < 4) return false;
  const nonAlpaDays = recent.filter((ymd) => {
    const kinds = byDate.get(ymd);
    return (
      (kinds?.has("masuk") && kinds.has("pulang")) ||
      kinds?.has("izin") ||
      kinds?.has("sakit")
    );
  }).length;
  return nonAlpaDays * 2 < recent.length;
}

export function makeStudentIsLibur(
  jadwal: JadwalKerja | null | undefined,
  globalHariAktif: number[],
  attendance: readonly AttendanceHabitRow[],
  sampai = todayISO(),
): (ymd: string) => boolean {
  const byDate = groupAttendanceByDate(attendance);
  const sabtuLibur = shouldTreatSaturdaysAsHoliday(byDate, jadwal, globalHariAktif, sampai);
  return makeIsLibur(jadwal, globalHariAktif, sabtuLibur);
}
