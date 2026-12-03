import type { ConnectionTestResult } from "../types/sources.types";

const SCOPE_STYLES: Record<string, { label: string; cls: string }> = {
  local: {
    label: "local",
    cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  private: {
    label: "IP privada",
    cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  },
  public: {
    label: "IP pública",
    cls: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  unresolved: {
    label: "sin resolver",
    cls: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
};

export function NetworkScopeBadge({ scope }: { scope?: string }) {
  if (!scope) return null;
  const info = SCOPE_STYLES[scope] ?? {
    label: scope,
    cls: "border-border bg-foreground text-secondary",
  };
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${info.cls}`}>
      {info.label}
    </span>
  );
}

/** Diagnostic readout for `POST /connections/test` and `POST /connections/{id}/test`. */
export function TestResultPanel({ result }: { result: ConnectionTestResult | null }) {
  if (!result) return null;

  return (
    <div className="rounded-lg border border-border bg-background/80 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded-full border px-2 py-0.5 font-medium ${
            result.ok
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
          }`}
        >
          {result.ok ? "Conexión OK" : "Falló"}
        </span>
        {result.network?.scope && <NetworkScopeBadge scope={result.network.scope} />}
        {result.network?.via === "ssh" && (
          <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-cyan-700 dark:text-cyan-300">
            vía túnel SSH
          </span>
        )}
        {result.network?.latency_ms != null && (
          <span className="rounded-full border border-border bg-foreground px-2 py-0.5 font-mono text-secondary">
            TCP {result.network.latency_ms} ms
          </span>
        )}
        {result.query_ms != null && (
          <span className="rounded-full border border-border bg-foreground px-2 py-0.5 font-mono text-secondary">
            consulta {result.query_ms} ms
          </span>
        )}
      </div>

      {result.version && <p className="mt-1.5 font-medium text-primary">{result.version}</p>}
      {result.network?.detail && <p className="mt-0.5 text-secondary">{result.network.detail}</p>}
      {result.ssh && (
        <p className="mt-0.5 text-secondary">
          SSH: {result.ssh.detail} ·{" "}
          {result.ssh.reachable ? `alcanzable (${result.ssh.latency_ms} ms)` : result.ssh.error}
        </p>
      )}
      {result.namespaces && result.namespaces.length > 0 && (
        <p className="mt-1 text-secondary">
          Espacios: {result.namespaces.slice(0, 20).join(", ")}
        </p>
      )}
      {result.error && (
        <p className="mt-1.5 font-mono text-rose-600 dark:text-rose-400">{result.error}</p>
      )}
    </div>
  );
}
