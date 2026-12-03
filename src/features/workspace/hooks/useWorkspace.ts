import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ZONES_QUERY_KEY } from "@/features/zones";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  WORKSPACE_DATASETS_KEY,
  workspaceDatasetDetailKey,
  workspaceService,
} from "../services/workspace.service";

export function useWorkspaceDatasets() {
  return useQuery({
    queryKey: WORKSPACE_DATASETS_KEY,
    queryFn: ({ signal }) => workspaceService.listDatasets(signal),
  });
}

export function useWorkspaceDatasetDetail(name: string | null) {
  return useQuery({
    queryKey: workspaceDatasetDetailKey(name ?? ""),
    enabled: Boolean(name),
    queryFn: ({ signal }) => workspaceService.getDataset(name!, signal),
  });
}

export function useWorkspaceMutations() {
  const qc = useQueryClient();
  const toast = useToast();

  const invalidate = async (name?: string) => {
    await qc.invalidateQueries({ queryKey: WORKSPACE_DATASETS_KEY });
    if (name) {
      await qc.invalidateQueries({ queryKey: workspaceDatasetDetailKey(name) });
    }
  };

  const upload = useMutation({
    mutationFn: ({ file, name }: { file: File; name?: string }) =>
      workspaceService.uploadFile(file, name),
    onSuccess: async (d) => {
      toast.success(`Archivo importado como ${d.name}`);
      await invalidate(d.name);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo subir el archivo")),
  });

  const saveSql = useMutation({
    mutationFn: ({ name, sql }: { name: string; sql: string }) =>
      workspaceService.saveSql(name, sql),
    onSuccess: async (d) => {
      toast.success(`Dataset ${d.name} creado`);
      await invalidate(d.name);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo guardar SQL")),
  });

  const reprofile = useMutation({
    mutationFn: (name: string) => workspaceService.reprofileDataset(name),
    onSuccess: async (_, name) => {
      toast.success("Perfil recalculado");
      await invalidate(name);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo re-perfilar")),
  });

  const drop = useMutation({
    mutationFn: (name: string) => workspaceService.dropDataset(name),
    onSuccess: async (_, name) => {
      toast.success(`Dataset ${name} eliminado`);
      await invalidate(name);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo eliminar dataset")),
  });

  const importZonesFromDataset = useMutation({
    mutationFn: (payload: Parameters<typeof workspaceService.zonesFromDataset>[0]) =>
      workspaceService.zonesFromDataset(payload),
    onSuccess: async (res, vars) => {
      if (!vars.dry_run) {
        const count = res.saved ?? res.parsed ?? 0;
        toast.success(`Zonas creadas: ${count}`);
        await qc.invalidateQueries({ queryKey: ZONES_QUERY_KEY });
      }
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "Error creando zonas desde dataset")),
  });

  return { upload, saveSql, reprofile, drop, importZonesFromDataset };
}
