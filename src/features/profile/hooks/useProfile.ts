import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ANALYZER_AUTH_QUERY_KEY } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  PROFILE_DEVICES_KEY,
  PROFILE_LOG_KEY,
  PROFILE_THRESHOLDS_KEY,
  PROFILE_USERS_KEY,
  profileService,
} from "../services/profile.service";
import type { BiometricThresholdsConfig } from "../types/profile.types";

export function useTrustedDevices() {
  return useQuery({
    queryKey: PROFILE_DEVICES_KEY,
    queryFn: ({ signal }) => profileService.listDevices(signal),
  });
}

export function useManagedUsers(isAdmin: boolean) {
  return useQuery({
    queryKey: PROFILE_USERS_KEY,
    enabled: isAdmin,
    queryFn: ({ signal }) => profileService.listUsers(signal),
  });
}

export function useBiometricThresholds(isAdmin: boolean) {
  return useQuery({
    queryKey: PROFILE_THRESHOLDS_KEY,
    enabled: isAdmin,
    queryFn: ({ signal }) => profileService.getThresholds(signal),
  });
}

export function useAuthAccessLog(isAdmin: boolean) {
  return useQuery({
    queryKey: PROFILE_LOG_KEY,
    enabled: isAdmin,
    queryFn: ({ signal }) => profileService.getAuthLog(signal),
  });
}

export function useProfileMutations() {
  const qc = useQueryClient();
  const toast = useToast();

  const updateName = useMutation({
    mutationFn: (name: string) => profileService.updateName(name),
    onSuccess: async () => {
      toast.success("Nombre actualizado");
      await qc.invalidateQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo actualizar nombre")),
  });

  const changePassword = useMutation({
    mutationFn: ({ current, next }: { current: string; next: string }) =>
      profileService.changePassword(current, next),
    onSuccess: () => {
      toast.success("Contraseña actualizada");
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "No se pudo actualizar contraseña")),
  });

  const trustDevice = useMutation({
    mutationFn: (name?: string) => profileService.trustDevice(name),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: PROFILE_DEVICES_KEY });
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "No se pudo vincular dispositivo")),
  });

  const revokeDevice = useMutation({
    mutationFn: (id: string) => profileService.revokeDevice(id),
    onSuccess: async () => {
      toast.success("Dispositivo revocado");
      await qc.invalidateQueries({ queryKey: PROFILE_DEVICES_KEY });
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "No se pudo revocar dispositivo")),
  });

  const saveThresholds = useMutation({
    mutationFn: (payload: Partial<BiometricThresholdsConfig>) =>
      profileService.saveThresholds(payload),
    onSuccess: async () => {
      toast.success("Umbrales biométricos guardados");
      await qc.invalidateQueries({ queryKey: PROFILE_THRESHOLDS_KEY });
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "No se pudieron guardar umbrales")),
  });

  return { updateName, changePassword, trustDevice, revokeDevice, saveThresholds };
}
