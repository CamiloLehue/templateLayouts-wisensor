import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import {
  IconChevronDown,
  IconChevronUp,
  IconRefresh,
  IconTag,
} from "@tabler/icons-react";
import {
  Alert,
  Button,
  Checkbox,
  HelpHint,
  Input,
  WorkflowContextBar,
} from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { AddToCaseModal } from "@/features/cases";
import { useSitesList } from "@/features/sites";
import { EvidencePanel } from "@/features/video-analytics";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDur, fmtNum } from "@/utils/format";
import { TrackDetail } from "../components/TrackDetail";
import {
  REVIEW_DETAIL_QUERY_KEY,
  useBatchLabelTracks,
  useLabelTrack,
  useReviewTracks,
  useTaxonomy,
  useUnlabelTrack,
} from "../hooks/useReview";
import type {
  ReviewSortKey,
  ReviewTrackRow,
  ReviewTracksQuery,
} from "../types/review.types";

const SORT_LABELS: ReadonlyArray<{ key: ReviewSortKey; label: string }> = [
  { key: "recientes", label: "Más recientes" },
  { key: "incertidumbre", label: "Más inciertos" },
  { key: "desacuerdo", label: "Fuente ≠ modelo" },
  { key: "largos", label: "Más largos" },
  { key: "alertas", label: "Con alerta" },
  { key: "confiables", label: "Más confiables" },
];

const HOUR_WINDOWS = [1, 3, 6, 12, 24, 48, 72, 168, 336, 720] as const;

function fmtPct(v?: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) {
    return "—";
  }
  return `${Math.round(v * 100)}%`;
}

