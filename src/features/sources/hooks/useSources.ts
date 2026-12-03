import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { REPO_COVERAGE_QUERY_KEY } from "@/features/home";
import { ZONES_QUERY_KEY } from "@/features/zones";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  CONNECTIONS_QUERY_KEY,
  ENGINES_QUERY_KEY,
  JOBS_QUERY_KEY,
  REPO_STATUS_QUERY_KEY,
  WORKSPACE_DATASETS_SUMMARY_KEY,
  ZONESYNC_QUERY_KEY,
  sourcesService,
} from "../services/sources.service";
import type { ConnectionPayload, RepoConfig } from "../types/sources.types";

export function useEngines() {
  return useQuery({
    queryKey: ENGINES_QUERY_KEY,
    queryFn: ({ signal }) => sourcesService.getEngines(signal),
    staleTime: 300_000,
  });
}

export function useConnections() {
  return useQuery({
    queryKey: CONNECTIONS_QUERY_KEY,
    queryFn: ({ signal }) => sourcesService.listConnections(signal),
  });
}

export function useConnectionActions() {
  const qc = useQueryClient();
  const toast = useToast();

  const save = useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: ConnectionPayload }) =>
      id
        ? sourcesService.updateConnection(id, payload)
        : sourcesService.createConnection(payload),
    onSuccess: () => {
      toast.success("Conexión guardada");
      return qc.invalidateQueries({ queryKey: CONNECTIONS_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo guardar la conexión")),
  });

  const duplicate = useMutation({
    mutationFn: (id: string) => sourcesService.duplicateConnection(id),
    onSuccess: () => {
      toast.success("Conexión duplicada");
      return qc.invalidateQueries({ queryKey: CONNECTIONS_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo duplicar la conexión")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => sourcesService.deleteConnection(id),
    onSuccess: () => {
      toast.success("Conexión eliminada");
      return qc.invalidateQueries({ queryKey: CONNECTIONS_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo eliminar la conexión")),
  });

  return { save, duplicate, remove };
}

export function useJobsList() {
  return useQuery({
    queryKey: JOBS_QUERY_KEY,
    queryFn: ({ signal }) => sourcesService.listJobs(signal),
    refetchInterval: (query) => {
      const running = (query.state.data ?? []).some(
        (j) => j.status === "running" || j.status === "queued",
      );
      return running ? 1_500 : 12_000;
    },
  });
}

export function useJobActions() {
  const qc = useQueryClient();
  const toast = useToast();

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: JOBS_QUERY_KEY });
    await qc.invalidateQueries({ queryKey: WORKSPACE_DATASETS_SUMMARY_KEY });
  };

  const create = useMutation({
    mutationFn: sourcesService.createJob,
    onSuccess: async () => {
      toast.success("Job creado");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo crear el job")),
  });

  const run = useMutation({
    mutationFn: (id: string) => sourcesService.runJob(id),
    onSuccess: async () => {
      toast.info("Job en ejecución");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo ejecutar el job")),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => sourcesService.cancelJob(id),
    onSuccess: async () => {
      toast.info("Job detenido");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo detener el job")),
  });

  const resetState = useMutation({
    mutationFn: (id: string) => sourcesService.resetJobState(id),
    onSuccess: async () => {
      toast.success("Marcas de agua reiniciadas");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudieron reiniciar marcas")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => sourcesService.deleteJob(id),
    onSuccess: async () => {
      toast.success("Job eliminado");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo eliminar el job")),
  });

  return { create, run, cancel, resetState, remove };
}

export function useRepoStatus(options?: { poll?: boolean; enabled?: boolean }) {
  const usePoll = options?.poll ?? false;
  return useQuery({
    queryKey: REPO_STATUS_QUERY_KEY,
    enabled: options?.enabled ?? true,
    queryFn: ({ signal }) =>
      usePoll
        ? sourcesService.pollRepoStatus(signal)
        : sourcesService.getRepoStatus(signal),
    refetchInterval: (query) => {
      const running = Boolean(query.state.data?.state?.running || query.state.data?.import?.running);
      return running ? 3_000 : usePoll ? 15_000 : 5_000;
    },
    retry: false,
  });
}

export function useRepoActions() {
  const qc = useQueryClient();
  const toast = useToast();

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: REPO_STATUS_QUERY_KEY });
    await qc.invalidateQueries({ queryKey: REPO_COVERAGE_QUERY_KEY });
  };

  const saveConfig = useMutation({
    mutationFn: (cfg: Partial<RepoConfig>) => sourcesService.saveRepoConfig(cfg),
    onSuccess: async () => {
      toast.success("Configuración del repositorio guardada");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo guardar configuración")),
  });

  const runCycle = useMutation({
    mutationFn: () => sourcesService.runRepoCycle(),
    onSuccess: async (res) => {
      if (res.started) {
        toast.info("Sincronización de réplica iniciada");
      } else {
        toast.info(res.reason || "Ya existe un ciclo en curso");
      }
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo iniciar ciclo /repo/run")),
  });

  const importRange = useMutation({
    mutationFn: sourcesService.importRepoRange,
    onSuccess: async () => {
      toast.success("Importación histórica iniciada");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo iniciar la importación")),
  });

  const unpin = useMutation({
    mutationFn: (pinId: string) => sourcesService.unpinRepoRange(pinId),
    onSuccess: async () => {
      toast.success("Rango preservado liberado");
      await invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo liberar el rango")),
  });

  const runZoneSync = useMutation({
    mutationFn: () => sourcesService.runZoneSync(false),
    onSuccess: async () => {
      toast.success("Zonas sincronizadas");
      await qc.invalidateQueries({ queryKey: ZONESYNC_QUERY_KEY });
      await qc.invalidateQueries({ queryKey: ZONES_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err, "Error sincronizando zonas")),
  });

  return { saveConfig, runCycle, importRange, unpin, runZoneSync };
}

export function useZoneSync() {
  return useQuery({
    queryKey: ZONESYNC_QUERY_KEY,
    queryFn: ({ signal }) => sourcesService.getZoneSyncStatus(signal),
  });
}

export function useDatasetsSummary() {
  return useQuery({
    queryKey: WORKSPACE_DATASETS_SUMMARY_KEY,
    queryFn: ({ signal }) => sourcesService.listDatasetsSummary(signal),
  });
}
