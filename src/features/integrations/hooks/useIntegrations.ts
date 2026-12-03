import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NVRS_QUERY_KEY } from "@/features/sites";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  INTEGRATIONS_APIKEYS_QUERY_KEY,
  INTEGRATIONS_NVRS_QUERY_KEY,
  integrationsService,
} from "../services/integrations.service";
import type { NvrInput } from "../types/integrations.types";

/** Queries configured Dahua NVRs (`/nvrs`), enabled only for admin roles. */
export function useNvrsAdminList(enabled: boolean) {
  return useQuery({
    queryKey: INTEGRATIONS_NVRS_QUERY_KEY,
    enabled,
    queryFn: ({ signal }) => integrationsService.listNvrs(signal),
    staleTime: 20_000,
  });
}

/** Queries `/v1` API keys (`/apikeys`), enabled only for admin roles. */
export function useApiKeysList(enabled: boolean) {
  return useQuery({
    queryKey: INTEGRATIONS_APIKEYS_QUERY_KEY,
    enabled,
    queryFn: ({ signal }) => integrationsService.listApiKeys(signal),
    staleTime: 20_000,
  });
}

/** Admin NVR CRUD and connectivity test mutations. */
export function useNvrActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateNvrs = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: INTEGRATIONS_NVRS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: NVRS_QUERY_KEY }),
    ]);

  const create = useMutation({
    mutationFn: (payload: NvrInput) => integrationsService.createNvr(payload),
    onSuccess: async () => {
      await invalidateNvrs();
      toast.success("NVR guardado");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo guardar el NVR."));
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<NvrInput> }) =>
      integrationsService.updateNvr(id, payload),
    onSuccess: async () => {
      await invalidateNvrs();
      toast.success("NVR actualizado");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo actualizar el NVR."));
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => integrationsService.deleteNvr(id),
    onSuccess: async () => {
      await invalidateNvrs();
      toast.success("NVR eliminado");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo eliminar el NVR."));
    },
  });

  const testSaved = useMutation({
    mutationFn: (id: string) => integrationsService.testNvr(id),
    onSuccess: async (res) => {
      await invalidateNvrs();
      if (res.ok) {
        toast.success(
          `Conectado (${res.ms ?? 0} ms, ${(res.channels ?? []).length} canales)`,
        );
      } else {
        toast.error(res.error || "No se pudo conectar con el NVR.");
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Error al probar conexión con el NVR."));
    },
  });

  const testPayload = useMutation({
    mutationFn: (payload: NvrInput) => integrationsService.testNvrPayload(payload),
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo probar la configuración NVR."));
    },
  });

  return { create, update, remove, testSaved, testPayload };
}

/** Admin API Key creation, revocation, and removal mutations. */
export function useApiKeyActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateKeys = () =>
    queryClient.invalidateQueries({ queryKey: INTEGRATIONS_APIKEYS_QUERY_KEY });

  const create = useMutation({
    mutationFn: (payload: { name: string; scopes: string[] }) =>
      integrationsService.createApiKey(payload),
    onSuccess: async () => {
      await invalidateKeys();
      toast.success("Llave API creada");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo crear la llave API."));
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) => integrationsService.revokeApiKey(id),
    onSuccess: async () => {
      await invalidateKeys();
      toast.info("Llave revocada");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo revocar la llave."));
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => integrationsService.deleteApiKey(id),
    onSuccess: async () => {
      await invalidateKeys();
      toast.success("Llave eliminada");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo eliminar la llave."));
    },
  });

  return { create, revoke, remove };
}
