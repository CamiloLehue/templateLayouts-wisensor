import { useMemo, useState } from "react";
import { IconCopy, IconKey, IconTrash } from "@tabler/icons-react";
import { Button, ConfirmDialog } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { usePermissions } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { fmtDate } from "@/utils/format";
import { useApiKeyActions, useApiKeysList } from "../hooks/useIntegrations";
import type { ApiKeySummary, CreatedApiKeyResponse } from "../types/integrations.types";

export interface ApiKeysPanelProps {
  onKeyCreated?: (created: CreatedApiKeyResponse) => void;
}

/** Admin-only `/v1` API key generator, scope selector, and revocation panel. */
export function ApiKeysPanel({ onKeyCreated }: ApiKeysPanelProps) {
  const { canMutate } = usePermissions();
  const toast = useToast();
  const keysQuery = useApiKeysList(true);
  const { create, revoke, remove } = useApiKeyActions();

  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [freshKey, setFreshKey] = useState<CreatedApiKeyResponse | null>(null);
  const [pendingAction, setPendingAction] = useState<
    | { type: "revoke"; row: ApiKeySummary }
    | { type: "delete"; row: ApiKeySummary }
    | null
  >(null);

  const scopeMap = keysQuery.data?.scopes ?? {};
  const keys = keysQuery.data?.keys ?? [];
  const baseV1Url =
    typeof window !== "undefined" ? `${window.location.origin}/api/v1` : "/api/v1";

  const toggleScope = (scope: string) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    const created = await create.mutateAsync({ name: name.trim(), scopes });
    setFreshKey(created);
    onKeyCreated?.(created);
    setName("");
  };

  const handleCopy = async () => {
    if (!freshKey?.key) return;
    try {
      await navigator.clipboard?.writeText(freshKey.key);
      toast.success("Llave copiada al portapapeles");
    } catch {
      toast.error("No se pudo copiar la llave al portapapeles.");
    }
  };

  const columns = useMemo<TableColumn<ApiKeySummary>[]>(
    () => [
      {
        key: "name",
        header: "Nombre",
        sortable: true,
        render: (val) => <span className="font-medium text-primary">{String(val)}</span>,
      },
      {
        key: "prefix",
        header: "Prefijo",
        render: (val) => <code className="font-mono text-xs">{String(val)}…</code>,
      },
      {
        key: "scopes",
        header: "Permisos",
        render: (val) => (
          <span className="text-xs text-secondary">
            {((val as string[]) ?? []).join(", ")}
          </span>
        ),
      },
      {
        key: "created_at",
        header: "Creada",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtDate(val as number)}</span>,
      },
      {
        key: "last_used_at",
        header: "Último uso",
        render: (val) => <span className="font-mono text-xs">{fmtDate(val as number)}</span>,
      },
      {
        key: "revoked",
        header: "Estado",
        render: (val) => (
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              val
                ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {val ? "Revocada" : "Activa"}
          </span>
        ),
      },
      {
        key: "id",
        header: "Acciones",
        render: (_val, row) => (
          <div className="flex items-center gap-1.5">
            {!row.revoked && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={revoke.isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingAction({ type: "revoke", row });
                }}
              >
                Revocar
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="danger"
              aria-label={`Eliminar llave ${row.name}`}
              disabled={remove.isPending}
              onClick={(e) => {
                e.stopPropagation();
                setPendingAction({ type: "delete", row });
              }}
            >
              <IconTrash size={13} />
            </Button>
          </div>
        ),
      },
    ],
    [remove, revoke],
  );

  return (
    <section
      aria-label="Llaves de API para integraciones externas"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex items-center gap-2">
        <IconKey size={17} className="text-sky-400" />
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Llaves de API (`/api/v1`)
          </h2>
          <p className="text-xs text-secondary">
            Base: <code className="font-mono">{baseV1Url}</code> · encabezado{" "}
            <code className="font-mono">X-API-Key: wsa_…</code>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/70 bg-background/50 p-3 text-xs">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre de la integración"
          className="h-9 min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 text-primary"
        />

        <div className="flex flex-wrap items-center gap-3">
          {Object.entries(scopeMap).map(([key, desc]) => (
            <label
              key={key}
              title={desc}
              className="flex cursor-pointer items-center gap-1.5 text-primary"
            >
              <input
                type="checkbox"
                checked={scopes.includes(key)}
                onChange={() => toggleScope(key)}
              />
              <span>{key}</span>
            </label>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          variant="solid"
          disabled={!name.trim()}
          isLoading={create.isPending}
          onClick={() => void handleCreate()}
        >
          Crear llave
        </Button>
      </div>

      {freshKey && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <div className="font-semibold">
            Copia esta llave ahora; no se volverá a mostrar:
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <code className="break-all font-mono text-primary">
              {freshKey.key}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconCopy size={13} />}
              onClick={() => void handleCopy()}
            >
              Copiar
            </Button>
          </div>
        </div>
      )}

      <DataTableWidget
        title="Llaves registradas"
        data={keys}
        columns={columns}
        pageSize={8}
        rowKey={(row) => row.id}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === "revoke"
            ? "Revocar llave de API"
            : "Eliminar llave de API"
        }
        description={
          pendingAction?.type === "revoke"
            ? `¿Revocar "${pendingAction.row.name}"? Los sistemas que usen esta credencial dejarán de autenticarse en /api/v1.`
            : `¿Eliminar permanentemente "${pendingAction?.row.name ?? ""}"? Esta acción no se puede deshacer.`
        }
        confirmLabel={
          pendingAction?.type === "revoke" ? "Sí, revocar" : "Sí, eliminar"
        }
        variant="danger"
        isConfirming={revoke.isPending || remove.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (!pendingAction || !canMutate) return;
          const target = pendingAction;
          void (async () => {
            try {
              if (target.type === "revoke") {
                await revoke.mutateAsync(target.row.id);
              } else {
                await remove.mutateAsync(target.row.id);
              }
              setPendingAction(null);
            } catch {
              // Toast already handled by hook onError; keep dialog open so operator can retry
            }
          })();
        }}
      />
    </section>
  );
}
