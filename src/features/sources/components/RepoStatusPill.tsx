import { useQuery } from "@tanstack/react-query";
import { IconAlertTriangle, IconDatabase, IconRefresh } from "@tabler/icons-react";
import { Link, useInRouterContext } from "react-router";
import { fmtDur } from "@/utils/format";
import { REPO_STATUS_QUERY_KEY, sourcesService } from "../services/sources.service";

export interface RepoStatusPillProps {
  enabled?: boolean;
  className?: string;
}

/**
 * Compact `/repo` replication status pill for editable page headers and layout docks.
 * Renders cleanly with or without a surrounding React Router context.
 */
export function RepoStatusPill({ enabled = true, className = "" }: RepoStatusPillProps) {
  const inRouter = useInRouterContext();
  const repoQuery = useQuery({
    queryKey: REPO_STATUS_QUERY_KEY,
    enabled,
    queryFn: ({ signal }) => sourcesService.pollRepoStatus(signal),
    refetchInterval: (query) => {
      const running = Boolean(
        query.state.data?.state?.running || query.state.data?.import?.running,
      );
      return running ? 3_000 : 15_000;
    },
    retry: false,
  });
  const data = repoQuery.data;

  if (!data || typeof data !== "object" || Array.isArray(data) || !data.config) {
    return null;
  }

  const running = Boolean(data.state?.running);
  const active = Boolean(data.config.enabled);
  const hasError = Boolean(data.state?.last_error);

  const label = hasError
    ? "Réplica con error"
    : running
      ? `Sincronizando${data.state?.phase ? ` (${data.state.phase})` : ""}`
      : active
        ? `Réplica activa${data.lag_s != null ? ` · ${fmtDur(data.lag_s)}` : ""}`
        : "Réplica detenida";

  const tone = hasError
    ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
    : running
      ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
      : active
        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
        : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";

  const content = (
    <>
      {hasError ? (
        <IconAlertTriangle size={13} />
      ) : running ? (
        <IconRefresh size={13} className="animate-spin" />
      ) : (
        <IconDatabase size={13} />
      )}
      <span>{label}</span>
    </>
  );

  if (!inRouter) {
    return (
      <a
        href="/repositorio"
        title={data.state?.last_error || "Abrir monitor de Repositorio en vivo"}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-xs backdrop-blur-sm transition hover:opacity-90 ${tone} ${className}`}
      >
        {content}
      </a>
    );
  }

  return (
    <Link
      to="/repositorio"
      title={data.state?.last_error || "Abrir monitor de Repositorio en vivo"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-xs backdrop-blur-sm transition hover:opacity-90 ${tone} ${className}`}
    >
      {content}
    </Link>
  );
}
