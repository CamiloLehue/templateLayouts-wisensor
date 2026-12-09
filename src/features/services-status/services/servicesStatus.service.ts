import { analyzerHttp } from "@/services/analyzerHttp";
import type { SystemServicesResponse } from "../types/servicesStatus.types";

export const SYSTEM_SERVICES_QUERY_KEY = ["system", "services"] as const;

/** Client for `/api/system/services` runtime, database, and worker health probes. */
export const servicesStatusService = {
  getServices(
    refresh = false,
    signal?: AbortSignal,
  ): Promise<SystemServicesResponse> {
    return analyzerHttp.get<SystemServicesResponse>("/system/services", {
      params: refresh ? { refresh: true } : undefined,
      signal,
    });
  },
};
