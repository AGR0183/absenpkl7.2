import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseAttendanceImportFile, chunkAttendanceImportRows, type AttendanceImportRow } from "@/lib/attendance-import";
import { importAttendanceBatch, previewAttendanceImportBatch } from "@/lib/attendance-import.functions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Preview = { matched: number; unmatched: number; ambiguous: number };

export function AttendanceImportCard() {
  const callPreview = useServerFn(previewAttendanceImportBatch);
  const callImport = useServerFn(importAttendanceBatch);
  const [rows, setRows] = useState<AttendanceImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [invalidRows, setInvalidRows] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const chunks = useMemo(() => chunkAttendanceImportRows(rows), [rows]);

  const chooseFile = async (file?: File) => {
    setRows([]);
    setPreview(null);
    setInvalidRows(0);
    setFileName("");
    if (!file) return;
    setBusy(true);
    try {
      const result = await parseAttendanceImportFile(file);
      if (!result.rows.length) throw new Error("Tidak ada baris absensi valid di file ini.");
      setRows(result.rows);
      setInvalidRows(result.invalidRows);
      setFileName(file.name);

      const batches = chunkAttendanceImportRows(result.rows);
      const summary: Preview = { matched: 0, unmatched: 0, ambiguous: 0 };
      for (let i = 0; i < batches.length; i++) {
        setProgress(`Memeriksa data ${Math.min((i + 1) * 500, result.rows.length).toLocaleString("id-ID")}/${result.rows.length.toLocaleString("id-ID")}…`);
        const part = await callPreview({ data: { rows: batches[i] } });
        summary.matched += part.matched;
        summary.unmatched += part.unmatched;
        summary.ambiguous += part.ambiguous;
      }
      setPreview(summary);
      toast.success("Pemeriksaan file selesai");
    } catch (error: any) {
      setRows([]);
      setPreview(null);
      toast.error("File tidak dapat diperiksa", { description: error?.message ?? "Periksa format file." });
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const runImport = async () => {
    if (!preview || !rows.length) return;
    setBusy(true);
    let inserted = 0;
    let skipped = 0;
    try {
      for (let i = 0; i < chunks.length; i++) {
        setProgress(`Menyimpan data ${Math.min((i + 1) * 500, rows.length).toLocaleString("id-ID")}/${rows.length.toLocaleString("id-ID")}…`);
        const result = await callImport({ data: { rows: chunks[i] } });
        inserted += result.inserted;
        skipped += result.unmatched + result.ambiguous;
      }
      const duplicates = Math.max(0, preview.matched - inserted);
      toast.success("Impor absensi selesai", {
        description: `${inserted.toLocaleString("id-ID")} ditambahkan, ${duplicates.toLocaleString("id-ID")} sudah ada, ${skipped.toLocaleString("id-ID")} tidak cocok atau ambigu.`,
        duration: 10000,
      });
      setRows([]);
      setPreview(null);
      setFileName("");
      setInvalidRows(0);
    } catch (error: any) {
      toast.error("Impor berhenti sebelum selesai", {
        description: `${inserted.toLocaleString("id-ID")} baris sudah ditambahkan. ${error?.message ?? "Coba lagi; data yang sudah masuk tidak akan digandakan."}`,
        duration: 12000,
      });
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <div className="bg-card rounded-2xl p-4 border border-border">
      <div className="flex items-center gap-2 mb-1">
        <Upload className="w-4 h-4" />
        <h2 className="font-bold text-sm">Impor Riwayat Absensi</h2>
      </div>
      <p className="text-[11px] text-muted-foreground mb-3">
        Pilih CSV hasil ekspor absensi. File dibaca di browser; sistem mencocokkan nama, kelas, dan tempat magang sebelum menyimpan.
      </p>
      <div className="grid gap-2">
        <Input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          aria-label="Pilih file CSV absensi"
          onChange={(event) => void chooseFile(event.currentTarget.files?.[0])}
          className="text-xs file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs"
        />
        {fileName && <p className="text-[11px] text-muted-foreground">File: {fileName}</p>}
        {busy && <p role="status" className="text-xs text-muted-foreground">{progress || "Memproses file…"}</p>}
        {preview && !busy && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
            <p><b>{rows.length.toLocaleString("id-ID")}</b> baris valid · <b>{preview.matched.toLocaleString("id-ID")}</b> cocok dengan satu akun</p>
            <p>{preview.unmatched.toLocaleString("id-ID")} tidak cocok · {preview.ambiguous.toLocaleString("id-ID")} cocok ke beberapa akun · {invalidRows.toLocaleString("id-ID")} format tidak valid</p>
            <p className="text-muted-foreground">Foto tidak diimpor. Baris duplikat yang sudah ada akan dilewati.</p>
            {preview.matched > 0 && (
              <Button type="button" size="sm" disabled={busy} onClick={() => setConfirmOpen(true)} className="mt-2 gap-2">
                <FileSpreadsheet className="w-4 h-4" /> Impor {preview.matched.toLocaleString("id-ID")} baris yang cocok
              </Button>
            )}
          </div>
        )}
        {!!invalidRows && !preview && (
          <p className="text-[11px] text-muted-foreground">{invalidRows.toLocaleString("id-ID")} baris dengan format tidak valid akan dilewati.</p>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5" />Impor riwayat absensi?</AlertDialogTitle>
            <AlertDialogDescription>
              Sebanyak {preview?.matched.toLocaleString("id-ID")} baris yang cocok akan dimasukkan. Data yang sudah ada untuk siswa, tanggal, dan jenis yang sama tidak akan ditimpa. Foto tidak ikut dipulihkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void runImport()}>
              Mulai impor
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
