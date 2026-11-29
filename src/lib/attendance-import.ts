import { parseCsvText } from "@/lib/csv";

export type AttendanceImportRow = {
  nama_siswa: string;
  kelas: string;
  tempat_magang: string;
  jenis: string;
  tanggal: string;
  waktu: string;
  nama_lokasi: string;
  latitude: number | null;
  longitude: number | null;
};

export type AttendanceImportParseResult = {
  rows: AttendanceImportRow[];
  invalidRows: number;
};

const VALID_KINDS = new Set(["masuk", "pulang", "izin", "sakit", "peringatan", "sp1", "sp2", "sp3"]);

function parseCoordinate(value: string | undefined): number | null | undefined {
  if (!value?.trim()) return null;
  const number = Number(value.trim());
  return Number.isFinite(number) ? number : undefined;
}

function normalizeTime(value: string | undefined, date: string): string {
  const time = value?.trim() ?? "";
  if (!time) return `${date}T00:00:00+08:00`;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(time)) {
    const [hour, minute, second = "00"] = time.split(":");
    return `${date}T${hour.padStart(2, "0")}:${minute}:${second}+08:00`;
  }
  return time;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function parseAttendanceImportFile(file: Pick<File, "name" | "text">): Promise<AttendanceImportParseResult> {
  if (!file.name.toLowerCase().endsWith(".csv")) {
    throw new Error("Pilih file CSV hasil ekspor absensi.");
  }
  const parsed = parseCsvText(await file.text());
  const index = Object.fromEntries(parsed.headers.map((header, i) => [header.trim(), i]));
  const required = ["nama_siswa", "kelas", "tempat_magang", "jenis", "tanggal", "waktu"];
  const missing = required.filter((header) => index[header] === undefined);
  if (missing.length) {
    throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(", ")}`);
  }

  const rows: AttendanceImportRow[] = [];
  let invalidRows = 0;
  for (const columns of parsed.rows) {
    const get = (header: string) => columns[index[header]]?.trim() ?? "";
    const date = get("tanggal");
    const kind = get("jenis").toLowerCase();
    const latitude = parseCoordinate(index.latitude === undefined ? undefined : get("latitude"));
    const longitude = parseCoordinate(index.longitude === undefined ? undefined : get("longitude"));
    if (
      !get("nama_siswa") || !get("kelas") || !get("tempat_magang") ||
      !isCalendarDate(date) || !VALID_KINDS.has(kind) ||
      latitude === undefined || longitude === undefined
    ) {
      invalidRows++;
      continue;
    }
    rows.push({
      nama_siswa: get("nama_siswa"),
      kelas: get("kelas"),
      tempat_magang: get("tempat_magang"),
      jenis: kind,
      tanggal: date,
      waktu: normalizeTime(index.waktu === undefined ? undefined : get("waktu"), date),
      nama_lokasi: index.nama_lokasi === undefined ? "" : get("nama_lokasi"),
      latitude,
      longitude,
    });
  }
  return { rows, invalidRows };
}

export function chunkAttendanceImportRows<T>(rows: T[], size = 500): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
  return chunks;
}
