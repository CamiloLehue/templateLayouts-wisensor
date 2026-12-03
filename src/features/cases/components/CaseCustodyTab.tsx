import { useMemo } from "react";
import { IconShieldCheck } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate } from "@/utils/format";
import { useCaseCustody } from "../hooks/useCases";
import { CASE_ACTION_NAMES } from "../libs/caseFormat";
import type { CustodyLogEntry, CustodyVerifyResult } from "../types/cases.types";

interface CaseCustodyTabProps {
  caseId: string;
  canMutate: boolean;
  verifyResult?: CustodyVerifyResult | null;
  verifying?: boolean;
  onVerify: () => Promise<unknown>;
}

/** Cryptographic audit chain (`SHA-256(prev + entry)`) + verification trigger. */
export function CaseCustodyTab({
  caseId,
  canMutate,
  verifyResult,
  verifying = false,
  onVerify,
}: CaseCustodyTabProps) {
  const custodyQuery = useCaseCustody(caseId, true);
  const ok =
    verifyResult &&
    verifyResult.chain_ok &&
    verifyResult.files_bad.length === 0;

  const columns = useMemo<TableColumn<CustodyLogEntry>[]>(
    () => [
      {
        key: "seq",
        header: "#",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{String(val)}</span>,
      },
      {
        key: "at",
        header: "Fecha",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtDate(Number(val))}</span>,
      },
      {
        key: "action",
        header: "Acción",
        sortable: true,
        render: (val) => (
          <span className="font-medium text-primary">
            {CASE_ACTION_NAMES[String(val)] ?? String(val)}
          </span>
        ),
      },
      {
        key: "actor",
        header: "Usuario",
        sortable: true,
      },
      {
        key: "ip",
        header: "IP",
        render: (val) => (
          <span className="font-mono text-xs">{val ? String(val) : "—"}</span>
        ),
      },
      {
        key: "hash",
        header: "Hash SHA-256",
        render: (val) => (
          <code className="font-mono text-[11px] text-secondary" title={String(val)}>
            {String(val).slice(0, 12)}…
          </code>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-primary">
              Integridad de cadena de custodia
            </h2>
            <p className="text-xs text-secondary">
              Cada registro encadena SHA-256(hash anterior + evento); verifica archivos e historial ante alteraciones.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={!canMutate}
            isLoading={verifying}
            leftIcon={<IconShieldCheck size={15} />}
            onClick={() => void onVerify()}
          >
            Verificar ahora
          </Button>
        </div>

        {verifyResult && (
          <div
            className={`mt-3 rounded-lg border p-3 text-xs ${
              ok
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/40 bg-rose-500/10 text-rose-200"
            }`}
          >
            <div className="text-sm font-bold">
              {ok ? "ÍNTEGRO" : "ALTERACIÓN DETECTADA"}
            </div>
            <div className="mt-1">
              Cadena:{" "}
              {verifyResult.chain_ok
                ? `${verifyResult.entries} registros válidos`
                : `rota en registro #${verifyResult.broken_at}`}{" "}
              · Archivos: {verifyResult.files_ok}/{verifyResult.files} con hash coincidente
            </div>
            {verifyResult.files_bad.map((file) => (
              <div key={file.id} className="mt-1 text-rose-300">
                {file.name}: {file.missing ? "archivo ausente" : "hash distinto"}
              </div>
            ))}
            <div className="mt-1 font-mono text-[11px] opacity-80">
              Sello: {verifyResult.seal} · {fmtDate(verifyResult.checked_at)}
            </div>
          </div>
        )}
      </div>

      {custodyQuery.isError && (
        <Alert variant="error">
          <strong>Error cargando cadena de custodia:</strong>{" "}
          {getErrorMessage(custodyQuery.error)}
        </Alert>
      )}

      <DataTableWidget
        title="Registro inmutable de custodia"
        data={custodyQuery.data ?? []}
        columns={columns}
        pageSize={15}
        rowKey={(row) => row.seq}
      />
    </div>
  );
}
