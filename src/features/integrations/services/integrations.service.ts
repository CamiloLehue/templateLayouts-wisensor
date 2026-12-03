import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  ApiKeysResponse,
  CreatedApiKeyResponse,
  NvrConfig,
  NvrInput,
  NvrTestResponse,
} from "../types/integrations.types";

export const INTEGRATIONS_NVRS_QUERY_KEY = ["integrations", "nvrs"] as const;
export const INTEGRATIONS_APIKEYS_QUERY_KEY = ["integrations", "apikeys"] as const;

/** Admin HTTP client for Dahua NVRs (`/nvrs*`) and external API Keys (`/apikeys*`). */
export const integrationsService = {
  listNvrs(signal?: AbortSignal): Promise<NvrConfig[]> {
    return analyzerHttp.get<NvrConfig[]>("/nvrs", { signal });
  },

  createNvr(payload: NvrInput): Promise<NvrConfig> {
    return analyzerHttp.post<NvrConfig>("/nvrs", payload);
  },

  updateNvr(id: string, payload: Partial<NvrInput>): Promise<NvrConfig> {
    return analyzerHttp.put<NvrConfig>(`/nvrs/${encodeURIComponent(id)}`, payload);
  },

  deleteNvr(id: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(`/nvrs/${encodeURIComponent(id)}`);
  },

  testNvr(id: string): Promise<NvrTestResponse> {
    return analyzerHttp.post<NvrTestResponse>(`/nvrs/${encodeURIComponent(id)}/test`);
  },

  testNvrPayload(payload: NvrInput): Promise<NvrTestResponse> {
    return analyzerHttp.post<NvrTestResponse>("/nvrs/test", payload);
  },

  listApiKeys(signal?: AbortSignal): Promise<ApiKeysResponse> {
    return analyzerHttp.get<ApiKeysResponse>("/apikeys", { signal });
  },

  createApiKey(payload: {
    name: string;
    scopes: string[];
  }): Promise<CreatedApiKeyResponse> {
    return analyzerHttp.post<CreatedApiKeyResponse>("/apikeys", payload);
  },

  revokeApiKey(id: string): Promise<unknown> {
    return analyzerHttp.post(`/apikeys/${encodeURIComponent(id)}/revoke`);
  },

  deleteApiKey(id: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(`/apikeys/${encodeURIComponent(id)}`);
  },
};
