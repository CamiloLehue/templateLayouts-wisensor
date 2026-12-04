import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/libs/sonner";
import { ML_MODELS_QUERY_KEY, mlModelService } from "@/features/classification";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  HOME_OVERVIEW_QUERY_KEY,
  REPO_COVERAGE_QUERY_KEY,
  homeService,
  readCachedOverview,
  writeCachedOverview,
} from "../services/home.service";

/** Poll operational home summary every 15s using localStorage warm cache. */
export function useHomeOverview() {
  return useQuery({
    queryKey: HOME_OVERVIEW_QUERY_KEY,
    initialData: () => readCachedOverview(),
    queryFn: async ({ signal }) => {
      const data = await homeService.pollOverview(signal);
      writeCachedOverview(data);
      return data;
    },
    refetchInterval: 15_000,
    gcTime: 2 * 60_000,
    structuralSharing: false,
  });
}

/** Poll replica coverage status with adaptive interval when audit/import runs. */
export function useRepoCoverage() {
  return useQuery({
    queryKey: REPO_COVERAGE_QUERY_KEY,
    queryFn: ({ signal }) => homeService.getCoverage(false, signal),
    refetchInterval: (query) => {
      const data = query.state.data;
      const busy = Boolean(data?.import?.running || data?.audit?.running);
      return busy ? 8_000 : 60_000;
    },
    gcTime: 2 * 60_000,
    structuralSharing: false,
    retry: false,
  });
}

/** Admin actions for verifying, completing, or canceling source replication history. */
export function useCoverageActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const audit = useMutation({
    mutationFn: () => homeService.triggerCoverageAudit(),
    onSuccess: () => {
      toast.success("Verificación con la fuente iniciada");
      return queryClient.invalidateQueries({
        queryKey: REPO_COVERAGE_QUERY_KEY,
      });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo verificar con la fuente"));
    },
  });

  const complete = useMutation({
    mutationFn: () => homeService.triggerCoverageComplete(),
    onSuccess: () => {
      toast.success("Importación de historia iniciada");
      return queryClient.invalidateQueries({
        queryKey: REPO_COVERAGE_QUERY_KEY,
      });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo completar la historia"));
    },
  });

  const cancel = useMutation({
    mutationFn: () => homeService.cancelImport(),
    onSuccess: () => {
      toast.info("Cancelando importación…");
      return queryClient.invalidateQueries({
        queryKey: REPO_COVERAGE_QUERY_KEY,
      });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo cancelar la importación"));
    },
  });

  return { audit, complete, cancel };
}

/** Read trained/active ML classifier models safely when analyzer session is active. */
export function useMlModelsHealth(enabled: boolean) {
  return useQuery({
    queryKey: ML_MODELS_QUERY_KEY,
    queryFn: ({ signal }) => mlModelService.listModels(signal),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}
