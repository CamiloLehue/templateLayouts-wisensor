import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  ApiKeysResponse,
  ClassifyV1Request,
  ClassifyV1Response,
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

  /**
   * Invoke public `POST /api/v1/classify` using X-API-Key without triggering
   * the internal analyzer session re-login modal on 401 invalid API key errors.
   */
  async testClassifyV1(
    apiKey: string,
    payload: ClassifyV1Request,
  ): Promise<ClassifyV1Response> {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
    const response = await fetch(`${apiBase}/v1/classify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as
      | (ClassifyV1Response & { detail?: string; error?: string })
      | null;
    if (!response.ok) {
      const detail =
        body?.detail ||
        body?.error ||
        `Error ${response.status} al consultar /api/v1/classify`;
      throw new Error(detail);
    }
    return body ?? { results: [] };
  },
};