function fmtShortDate(t?: number | null): string {
  if (!t) {
    return "—";
  }
  return new Date(t * 1000).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Prioritized track review and ground-truth labeling page (`/revision`).
 */
export function ReviewPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const trackParam = searchParams.get("track")?.trim() || null;
  const siteParamRaw = searchParams.get("site")?.trim() || "";
  const initialSiteParam = /^\d+$/.test(siteParamRaw) ? Number(siteParamRaw) : null;
  const initialQueryParam = searchParams.get("q")?.trim() || "";

  const { canMutate, isReadOnly } = usePermissions();
  const sitesQuery = useSitesList();
  const taxonomyQuery = useTaxonomy();

  const [filters, setFilters] = useState<ReviewTracksQuery>({
    site_id: initialSiteParam,
    hours: 24,
    source_class: "",
    sort: "recientes",
    unlabeled: true,
    min_points: 10,
    search: initialQueryParam,
    limit: 300,
  });
  const [minPointsInput, setMinPointsInput] = useState("10");
  const [searchInput, setSearchInput] = useState(initialQueryParam);

  const [selectedState, setSelectedState] = useState<{
    key: string | null;
    cleared: boolean;
    lastParam: string | null;
  }>(() => ({
    key: trackParam,
    cleared: false,
    lastParam: trackParam,
  }));
  const [rawSelectedBatchKeys, setSelectedBatchKeys] = useState<string[]>([]);
  const [rawBatchLabelId, setBatchLabelId] = useState<string>("");
  const [addToCaseKeys, setAddToCaseKeys] = useState<string[]>([]);
  const [listOpen, setListOpen] = useState(true);

  const tracksQuery = useReviewTracks(filters);
  const labelMutation = useLabelTrack();
  const batchMutation = useBatchLabelTracks();
  const unlabelMutation = useUnlabelTrack();

  const labels = useMemo(
    () => taxonomyQuery.data?.labels ?? [],
    [taxonomyQuery.data?.labels],
  );
  const colorOf = useMemo(
    () => Object.fromEntries(labels.map((l) => [l.id, l.color])),
    [labels],
  );
  const rows = useMemo(
    () => tracksQuery.data?.rows ?? [],
    [tracksQuery.data?.rows],
  );
  const sites = useMemo(() => sitesQuery.data ?? [], [sitesQuery.data]);

  const selectedKey =
    trackParam && trackParam !== selectedState.lastParam
      ? trackParam
      : !selectedState.cleared && selectedState.key === null && rows.length > 0
        ? rows[0].track_key
        : selectedState.key;

  const selectedBatchKeys = useMemo(() => {
    const validSet = new Set(rows.map((r) => r.track_key));
    return rawSelectedBatchKeys.filter((k) => validSet.has(k));
  }, [rawSelectedBatchKeys, rows]);

  const batchLabelId =
    rawBatchLabelId && labels.some((item) => item.id === rawBatchLabelId)
      ? rawBatchLabelId
      : (labels[0]?.id ?? "");

  const syncTrackParam = useCallback(
    (nextKey: string | null) => {
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          if (nextKey) {
            updated.set("track", nextKey);
          } else {
            updated.delete("track");
          }
          return updated;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const selectTrack = useCallback(
    (nextKey: string | null) => {
      setSelectedState({
        key: nextKey,
        cleared: nextKey === null,
        lastParam: nextKey,
      });
      syncTrackParam(nextKey);
    },
    [syncTrackParam],
  );

  const handleLabelSelected = useCallback(
    async (labelId: string) => {
      if (!canMutate || !selectedKey || labelMutation.isPending) {
        return;
      }
      const currentIdx = rows.findIndex((r) => r.track_key === selectedKey);
      const nextRow =
        currentIdx >= 0 ? (rows[currentIdx + 1] ?? rows[currentIdx - 1]) : null;

      try {
        await labelMutation.mutateAsync({
          trackKey: selectedKey,
          label: labelId,
        });

        if (filters.unlabeled && nextRow) {
          selectTrack(nextRow.track_key);
        }
      } catch {
        // Handled by useLabelTrack onError toast
      }
    },
    [
      canMutate,
      filters.unlabeled,
      labelMutation,
      rows,
      selectTrack,
      selectedKey,
    ],
  );

  const handleUnlabelSelected = useCallback(async () => {
    if (!canMutate || !selectedKey || unlabelMutation.isPending) {
      return;
    }
    try {
      await unlabelMutation.mutateAsync(selectedKey);
    } catch {
      // Handled by useUnlabelTrack onError toast
    }
  }, [canMutate, selectedKey, unlabelMutation]);

  const handleBatchSubmit = useCallback(async () => {
    if (
      !canMutate ||
      selectedBatchKeys.length === 0 ||
      !batchLabelId ||
      batchMutation.isPending
    ) {
      return;
    }
    try {
      await batchMutation.mutateAsync({
        trackKeys: selectedBatchKeys,
        label: batchLabelId,
      });
      setSelectedBatchKeys([]);
    } catch {
      // Handled by useBatchLabelTracks onError toast
    }
  }, [batchLabelId, batchMutation, canMutate, selectedBatchKeys]);

  // Debounce search query updates (250 ms) while allowing immediate Enter flush
  useEffect(() => {
    if ((filters.search ?? "") === searchInput) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setFilters((prev) => ({ ...prev, search: searchInput }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filters.search, searchInput]);

  // Global keyboard shortcuts: 1-9 label, ArrowDown/ArrowUp navigate, Escape clear
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableEventTarget(event.target)) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (
        typeof document !== "undefined" &&
        document.querySelector('[aria-modal="true"]') !== null
      ) {
        return;
      }

      if (event.key === "Escape") {
        if (selectedKey !== null) {
          event.preventDefault();
          selectTrack(null);
        }
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (rows.length === 0) {
          return;
        }
        event.preventDefault();
        const idx = rows.findIndex((r) => r.track_key === selectedKey);
        const nextIdx =
          event.key === "ArrowDown"
            ? idx < 0
              ? 0
              : Math.min(rows.length - 1, idx + 1)
            : idx <= 0
              ? 0
              : idx - 1;
        selectTrack(rows[nextIdx].track_key);
        return;
      }

      if (/^[1-9]$/.test(event.key) && canMutate && selectedKey) {
        const matched = labels.find((item) => item.key === event.key);
        if (matched) {
          event.preventDefault();
          void handleLabelSelected(matched.id);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canMutate, handleLabelSelected, labels, rows, selectTrack, selectedKey]);

  const toggleRowSelection = useCallback((key: string) => {
    setSelectedBatchKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }, []);

  const allSelected =
    rows.length > 0 &&
    rows.every((r) => selectedBatchKeys.includes(r.track_key));

  const toggleSelectAll = useCallback(() => {
    if (allSelected) {
      setSelectedBatchKeys([]);
    } else {
      setSelectedBatchKeys(rows.map((r) => r.track_key));
    }
  }, [allSelected, rows]);

  const renderClassDot = useCallback(
    (value?: string | null) => {
      if (!value) {
        return "—";
      }
      return (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: colorOf[value] || "#64748b" }}
          />
          <span>{value}</span>
        </span>
      );
    },
    [colorOf],
  );

  const columns = useMemo<TableColumn<ReviewTrackRow>[]>(() => {
    const base: TableColumn<ReviewTrackRow>[] = [
      {
        key: "estado",
        header: "Sel.",
        width: 44,
        render: (_value, row) => (
          <div
            className="flex items-center justify-center"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <input
              type="checkbox"
              aria-label={`Seleccionar track ${row.track_key}`}
              checked={selectedBatchKeys.includes(row.track_key)}
              onChange={() => toggleRowSelection(row.track_key)}
              className="h-4 w-4 cursor-pointer rounded border-border accent-blue-600"
            />
          </div>
        ),
      },
    ];

    if (!filters.site_id) {
      base.push({
        key: "centro",
        header: "Centro",
        render: (val) => (val ? String(val) : "—"),
      });
    }

    base.push(
      {
        key: "track_key",
        header: "Track",
        render: (_val, row) => (
          <code className="font-mono text-xs text-primary">
            {row.track_key}
          </code>
        ),
      },
      {
        key: "clase_fuente",
        header: "Fuente",
        render: (val) => renderClassDot(val as string | null | undefined),
      },
      {
        key: "pred",
        header: "Modelo",
        render: (val, row) =>
          val ? (
            <span className="inline-flex items-center gap-1">
              {renderClassDot(String(val))}
              <span className="text-xs text-secondary">
                {fmtPct(row.conf)}
              </span>
            </span>
          ) : (
            "—"
          ),
      },
      {
        key: "label",
        header: "Etiqueta",
        render: (val) => renderClassDot(val as string | null | undefined),
      },
      {
        key: "n_points",
        header: "Pts",
        render: (val) => fmtNum(val as number),
      },
      {
        key: "duration_s",
        header: "Duración",
        render: (val) => fmtDur(val as number),
      },
      {
        key: "speed_mean",
        header: "Vel.",
        render: (val) =>
          val == null ? "—" : `${fmtNum(val as number, 1)} m/s`,
      },
      {
        key: "t_start",
        header: "Inicio",
        render: (val) => fmtShortDate(val as number),
      },
    );

    return base;
  }, [filters.site_id, renderClassDot, selectedBatchKeys, toggleRowSelection]);

  const summary = tracksQuery.data?.summary;
  const loadError =
    tracksQuery.error ?? taxonomyQuery.error ?? sitesQuery.error;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-hidden p-4 lg:p-6">

      <div className="flex min-h-0 flex-1 flex-row gap-1">
        <div className="h-full shrink-0 overflow-y-auto">
          {listOpen && (
            <section aria-label="Cola de tracks para revisión" className="h-full">
              <DataTableWidget<ReviewTrackRow>
                key={JSON.stringify(filters)}
                title="Cola de tracks"
                className="h-full"
                headerActions={
                  rows.length > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={toggleSelectAll}
                    >
                      {allSelected ? "Deseleccionar todos" : "Seleccionar todos"}
                    </Button>
                  ) : undefined
                }
                data={rows}
                columns={columns}
                rowKey={(row) => row.track_key}
                selectedKey={selectedKey}
                onRowClick={(row) => selectTrack(row.track_key)}
                compact
                pageSize={10}
              />
            </section>
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
          <AnalyzerSessionBridge />
          <WorkflowContextBar
            title="Flujo de categorización API"
            currentStep="review"
            siteId={filters.site_id}
            trackKey={selectedKey ?? trackParam}
            nextStep={{ label: "Entrenar modelo ML", to: "/modelo-ml" }}
          />


          {loadError && (
            <Alert variant="error">
              {getErrorMessage(loadError, "No se pudo cargar la cola de revisión.")}
            </Alert>
          )}

          <header className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold text-primary">
                  Revisión y etiquetado
                </h1>
                <HelpHint
                  label="¿Para qué sirve etiquetar?"
                  description="Cada etiqueta confirmada entrena el modelo ML de /api/v1/classify para que el sistema reconozca automáticamente embarcaciones, personas o boyas sin intervención humana."
                />
                {isReadOnly && (
                  <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-secondary">
                    Solo lectura
                  </span>
                )}
                {summary && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {Object.entries(summary.by_source ?? {}).map(([cls, count]) => (
                      <span
                        key={cls}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-xs text-primary"
                      >
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: colorOf[cls] || "#64748b" }}
                        />
                        {cls} {fmtNum(count)}
                      </span>
                    ))}
                    <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-xs font-medium text-purple-300">
                      etiquetados {fmtNum(summary.labeled)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-xs text-secondary sm:inline">
                  <kbd className="rounded border border-border bg-background px-1">
                    ↑
                  </kbd>{" "}
                  <kbd className="rounded border border-border bg-background px-1">
                    ↓
                  </kbd>{" "}
                  navegar ·{" "}
                  <kbd className="rounded border border-border bg-background px-1">
                    1
                  </kbd>
                  –
                  <kbd className="rounded border border-border bg-background px-1">
                    9
                  </kbd>{" "}
                  etiquetar ·{" "}
                  <kbd className="rounded border border-border bg-background px-1">
                    Esc
                  </kbd>{" "}
                  limpiar
                </span>

                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  leftIcon={
                    listOpen ? (
                      <IconChevronUp size={14} />
                    ) : (
                      <IconChevronDown size={14} />
                    )
                  }
                  onClick={() => setListOpen((prev) => !prev)}
                >
                  {listOpen ? "Contraer lista" : `Mostrar lista (${rows.length})`}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por sitio"
                value={filters.site_id ?? ""}
                onChange={(event) => {
                  const raw = event.target.value;
                  const nextSite = raw ? Number(raw) : null;
                  setFilters((prev) => ({
                    ...prev,
                    site_id: nextSite,
                    hours: !nextSite && (prev.hours ?? 24) > 168 ? 168 : prev.hours,
                  }));
                }}
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
              >
                <option value="">Todos los centros</option>
                {sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name} ({fmtNum(site.tracks_24h ?? 0)})
                  </option>
                ))}
              </select>

              <select
                aria-label="Ventana horaria"
                value={filters.hours ?? 24}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    hours: Number(event.target.value),
                  }))
                }
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
              >
                {HOUR_WINDOWS.map((h) => {
                  const disabled = h > 168 && !filters.site_id;
                  return (
                    <option key={h} value={h} disabled={disabled}>
                      {h < 24 ? `${h} h` : `${h / 24} día(s)`}
                      {disabled ? " · elija centro" : ""}
                    </option>
                  );
                })}
              </select>

              <select
                aria-label="Filtrar por clase fuente"
                value={filters.source_class ?? ""}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    source_class: event.target.value,
                  }))
                }
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
              >
                <option value="">Toda clase de fuente</option>
                {labels.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
                <option value="desconocido">Desconocido</option>
              </select>

              <select
                aria-label="Ordenar cola de revisión"
                value={filters.sort ?? "recientes"}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    sort: event.target.value,
                  }))
                }
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
              >
                {SORT_LABELS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>

              <Checkbox
                id="review-unlabeled-filter"
                checked={Boolean(filters.unlabeled)}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    unlabeled: event.target.checked,
                  }))
                }
                label="Solo sin etiquetar"
              />

              <Input
                aria-label="Mínimo de puntos"
                type="number"
                min={1}
                fullWidth={false}
                value={minPointsInput}
                onChange={(event) => {
                  const raw = event.target.value;
                  setMinPointsInput(raw);
                  if (raw.trim() !== "") {
                    const parsed = Math.floor(Number(raw));
                    if (Number.isFinite(parsed) && parsed >= 1) {
                      setFilters((prev) => ({ ...prev, min_points: parsed }));
                    }
                  }
                }}
                onBlur={() => {
                  const parsed = Math.floor(Number(minPointsInput));
                  const clamped =
                    minPointsInput.trim() !== "" && Number.isFinite(parsed)
                      ? Math.max(1, parsed)
                      : Math.max(1, filters.min_points ?? 10);
                  setMinPointsInput(String(clamped));
                  setFilters((prev) => ({ ...prev, min_points: clamped }));
                }}
                className="w-20 py-1 text-xs"
                title="Mínimo de puntos"
              />

              <Input
                aria-label="Buscar track por ID"
                placeholder="Buscar track…"
                fullWidth={false}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    setFilters((prev) => ({ ...prev, search: searchInput }));
                  }
                }}
                className="max-w-100 w-full py-1 text-xs"
              />

              <Button
                type="button"
                size="md"
                variant="outline"
                leftIcon={<IconRefresh size={14} />}
                isLoading={tracksQuery.isFetching}
                onClick={() => {
                  if ((filters.search ?? "") !== searchInput) {
                    setFilters((prev) => ({ ...prev, search: searchInput }));
                    return;
                  }
                  void tracksQuery.refetch();
                }}
              >
                Recargar
              </Button>

              {tracksQuery.data && (
                <span className="ml-auto text-xs text-secondary">
                  {fmtNum(tracksQuery.data.total)} tracks · mostrando{" "}
                  {fmtNum(rows.length)}
                </span>
              )}
            </div>

            {selectedBatchKeys.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2">
                <span className="text-xs font-medium text-primary">
                  {selectedBatchKeys.length} seleccionados
                </span>

                <select
                  aria-label="Etiqueta para lote"
                  value={batchLabelId}
                  onChange={(event) => setBatchLabelId(event.target.value)}
                  disabled={!canMutate || batchMutation.isPending}
                  className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-primary"
                >
                  {labels.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>

                <Button
                  type="button"
                  size="sm"
                  disabled={!canMutate || !batchLabelId || batchMutation.isPending}
                  isLoading={batchMutation.isPending}
                  leftIcon={<IconTag size={14} />}
                  onClick={() => void handleBatchSubmit()}
                >
                  Etiquetar seleccionados
                </Button>

                {canMutate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAddToCaseKeys(selectedBatchKeys)}
                  >
                    Agregar a caso
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedBatchKeys([])}
                >
                  Limpiar selección
                </Button>
              </div>
            )}
          </header>
          {selectedKey ? (
            <TrackDetail
              key={selectedKey}
              trackKey={selectedKey}
              labels={labels}
              canMutate={canMutate}
              isLabeling={labelMutation.isPending || unlabelMutation.isPending}
              onLabel={(labelId) => void handleLabelSelected(labelId)}
              onRemoveLabel={() => void handleUnlabelSelected()}
              onSelectTrack={(key) => selectTrack(key)}
              onOpenAddToCase={
                canMutate ? (key) => setAddToCaseKeys([key]) : undefined
              }
              renderEvidenceSlot={(detail) => (
                <EvidencePanel
                  key={detail.track_key}
                  detail={detail}
                  onReloadTrack={() =>
                    void queryClient.invalidateQueries({
                      queryKey: [...REVIEW_DETAIL_QUERY_KEY, detail.track_key],
                    })
                  }
                />
              )}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-foreground p-8 text-center text-sm text-secondary">
              {tracksQuery.isLoading
                ? "Buscando tracks…"
                : "Seleccione un track de la lista o ajuste los filtros para iniciar la revisión."}
            </div>
          )}

          {addToCaseKeys.length > 0 && (
            <AddToCaseModal
              open
              trackKeys={addToCaseKeys}
              onClose={() => setAddToCaseKeys([])}
            />
          )}
        </div>
      </div>
    </div>
  );
}
