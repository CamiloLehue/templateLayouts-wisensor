import { useMemo, useState } from "react";
import { IconBolt } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import { useTaxonomy } from "@/features/review";
import { useSitesList } from "@/features/sites";
import { fmtNum } from "@/utils/format";
import { useReportActions } from "../hooks/useReports";
import type { ReportJob } from "../types/reports.types";
import { ReportDoneSummary, ReportProgressCard } from "./ReportProgressCard";

const OPERATIONAL_PERIODS: ReadonlyArray<[number, string]> = [
  [6, "Últimas 6 h"],
  [12, "Últimas 12 h"],
  [24, "Últimas 24 h"],
  [48, "Últimas 48 h"],
  [72, "Últimos 3 días"],
  [168, "Últimos 7 días"],
  [336, "Últimos 14 días"],
  [0, "Rango personalizado"],
];

function toLocalIso(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

/** Operational site report generator (`kind: "operativo"`). */
export function OperationalReportForm({
  activeJobs,
  canMutate,
}: {
  activeJobs: ReportJob[];
  canMutate: boolean;
}) {
  const sitesQuery = useSitesList();
  const taxonomyQuery = useTaxonomy();
  const { start } = useReportActions();

  const [siteFilter, setSiteFilter] = useState("");
  const [siteId, setSiteId] = useState("");
  const [hours, setHours] = useState(24);
  const [since, setSince] = useState(() =>
    toLocalIso(new Date(Date.now() - 86_400_000)),
  );
  const [until, setUntil] = useState(() => toLocalIso(new Date()));
  const [nightStart, setNightStart] = useState("21");
  const [nightEnd, setNightEnd] = useState("7");
  const [proximityM, setProximityM] = useState("100");
  const [minPoints, setMinPoints] = useState("100");
  const [episodeGapS, setEpisodeGapS] = useState("120");
  const [classes, setClasses] = useState<string[]>(["embarcacion"]);
  const [criticalCategories, setCriticalCategories] = useState<string[]>(["MODULO"]);
  const [formats, setFormats] = useState<string[]>(["pdf", "xlsx", "csv"]);
  const [jobId, setJobId] = useState<string | null>(null);

  const sites = useMemo(() => {
    const q = siteFilter.trim().toLowerCase();
    return [...(sitesQuery.data ?? [])]
      .sort((a, b) => (b.tracks_24h ?? 0) - (a.tracks_24h ?? 0))
      .filter(
        (s) =>
          !q ||
          `${s.id} ${s.name} ${s.empresa || ""}`.toLowerCase().includes(q),
      );
  }, [sitesQuery.data, siteFilter]);

  const selectedSite = sites.find((s) => String(s.id) === String(siteId));
  const labels = (taxonomyQuery.data?.labels ?? []).filter(
    (l) => l.id !== "falso_positivo" && l.id !== "otro",
  );

  const toggle = (list: string[], setList: (next: string[]) => void, val: string) =>
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);

  const rangeInvalid =
    hours === 0 &&
    (() => {
      const s = new Date(since).getTime();
      const u = new Date(until).getTime();
      return !Number.isFinite(s) || !Number.isFinite(u) || s >= u;
    })();

  const handleGenerate = async () => {
    if (!siteId || rangeInvalid) return;
    const spec: Record<string, unknown> = {
      site_id: Number(siteId),
      night_start: nightStart !== "" ? Number(nightStart) : 21,
      night_end: nightEnd !== "" ? Number(nightEnd) : 7,
      proximity_m: Number(proximityM) || 100,
      min_points: Number(minPoints) || 100,
      episode_gap_s: Number(episodeGapS) || 120,
      classes,
      critical_categories: criticalCategories,
      formats,
    };
    if (hours === 0) {
      spec.since = new Date(since).getTime() / 1000;
      spec.until = new Date(until).getTime() / 1000;
    } else {
      spec.hours = hours;
    }
    try {
      const created = await start.mutateAsync({ kind: "operativo", spec });
      setJobId(created.id);
    } catch {
      // Mutation onError surfaces feedback toast
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Informe operativo del centro
          </h2>
          <p className="text-secondary">
            Actividad por hora, vigilancia nocturna, mapa de permanencia, acercamientos a zonas críticas y episodios desde el repositorio en vivo.
          </p>
        </div>

        <div>
          <Label htmlFor="op-site-search">Centro</Label>
          <Input
            id="op-site-search"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            placeholder="Buscar centro, empresa o código…"
          />
          <select
            aria-label="Seleccionar centro"
            size={5}
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="mt-2 w-full rounded-lg border border-border bg-background p-1.5 text-xs text-primary"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.empresa || "—"} · {fmtNum(s.tracks_24h ?? 0)} tracks 24 h
              </option>
            ))}
          </select>
          {selectedSite && (
            <p className="mt-1 text-[11px] text-secondary">
              Zonas vigentes:{" "}
              {Object.entries(selectedSite.zones_by_category ?? {})
                .map(([k, v]) => `${v} ${k}`)
                .join(" · ") || "ninguna"}
            </p>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="op-hours">Período</Label>
            <select
              id="op-hours"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
            >
              {OPERATIONAL_PERIODS.map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="op-prox">Umbral proximidad (m)</Label>
            <Input
              id="op-prox"
              type="number"
              min="5"
              value={proximityM}
              onChange={(e) => setProximityM(e.target.value)}
            />
          </div>

          {hours === 0 && (
            <>
              <div>
                <Label htmlFor="op-since">Desde</Label>
                <Input
                  id="op-since"
                  type="datetime-local"
                  value={since}
                  onChange={(e) => setSince(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="op-until">Hasta</Label>
                <Input
                  id="op-until"
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </div>
            </>
          )}

        </div>

        <details className="rounded-lg border border-border bg-background/50 p-3">
          <summary className="cursor-pointer text-xs font-medium text-primary">
            Opciones avanzadas de calibración (horario nocturno y umbrales)
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="op-night-start">Noche desde (h)</Label>
              <Input
                id="op-night-start"
                type="number"
                min="0"
                max="23"
                value={nightStart}
                onChange={(e) => setNightStart(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="op-night-end">Noche hasta (h)</Label>
              <Input
                id="op-night-end"
                type="number"
                min="0"
                max="23"
                value={nightEnd}
                onChange={(e) => setNightEnd(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="op-min-pts">Mínimo de puntos (rankings)</Label>
              <Input
                id="op-min-pts"
                type="number"
                min="1"
                value={minPoints}
                onChange={(e) => setMinPoints(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="op-gap">Hueco máximo de enlace (s)</Label>
              <Input
                id="op-gap"
                type="number"
                min="10"
                value={episodeGapS}
                onChange={(e) => setEpisodeGapS(e.target.value)}
              />
            </div>
          </div>
        </details>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-secondary">Clases analizadas</p>
          <div className="flex flex-wrap gap-3">
            {labels.map((l) => (
              <Checkbox
                key={l.id}
                checked={classes.includes(l.id)}
                onChange={() => toggle(classes, setClasses, l.id)}
                label={l.label}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-secondary">Zonas críticas</p>
            <div className="flex gap-3">
              {["MODULO", "ZONA"].map((c) => (
                <Checkbox
                  key={c}
                  checked={criticalCategories.includes(c)}
                  onChange={() =>
                    toggle(criticalCategories, setCriticalCategories, c)
                  }
                  label={c}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-secondary">Formatos</p>
            <div className="flex gap-3">
              {(["pdf", "xlsx", "csv"] as const).map((fmt) => (
                <Checkbox
                  key={fmt}
                  checked={formats.includes(fmt)}
                  onChange={() => toggle(formats, setFormats, fmt)}
                  label={fmt.toUpperCase()}
                />
              ))}
            </div>
          </div>
        </div>

        {rangeInvalid && (
          <Alert variant="error">
            La fecha Desde debe ser anterior a Hasta.
          </Alert>
        )}

        <Button
          type="button"
          variant="solid"
          leftIcon={<IconBolt size={15} />}
          disabled={
            !canMutate ||
            !siteId ||
            !formats.length ||
            !criticalCategories.length ||
            rangeInvalid ||
            start.isPending
          }
          isLoading={start.isPending}
          onClick={() => void handleGenerate()}
        >
          Generar informe operativo
        </Button>
      </div>

      <div>
        {jobId ? (
          <ReportProgressCard
            id={jobId}
            activeJobs={activeJobs}
            canMutate={canMutate}
            renderDone={(job) => <ReportDoneSummary job={job} />}
          />
        ) : (
          <div className="rounded-xl border border-border bg-foreground p-6 text-xs text-secondary">
            Elige el centro y el período, y pulsa <strong className="text-primary">Generar informe operativo</strong>.
          </div>
        )}
      </div>
    </div>
  );
}
