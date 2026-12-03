import { fmtNum } from "@/utils/format";

export const GLOBAL_REPORT_PERIODS: ReadonlyArray<[string, string]> = [
  ["7d", "Últimos 7 días"],
  ["30d", "Últimos 30 días"],
  ["mes", "Mes en curso"],
  ["mes_anterior", "Mes anterior"],
  ["90d", "Últimos 90 días"],
  ["vida", "Toda la historia"],
  ["custom", "Rango personalizado"],
];

export const REPORT_FORMATS: ReadonlyArray<{
  id: "pdf" | "xlsx" | "csv";
  label: string;
  desc: string;
}> = [
  { id: "pdf", label: "PDF", desc: "ejecutivo, con mapa y gráficos" },
  { id: "xlsx", label: "Excel", desc: "una hoja por sección + gráficos" },
  { id: "csv", label: "CSV", desc: "ZIP: un CSV por sección" },
];

export const REPORT_FORMAT_LABELS: Record<string, string> = {
  pdf: "PDF",
  xlsx: "Excel",
  csv: "CSV",
  zip: "ZIP",
};

export function toLocalIsoInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function fmtReportDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

export function fmtFileSize(bytes: number): string {
  return bytes > 1_048_576
    ? `${fmtNum(bytes / 1_048_576, 1)} MB`
    : `${fmtNum(bytes / 1024, 0)} KB`;
}
