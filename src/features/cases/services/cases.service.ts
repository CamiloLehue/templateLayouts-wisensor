import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  CaseDetail,
  CaseInput,
  CaseListResponse,
  CaseSearchHit,
  CaseTimelineResponse,
  CustodyLogEntry,
  CustodyVerifyResult,
} from "../types/cases.types";

export const CASES_LIST_QUERY_KEY = ["cases", "list"] as const;
export const caseDetailKey = (cid: string) => ["cases", "detail", cid] as const;
export const caseTimelineKey = (cid: string) => ["cases", "timeline", cid] as const;
export const caseCustodyKey = (cid: string) => ["cases", "custody", cid] as const;

export function buildCaseItemFileUrl(
  cid: string,
  iid: string,
  variant: "original" | "web" | "thumb" = "original",
  download = false,
): string {
  const qs = new URLSearchParams({ variant });
  if (download) qs.set("download", "1");
  return `/api/cases/${encodeURIComponent(cid)}/items/${encodeURIComponent(
    iid,
  )}/file?${qs.toString()}`;
}

/** HTTP client for forensic cases (`/cases*`, `/search`). */
export const casesService = {
  list(
    params?: { q?: string; status?: string },
    signal?: AbortSignal,
  ): Promise<CaseListResponse> {
    const clean: Record<string, string> = {};
    if (params?.q) clean.q = params.q;
    if (params?.status) clean.status = params.status;
    return analyzerHttp.get<CaseListResponse>("/cases", {
      params: Object.keys(clean).length ? clean : undefined,
      signal,
    });
  },

  search(q: string, signal?: AbortSignal): Promise<CaseSearchHit[]> {
    return analyzerHttp.get<CaseSearchHit[]>("/search", {
      params: { q },
      signal,
    });
  },

  create(payload: CaseInput): Promise<CaseDetail> {
    return analyzerHttp.post<CaseDetail>("/cases", payload);
  },

  getDetail(cid: string, signal?: AbortSignal): Promise<CaseDetail> {
    return analyzerHttp.get<CaseDetail>(`/cases/${encodeURIComponent(cid)}`, {
      signal,
    });
  },

  update(cid: string, payload: Partial<CaseInput>): Promise<CaseDetail> {
    return analyzerHttp.put<CaseDetail>(`/cases/${encodeURIComponent(cid)}`, payload);
  },

  deleteCase(cid: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(`/cases/${encodeURIComponent(cid)}`);
  },

  uploadFile(
    cid: string,
    payload: {
      file: File;
      rel_path?: string;
      event_ts?: number | null;
      notes?: string;
    },
  ): Promise<{ id: string; sha256?: string }> {
    const fd = new FormData();
    fd.append("file", payload.file, payload.file.name);
    if (payload.rel_path) fd.append("rel_path", payload.rel_path);
    if (payload.event_ts !== undefined && payload.event_ts !== null) {
      fd.append("event_ts", String(payload.event_ts));
    }
    if (payload.notes) fd.append("notes", payload.notes);
    return analyzerHttp.upload<{ id: string; sha256?: string }>(
      `/cases/${encodeURIComponent(cid)}/files`,
      fd,
    );
  },

  addNote(
    cid: string,
    payload: { text: string; event_ts?: number | null },
  ): Promise<unknown> {
    return analyzerHttp.post(`/cases/${encodeURIComponent(cid)}/notes`, payload);
  },

  addTracks(cid: string, trackKeys: string[]): Promise<unknown> {
    return analyzerHttp.post(`/cases/${encodeURIComponent(cid)}/tracks`, {
      track_keys: trackKeys,
    });
  },

  updateItem(
    cid: string,
    iid: string,
    payload: { notes?: string; event_ts?: number | null },
  ): Promise<unknown> {
    return analyzerHttp.put(
      `/cases/${encodeURIComponent(cid)}/items/${encodeURIComponent(iid)}`,
      payload,
    );
  },

  removeItem(cid: string, iid: string, reason: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(
      `/cases/${encodeURIComponent(cid)}/items/${encodeURIComponent(iid)}`,
      { params: { reason } },
    );
  },

  getItemText(cid: string, iid: string, signal?: AbortSignal): Promise<{ text: string }> {
    return analyzerHttp.get<{ text: string }>(
      `/cases/${encodeURIComponent(cid)}/items/${encodeURIComponent(iid)}/text`,
      { signal },
    );
  },

  getTimeline(cid: string, signal?: AbortSignal): Promise<CaseTimelineResponse> {
    return analyzerHttp.get<CaseTimelineResponse>(
      `/cases/${encodeURIComponent(cid)}/timeline`,
      { signal },
    );
  },

  getCustody(cid: string, signal?: AbortSignal): Promise<CustodyLogEntry[]> {
    return analyzerHttp.get<CustodyLogEntry[]>(
      `/cases/${encodeURIComponent(cid)}/custody`,
      { signal },
    );
  },

  verifyCase(cid: string): Promise<CustodyVerifyResult> {
    return analyzerHttp.post<CustodyVerifyResult>(
      `/cases/${encodeURIComponent(cid)}/verify`,
    );
  },

  async downloadCasePdf(cid: string, code: string): Promise<void> {
    const token =
      typeof localStorage !== "undefined" ? localStorage.getItem("auth_token") : null;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`/api/cases/${encodeURIComponent(cid)}/report`, {
      method: "POST",
      credentials: "include",
      headers,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // fallback status
      }
      throw new Error(detail);
    }
    const blob = await res.blob();
    if (typeof window !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${code || cid}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    }
  },
};
