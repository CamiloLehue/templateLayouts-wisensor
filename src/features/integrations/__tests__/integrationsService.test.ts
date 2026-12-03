import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  INTEGRATIONS_APIKEYS_QUERY_KEY,
  INTEGRATIONS_NVRS_QUERY_KEY,
  integrationsService,
} from "../services/integrations.service";
import {
  useApiKeyActions,
  useNvrActions,
  useNvrsAdminList,
} from "../hooks/useIntegrations";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function makeWrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("integrationsService & hooks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("calls /nvrs* and /apikeys* endpoints cleanly", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue([]);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({ ok: true });
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({ id: "n1" });
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({ ok: true });

    await integrationsService.listNvrs();
    expect(getSpy).toHaveBeenCalledWith("/nvrs", { signal: undefined });

    await integrationsService.createNvr({ name: "NVR 1", host: "10.0.0.10", port: 80, scheme: "http", rtsp_port: 554, username: "admin", method: "http", timezone: "America/Santiago" });
    expect(postSpy).toHaveBeenCalledWith("/nvrs", expect.objectContaining({ name: "NVR 1" }));

    await integrationsService.updateNvr("n1", { host: "10.0.0.11" });
    expect(putSpy).toHaveBeenCalledWith("/nvrs/n1", { host: "10.0.0.11" });

    await integrationsService.testNvr("n1");
    expect(postSpy).toHaveBeenLastCalledWith("/nvrs/n1/test");

    await integrationsService.listApiKeys();
    expect(getSpy).toHaveBeenLastCalledWith("/apikeys", { signal: undefined });

    await integrationsService.createApiKey({ name: "BI", scopes: ["read"] });
    expect(postSpy).toHaveBeenLastCalledWith("/apikeys", {
      name: "BI",
      scopes: ["read"],
    });

    await integrationsService.revokeApiKey("k1");
    expect(postSpy).toHaveBeenLastCalledWith("/apikeys/k1/revoke");

    await integrationsService.deleteApiKey("k1");
    expect(delSpy).toHaveBeenCalledWith("/apikeys/k1");
  });

  it("awaits invalidations on NVR and API Key mutations", async () => {
    vi.spyOn(analyzerHttp, "get").mockResolvedValue([{ id: "n1", name: "NVR Muelle", host: "10.0.0.10" }]);
    vi.spyOn(analyzerHttp, "post").mockResolvedValue({ ok: true, id: "k2", key: "wsa_secret" });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();

    const { result: nvrsHook } = renderHook(() => useNvrsAdminList(true), {
      wrapper: makeWrapper(qc),
    });
    await waitFor(() => expect(nvrsHook.current.data?.length).toBe(1));

    const { result: nvrActions } = renderHook(() => useNvrActions(), {
      wrapper: makeWrapper(qc),
    });
    const { result: keyActions } = renderHook(() => useApiKeyActions(), {
      wrapper: makeWrapper(qc),
    });

    await act(async () => {
      await nvrActions.current.testSaved.mutateAsync("n1");
      await keyActions.current.create.mutateAsync({ name: "SIEM", scopes: ["read"] });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: INTEGRATIONS_NVRS_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: INTEGRATIONS_APIKEYS_QUERY_KEY,
    });
  });
});
