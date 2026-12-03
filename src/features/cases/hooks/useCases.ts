import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  CASES_LIST_QUERY_KEY,
  caseCustodyKey,
  caseDetailKey,
  caseTimelineKey,
  casesService,
} from "../services/cases.service";
import type { CaseInput } from "../types/cases.types";

/** Queries the list of forensic cases (`/cases`). */
export function useCasesList(status?: string) {
  return useQuery({
    queryKey: [...CASES_LIST_QUERY_KEY, status ?? "all"],
    queryFn: ({ signal }) => casesService.list({ status }, signal),
    staleTime: 20_000,
  });
}

/** Full-text global search across cases, notes, documents, and transcripts (`/search`). */
export function useCaseSearch(q: string) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: ["cases", "search", trimmed],
    enabled: trimmed.length >= 2,
    queryFn: ({ signal }) => casesService.search(trimmed, signal),
    staleTime: 10_000,
  });
}

/** Queries full case detail (`/cases/{cid}`), polling every 4s while YOLO runs on items. */
export function useCaseDetail(cid: string | null) {
  return useQuery({
    queryKey: caseDetailKey(cid ?? ""),
    enabled: Boolean(cid),
    queryFn: ({ signal }) => casesService.getDetail(cid as string, signal),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some(
        (item) =>
          item.analysis?.status === "queued" || item.analysis?.status === "running",
      )
        ? 4_000
        : false;
    },
    staleTime: 15_000,
  });
}

/** Queries multi-lane case timeline (`/cases/{cid}/timeline`). */
export function useCaseTimeline(cid: string, enabled: boolean) {
  return useQuery({
    queryKey: caseTimelineKey(cid),
    enabled,
    queryFn: ({ signal }) => casesService.getTimeline(cid, signal),
    staleTime: 30_000,
  });
}

/** Queries cryptographic chain of custody entries (`/cases/{cid}/custody`). */
export function useCaseCustody(cid: string, enabled: boolean) {
  return useQuery({
    queryKey: caseCustodyKey(cid),
    enabled,
    queryFn: ({ signal }) => casesService.getCustody(cid, signal),
    staleTime: 15_000,
  });
}

/** List-level mutations (create/delete case). */
export function useCaseListActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const create = useMutation({
    mutationFn: (payload: CaseInput) => casesService.create(payload),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: CASES_LIST_QUERY_KEY });
      toast.success(`Caso ${created.code} creado`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo crear el caso."));
    },
  });

  const remove = useMutation({
    mutationFn: (cid: string) => casesService.deleteCase(cid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CASES_LIST_QUERY_KEY });
      toast.success("Caso eliminado");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo eliminar el caso."));
    },
  });

  return { create, remove };
}

/** Case-detail mutations with awaited cache invalidations across list, detail, timeline, and custody. */
export function useCaseDetailActions(cid: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateAllForCase = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: CASES_LIST_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: caseDetailKey(cid) }),
      queryClient.invalidateQueries({ queryKey: caseTimelineKey(cid) }),
      queryClient.invalidateQueries({ queryKey: caseCustodyKey(cid) }),
    ]);

  const update = useMutation({
    mutationFn: (payload: Partial<CaseInput>) => casesService.update(cid, payload),
    onSuccess: async () => {
      await invalidateAllForCase();
      toast.success("Caso actualizado");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo actualizar el caso."));
    },
  });

  const addNote = useMutation({
    mutationFn: (payload: { text: string; event_ts?: number | null }) =>
      casesService.addNote(cid, payload),
    onSuccess: async () => {
      await invalidateAllForCase();
      toast.success("Nota registrada en la custodia");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo guardar la nota."));
    },
  });

  const addTracks = useMutation({
    mutationFn: (trackKeys: string[]) => casesService.addTracks(cid, trackKeys),
    onSuccess: async () => {
      await invalidateAllForCase();
      toast.success("Tracks agregados al caso con videos NVR");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudieron agregar los tracks."));
    },
  });

  const updateItem = useMutation({
    mutationFn: ({
      itemId,
      notes,
      event_ts,
    }: {
      itemId: string;
      notes?: string;
      event_ts?: number | null;
    }) => casesService.updateItem(cid, itemId, { notes, event_ts }),
    onSuccess: async () => {
      await invalidateAllForCase();
      toast.success("Anotación registrada en custodia");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo guardar la anotación."));
    },
  });

  const removeItem = useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      casesService.removeItem(cid, itemId, reason),
    onSuccess: async () => {
      await invalidateAllForCase();
      toast.success("Elemento retirado del caso");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo retirar el elemento."));
    },
  });

  const verify = useMutation({
    mutationFn: () => casesService.verifyCase(cid),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: caseCustodyKey(cid) }),
        queryClient.invalidateQueries({ queryKey: caseDetailKey(cid) }),
      ]);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo verificar la custodia."));
    },
  });

  return {
    update,
    addNote,
    addTracks,
    updateItem,
    removeItem,
    verify,
    invalidateAllForCase,
  };
}
