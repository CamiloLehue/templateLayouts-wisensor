export const CASE_STATUS_META: Record<
  string,
  { label: string; pillClass: string }
> = {
  abierto: {
    label: "Abierto",
    pillClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  en_analisis: {
    label: "En análisis",
    pillClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  cerrado: {
    label: "Cerrado",
    pillClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  archivado: {
    label: "Archivado",
    pillClass: "border-border bg-background text-secondary",
  },
};

export const CASE_PRIORITY_CLASS: Record<string, string> = {
  baja: "border-border bg-background text-secondary",
  media: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  alta: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  critica: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

export const CASE_ACTION_NAMES: Record<string, string> = {
  caso_creado: "Caso creado",
  caso_actualizado: "Caso actualizado",
  elemento_agregado: "Archivo agregado",
  nota_agregada: "Nota agregada",
  track_agregado: "Track agregado",
  video_nvr_agregado: "Video NVR agregado",
  elemento_anotado: "Elemento anotado",
  elemento_retirado: "Elemento retirado",
  descarga: "Descarga",
  verificacion: "Verificación",
  informe_generado: "Informe generado",
  videoanalitica: "Videoanalítica YOLO",
  radar_importado: "Radar importado de MongoDB",
  radar_import_pendiente: "Importación pendiente",
};

export function fmtBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

export function toLocalInput(epochSeconds?: number | null): string {
  if (!epochSeconds) return "";
  const dt = new Date(epochSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours(),
  )}:${pad(dt.getMinutes())}`;
}

export function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}
