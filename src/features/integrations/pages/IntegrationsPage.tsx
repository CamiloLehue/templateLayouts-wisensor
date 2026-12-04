import { useMemo, useState } from "react";
import { Link } from "react-router";
import { IconCamera, IconPencil, IconPlugConnected, IconPlus, IconTrash } from "@tabler/icons-react";
import { Alert, Button, ConfirmDialog, WorkflowContextBar } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate } from "@/utils/format";
import { ApiClassifySandbox } from "../components/ApiClassifySandbox";
import { ApiKeysPanel } from "../components/ApiKeysPanel";
import { NvrFormModal } from "../components/NvrFormModal";
import { NvrSnapshotsModal } from "../components/NvrSnapshotsModal";
import { useNvrActions, useNvrsAdminList } from "../hooks/useIntegrations";
import type { NvrConfig } from "../types/integrations.types";

/**
 * Admin-only Integrations workspace (`/integraciones`): Dahua NVR configuration and `/api/v1` API Keys.
 */
export default function IntegrationsPage() {
  const { isAdmin } = usePermissions();
  const nvrsQuery = useNvrsAdminList(isAdmin);
  const { testSaved, remove } = useNvrActions();

  const [editingNvr, setEditingNvr] = useState<NvrConfig | null | "new">(null);
  const [snapshotNvr, setSnapshotNvr] = useState<NvrConfig | null>(null);
  const [nvrToDelete, setNvrToDelete] = useState<NvrConfig | null>(null);
  const [sandboxApiKey, setSandboxApiKey] = useState("");

  const columns = useMemo<TableColumn<NvrConfig>[]>(
    () => [
      {
        key: "name",
        header: "Nombre",
        sortable: true,
        render: (val) => <span className="font-semibold text-primary">{String(val)}</span>,
      },
      {
        key: "host",
        header: "Equipo",
        render: (val, row) => (
          <code className="font-mono text-xs text-secondary">
            {row.scheme}://{String(val)}:{row.port}
          </code>
        ),
      },
      {
        key: "method",
        header: "Descarga",
        render: (val) => (
          <span className="font-mono text-xs uppercase text-primary">
            {val === "rtsp" ? "RTSP" : "HTTP"}
          </span>
        ),
      },
      {
        key: "metadata",
        header: "Estado",
        render: (_, row) => {
          const m = row.metadata;
          if (!m?.tested_at) {
            return (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
                Sin probar
              </span>
            );
          }
          return (
            <span className="text-xs text-secondary">
              {m.device?.deviceType || "Dahua"} · {(m.channels ?? []).length} canales ·
              desfase {m.clock_offset_s ?? 0}s · {fmtDate(m.tested_at)}
            </span>
          );
        },
      },
      {
        key: "id",
        header: "Acciones",
        render: (val, row) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testSaved.isPending}
              onClick={(e) => {
                e.stopPropagation();
                void testSaved.mutateAsync(String(val));
              }}
            >
              Probar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconCamera size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                setSnapshotNvr(row);
              }}
            >
              Cámaras
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={<IconPencil size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                setEditingNvr(row);
              }}
            >
              Editar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              aria-label={`Eliminar NVR ${row.name}`}
              disabled={remove.isPending}
              onClick={(e) => {
                e.stopPropagation();
                setNvrToDelete(row);
              }}
            >
              <IconTrash size={13} />
            </Button>
          </div>
        ),
      },
    ],
    [remove, testSaved],
  );

  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-4 p-4 lg:p-6">
        <AnalyzerSessionBridge />
        <Alert variant="warning">
          <strong>Acceso restringido:</strong> Solo los usuarios con rol administrador pueden gestionar NVRs Dahua y llaves API externas.
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <WorkflowContextBar
        title="Flujo de categorización API"
        currentStep="integrations"
        nextStep={{ label: "Revisar modelo activo", to: "/modelo-ml" }}
      />

      <section
        aria-label="Cabecera de Integraciones"
        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center"
      >
        <div className="flex items-start gap-2.5">
          <IconPlugConnected size={20} className="mt-0.5 text-sky-400" />
          <div>
            <h1 className="text-xl font-bold text-primary">Integraciones</h1>
            <p className="mt-0.5 text-xs text-secondary">
              Configuración de grabadores NVR Dahua para rescate de video y llaves API para integraciones externas (`/api/v1`).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/salida-tracks"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-primary transition-colors hover:border-sky-500/60"
          >
            Abrir flujo visual en Salidas API →
          </Link>
          <Button
            type="button"
            size="sm"
            variant="solid"
            leftIcon={<IconPlus size={15} />}
            onClick={() => setEditingNvr("new")}
          >
            + NVR
          </Button>
        </div>
      </section>

      {nvrsQuery.isError && (
        <Alert variant="error">
          <strong>Error cargando NVRs:</strong> {getErrorMessage(nvrsQuery.error)}
        </Alert>
      )}

      <section aria-label="Listado de NVR Dahua">
        <DataTableWidget
          title="NVR Dahua configurados"
          subtitle="Luego vincula cada NVR y sus canales por zona dentro de Sitios y capas."
          data={nvrsQuery.data ?? []}
          columns={columns}
          pageSize={8}
          rowKey={(row) => row.id}
        />
      </section>

      <ApiKeysPanel
        onKeyCreated={(created) => setSandboxApiKey(created.key)}
      />

      <ApiClassifySandbox
        apiKey={sandboxApiKey}
        onApiKeyChange={setSandboxApiKey}
      />

      <ConfirmDialog
        open={Boolean(nvrToDelete)}
        title="Eliminar grabador NVR"
        description={`¿Eliminar el NVR "${nvrToDelete?.name ?? ""}"? Los sitios vinculados dejarán de rescatar evidencia de este equipo.`}
        confirmLabel="Sí, eliminar"
        variant="danger"
        isConfirming={remove.isPending}
        onCancel={() => setNvrToDelete(null)}
        onConfirm={() => {
          if (!nvrToDelete) return;
          const targetId = nvrToDelete.id;
          void (async () => {
            try {
              await remove.mutateAsync(targetId);
              setNvrToDelete(null);
            } catch {
              // Error toast handled by hook onError
            }
          })();
        }}
      />

      {editingNvr && (
        <NvrFormModal
          open
          initial={editingNvr === "new" ? null : editingNvr}
          onClose={() => setEditingNvr(null)}
          onSaved={() => {
            setEditingNvr(null);
            void nvrsQuery.refetch();
          }}
        />
      )}

      {snapshotNvr && (
        <NvrSnapshotsModal
          nvr={snapshotNvr}
          onClose={() => setSnapshotNvr(null)}
        />
      )}
    </div>
  );
}
