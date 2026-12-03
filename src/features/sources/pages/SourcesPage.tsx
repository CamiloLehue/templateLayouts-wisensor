import { useState } from "react";
import { IconDatabase, IconPlug, IconCompass, IconPlayerTrackNext, IconLayoutDashboard } from "@tabler/icons-react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { ConnectionsTab } from "../components/ConnectionsTab";
import { ExplorerTab } from "../components/ExplorerTab";
import { JobFormModal } from "../components/JobFormModal";
import { JobsTab } from "../components/JobsTab";
import { LiveRepoTab } from "../components/LiveRepoTab";
import { RepoStatusPill } from "../components/RepoStatusPill";
import { SourcesOverviewTab } from "../components/SourcesOverviewTab";
import {
  useConnections,
  useDatasetsSummary,
  useEngines,
  useJobsList,
} from "../hooks/useSources";
import type { JobPreset } from "../types/sources.types";

type SourcesTab = "repo" | "connections" | "explorer" | "jobs" | "overview";

const TABS: Array<{ id: SourcesTab; label: string; icon: typeof IconDatabase }> = [
  { id: "repo", label: "Repositorio en vivo", icon: IconDatabase },
  { id: "connections", label: "Conexiones y perfiles", icon: IconPlug },
  { id: "explorer", label: "Explorador", icon: IconCompass },
  { id: "jobs", label: "Jobs (Clonar · Migrar)", icon: IconPlayerTrackNext },
  { id: "overview", label: "Resumen fuentes", icon: IconLayoutDashboard },
];

function normalizeTab(raw: string | null): SourcesTab {
  if (
    raw === "connections" ||
    raw === "explorer" ||
    raw === "jobs" ||
    raw === "overview" ||
    raw === "repo"
  ) {
    return raw;
  }
  return "repo";
}

/**
 * Unified data sources & live replication hub (`/repositorio`):
 * `/repo` live sync + coverage, connection manager, live schema/SQL explorer, transfer jobs, and overview.
 */
export default function SourcesPage() {
  const { isAdmin, canMutate } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const tab = normalizeTab(searchParams.get("tab"));
  const exploreConnId = searchParams.get("conn") ?? "";
  const [jobPreset, setJobPreset] = useState<JobPreset | null>(null);

  const enginesQuery = useEngines();
  const connectionsQuery = useConnections();
  const jobsQuery = useJobsList();
  const datasetsQuery = useDatasetsSummary();

  const setActiveTab = (next: SourcesTab, connId?: string) => {
    const sp = new URLSearchParams(searchParams);
    sp.set("tab", next);
    if (connId) {
      sp.set("conn", connId);
    }
    setSearchParams(sp, { replace: true });
  };

  const connections = connectionsQuery.data ?? [];
  const engines = enginesQuery.data ?? {};
  const jobs = jobsQuery.data ?? [];
  const datasets = datasetsQuery.data ?? [];

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">
            Fuentes, conexiones y repositorio en vivo
          </h1>
          <p className="text-xs text-secondary">
            Administra conexiones SQL/MongoDB, explora esquemas en vivo, ejecuta traspasos y supervisa la réplica continua (`/repo`).
          </p>
        </div>
        <RepoStatusPill />
      </header>

      <nav className="flex flex-wrap gap-1.5" aria-label="Secciones de fuentes">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={active ? "solid" : "outline"}
              leftIcon={<Icon size={14} />}
              onClick={() => setActiveTab(item.id)}
            >
              {item.label}
            </Button>
          );
        })}
      </nav>

      {tab === "repo" && (
        <LiveRepoTab connections={connections} isAdmin={isAdmin} />
      )}

      {tab === "connections" && (
        <ConnectionsTab
          connections={connections}
          engines={engines}
          canMutate={canMutate}
          onExplore={(connId) => setActiveTab("explorer", connId)}
        />
      )}

      {tab === "explorer" && (
        <ExplorerTab
          connections={connections}
          selectedConnectionId={exploreConnId}
          canMutate={canMutate}
          onSelectConnection={(connId) => {
            const sp = new URLSearchParams(searchParams);
            if (connId) sp.set("conn", connId);
            else sp.delete("conn");
            setSearchParams(sp, { replace: true });
          }}
          onLaunchJob={(preset) => setJobPreset(preset)}
          onOpenConnections={() => setActiveTab("connections")}
        />
      )}

      {tab === "jobs" && (
        <JobsTab
          jobs={jobs}
          isLoading={jobsQuery.isLoading}
          error={jobsQuery.error}
          canMutate={canMutate}
          onNewJob={() => setJobPreset({})}
        />
      )}

      {tab === "overview" && (
        <SourcesOverviewTab
          connections={connections}
          jobs={jobs}
          datasets={datasets}
          onSwitchTab={(t) => setActiveTab(t)}
        />
      )}

      {jobPreset !== null && (
        <JobFormModal
          open
          preset={jobPreset}
          connections={connections}
          onClose={() => setJobPreset(null)}
          onCreated={() => {
            setJobPreset(null);
            setActiveTab("jobs");
          }}
        />
      )}
    </div>
  );
}
