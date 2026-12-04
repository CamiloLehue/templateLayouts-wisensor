import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { IconArrowLeft, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { Alert, Button, HelpHint } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { CaseCustodyTab } from "../components/CaseCustodyTab";
import { CaseFormModal } from "../components/CaseFormModal";
import { CaseItemsTab } from "../components/CaseItemsTab";
import { CaseReportTab } from "../components/CaseReportTab";
import { CaseTimelineTab } from "../components/CaseTimelineTab";
import {
  useCaseDetail,
  useCaseDetailActions,
  useCaseListActions,
  useCaseSearch,
  useCasesList,
} from "../hooks/useCases";
import {
  CASE_PRIORITY_CLASS,
  CASE_STATUS_META,
  fmtBytes,
} from "../libs/caseFormat";
import type { CaseInput, CaseSummary } from "../types/cases.types";

type DetailTab = "items" | "timeline" | "custody" | "report";

function CaseDetailView({
  caseId,
  canMutate,
  isAdmin,
  onBack,
  onDeleted,
}: {
  caseId: string;
  canMutate: boolean;
  isAdmin: boolean;
  onBack: () => void;
  onDeleted: () => void;
}) {
  const detailQuery = useCaseDetail(caseId);
  const actions = useCaseDetailActions(caseId);
  const { remove } = useCaseListActions();

  const [tab, setTab] = useState<DetailTab>("items");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const d = detailQuery.data;

  if (detailQuery.isError) {
    return (
      <div className="flex flex-col gap-3">
        <div>
          <Button type="button" size="sm" variant="outline" onClick={onBack}>
            ← Casos
          </Button>
        </div>
        <Alert variant="error">
          <strong>No se pudo abrir el caso:</strong>{" "}
          {getErrorMessage(detailQuery.error)}
        </Alert>
      </div>
    );
  }

  if (detailQuery.isLoading || !d) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
        Cargando expediente forense…
      </div>
    );
  }

  const closed = d.status === "cerrado" || d.status === "archivado";
  const statusMeta = CASE_STATUS_META[d.status] ?? {
    label: d.status,
    pillClass: "border-border bg-background text-primary",
  };

  const handleDelete = async () => {
    if (!isAdmin) return;
    if (!window.confirm(`¿Eliminar permanentemente el caso ${d.code}?`)) return;
    await remove.mutateAsync(d.id);
    onDeleted();
  };

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Cabecera del caso forense"
        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-start"
      >
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-secondary hover:text-primary"
          >
            <IconArrowLeft size={14} />
            Casos
          </button>

          <h1 className="mt-2 text-xl font-bold text-primary">
            {d.code} · {d.title}
          </h1>
          <p className="mt-1 text-xs text-secondary">
            {d.description || "Sin descripción"}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.pillClass}`}
            >
              {statusMeta.label}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                CASE_PRIORITY_CLASS[d.priority] ?? ""
              }`}
            >
              prioridad {d.priority}
            </span>
            {d.since && (
              <span className="text-secondary">
                Período {fmtDate(d.since)} → {fmtDate(d.until)}
              </span>
            )}
            {(d.tags ?? []).map((tag) => (
              <span
                key={tag}
                className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-secondary"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Estado del caso"
            value={d.status}
            disabled={!canMutate || actions.update.isPending}
            onChange={(e) => void actions.update.mutateAsync({ status: e.target.value })}
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-primary"
          >
            {Object.entries(CASE_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          {canMutate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEditing(true)}
            >
              Editar
            </Button>
          )}
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              leftIcon={<IconTrash size={14} />}
              isLoading={remove.isPending}
              onClick={() => void handleDelete()}
            >
              Eliminar
            </Button>
          )}
        </div>
      </section>

      <section
        aria-label="Indicadores del expediente"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
          <div className="text-xs text-secondary">Elementos</div>
          <div className="mt-1 text-2xl font-bold text-primary">
            {fmtNum(d.items.length)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
          <div className="text-xs text-secondary">Volumen de evidencia</div>
          <div className="mt-1 text-2xl font-bold text-primary">
            {fmtBytes(d.total_bytes)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
          <div className="text-xs text-secondary">Videos con YOLO</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">
            {fmtNum(d.items.filter((i) => i.analysis?.status === "ok").length)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
          <div className="text-xs text-secondary">Registros de custodia</div>
          <div className="mt-1 text-2xl font-bold text-primary">
            {fmtNum(d.custody_entries ?? 0)}
          </div>
        </div>
      </section>

      <section aria-label="Secciones del caso" className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "items", label: "Elementos" },
            { id: "timeline", label: "Línea de tiempo" },
            { id: "custody", label: "Cadena de custodia" },
            { id: "report", label: "Informe" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-contrast text-contrast-100"
                : "border border-border bg-foreground text-secondary hover:text-primary"
            }`}
          >
            {item.label}
          </button>
        ))}
      </section>

      {tab === "items" && (
        <CaseItemsTab
          detail={d}
          closed={closed}
          canMutate={canMutate}
          selectedItemId={selectedItemId}
          onSelectItem={setSelectedItemId}
          onAddNote={(payload) => actions.addNote.mutateAsync(payload)}
          onAddTracks={(keys) => actions.addTracks.mutateAsync(keys)}
          onSaveAnnotation={(payload) => actions.updateItem.mutateAsync(payload)}
          onRemoveItem={(payload) => actions.removeItem.mutateAsync(payload)}
          onReloadCase={() => detailQuery.refetch()}
        />
      )}

      {tab === "timeline" && (
        <CaseTimelineTab
          caseId={d.id}
          onOpenItem={(iid) => {
            setSelectedItemId(iid);
            setTab("items");
          }}
        />
      )}

      {tab === "custody" && (
        <CaseCustodyTab
          caseId={d.id}
          canMutate={canMutate}
          verifyResult={actions.verify.data}
          verifying={actions.verify.isPending}
          onVerify={() => actions.verify.mutateAsync()}
        />
      )}

      {tab === "report" && <CaseReportTab detail={d} canMutate={canMutate} />}

      {editing && (
        <CaseFormModal
          open
          initial={d}
          busy={actions.update.isPending}
          onClose={() => setEditing(false)}
          onSubmit={async (payload) => {
            await actions.update.mutateAsync(payload);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Forensic Cases management page (`/casos`, backed by `/cases*` and `/search`).
 */
export default function CasesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const openCaseId = searchParams.get("id")?.trim() || null;

  const { canMutate, isAdmin } = usePermissions();
  const [statusFilter, setStatusFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [creating, setCreating] = useState(false);

  const listQuery = useCasesList(statusFilter || undefined);
  const searchQuery = useCaseSearch(searchText);
  const { create } = useCaseListActions();

  const openCase = (cid: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (cid) next.set("id", cid);
    else next.delete("id");
    setSearchParams(next, { replace: true });
  };

  const cases = listQuery.data?.cases ?? [];
  const showingSearch = searchText.trim().length >= 2;
  const searchHits = searchQuery.data ?? [];

  const columns = useMemo<TableColumn<CaseSummary>[]>(
    () => [
      {
        key: "code",
        header: "Código",
        sortable: true,
        render: (val) => (
          <span className="font-mono font-semibold text-sky-400">
            {String(val)}
          </span>
        ),
      },
      {
        key: "title",
        header: "Título",
        sortable: true,
        render: (val) => <span className="font-medium text-primary">{String(val)}</span>,
      },
      {
        key: "status",
        header: "Estado",
        sortable: true,
        render: (val) => {
          const meta = CASE_STATUS_META[String(val)] ?? {
            label: String(val),
            pillClass: "border-border bg-background text-primary",
          };
          return (
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.pillClass}`}
            >
              {meta.label}
            </span>
          );
        },
      },
      {
        key: "priority",
        header: "Prioridad",
        sortable: true,
        render: (val) => (
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              CASE_PRIORITY_CLASS[String(val)] ?? ""
            }`}
          >
            {String(val)}
          </span>
        ),
      },
      {
        key: "since",
        header: "Período",
        render: (val, row) =>
          val ? (
            <span className="text-xs text-secondary">
              {fmtDate(Number(val))} → {fmtDate(row.until)}
            </span>
          ) : (
            <span className="text-secondary">—</span>
          ),
      },
      {
        key: "items",
        header: "Elementos",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum((val as number) ?? 0)}</span>,
      },
      {
        key: "updated_at",
        header: "Actualizado",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtDate(val as number | null)}</span>,
      },
    ],
    [],
  );

  const handleCreate = async (payload: CaseInput) => {
    const created = await create.mutateAsync(payload);
    setCreating(false);
    openCase(created.id);
  };

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      {openCaseId ? (
        <CaseDetailView
          key={openCaseId}
          caseId={openCaseId}
          canMutate={canMutate}
          isAdmin={isAdmin}
          onBack={() => openCase(null)}
          onDeleted={() => openCase(null)}
        />
      ) : (
        <>
          <section
            aria-label="Cabecera de Casos forenses"
            className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center"
          >
            <div>
              <h1 className="text-xl font-bold text-primary">Casos forenses</h1>
              <p className="mt-1 text-xs text-secondary">
                Expedientes con evidencia multimedia, trazas radar, clips NVR, videoanalítica YOLO, hash SHA-256 y cadena de custodia verificable.
              </p>
              <div className="mt-2">
                <HelpHint
                  label="¿Cuándo abrir un caso?"
                  description="Agrupa tracks confirmados de intrusión o presunto robo de cultivo junto con clips de cámara NVR en un expediente auditable e imprimible en PDF."
                />
              </div>
            </div>
            {canMutate && (
              <Button
                type="button"
                size="sm"
                variant="solid"
                leftIcon={<IconPlus size={15} />}
                onClick={() => setCreating(true)}
              >
                + Nuevo caso
              </Button>
            )}
          </section>

          <section
            aria-label="Resumen de casos"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="text-xs text-secondary">Casos</div>
              <div className="mt-1 text-2xl font-bold text-primary">{cases.length}</div>
            </div>
            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="text-xs text-secondary">Abiertos / en análisis</div>
              <div className="mt-1 text-2xl font-bold text-sky-300">
                {cases.filter((c) => c.status === "abierto" || c.status === "en_analisis").length}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="text-xs text-secondary">Elementos de prueba</div>
              <div className="mt-1 text-2xl font-bold text-primary">
                {fmtNum(cases.reduce((acc, item) => acc + (item.items ?? 0), 0))}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="text-xs text-secondary">Prioridad alta o crítica</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {cases.filter((c) => c.priority === "alta" || c.priority === "critica").length}
              </div>
            </div>
          </section>

          <section
            aria-label="Buscador global y listado de casos"
            className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[260px] flex-1">
                <IconSearch
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar en casos, notas, documentos y transcripciones…"
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-primary placeholder:text-secondary"
                />
              </div>

              <select
                aria-label="Filtrar por estado"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-primary"
              >
                <option value="">Todos los estados</option>
                {Object.entries(CASE_STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            {listQuery.isError && (
              <Alert variant="error">{getErrorMessage(listQuery.error)}</Alert>
            )}

            {showingSearch ? (
              searchQuery.isError ? (
                <Alert variant="error">
                  <strong>Error en búsqueda global:</strong>{" "}
                  {getErrorMessage(searchQuery.error)}
                </Alert>
              ) : searchHits.length === 0 ? (
                <p className="py-6 text-center text-xs text-secondary">
                  {searchQuery.isLoading ? "Buscando…" : "Sin coincidencias."}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.case_id}-${idx}`}
                      type="button"
                      onClick={() => openCase(hit.case_id)}
                      className="flex flex-col gap-1 rounded-lg border border-border/70 bg-background/50 p-3 text-left text-xs transition hover:border-sky-500"
                    >
                      <div className="font-semibold text-primary">
                        {hit.name ?? hit.case}
                        {hit.type !== "caso" && (
                          <span className="ml-1.5 font-normal text-secondary">
                            · {hit.case}
                          </span>
                        )}
                      </div>
                      {hit.snippet && (
                        <div className="text-secondary">…{hit.snippet}…</div>
                      )}
                    </button>
                  ))}
                </div>
              )
            ) : (
              <DataTableWidget
                title="Expedientes"
                data={cases}
                columns={columns}
                pageSize={10}
                rowKey={(row) => row.id}
                onRowClick={(row) => openCase(row.id)}
              />
            )}
          </section>

          {creating && (
            <CaseFormModal
              open
              busy={create.isPending}
              onClose={() => setCreating(false)}
              onSubmit={handleCreate}
            />
          )}
        </>
      )}
    </div>
  );
}
