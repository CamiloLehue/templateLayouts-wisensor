import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  AlertEvent,
  AlertEventsQuery,
  AlertEventsResponse,
  AlertMetaResponse,
  AlertRule,
  AlertRuleInput,
  AlertRulePatch,
  AlertStatus,
  AlertTestResponse,
  LiveOverviewResponse,
  LiveSiteDetailResponse,
  LiveTracksBBox,
  LiveTracksResponse,
  LiveZonesResponse,
} from "../types/live.types";

export const LIVE_OVERVIEW_KEY = ["live", "overview"] as const;
export const LIVE_ZONES_KEY = ["live", "zones"] as const;
export const ALERT_META_KEY = ["alerts", "meta"] as const;
export const ALERT_RULES_KEY = ["alerts", "rules"] as const;
export const ALERT_EVENTS_ROOT_KEY = ["alerts", "events"] as const;

export function liveSiteDetailKey(siteId: number, minutes: number) {
  return ["live", "site", siteId, minutes] as const;
}

export function liveTracksKey(bboxKey: string, minutes: number) {
  return ["live", "tracks", bboxKey, minutes] as const;
}

/** HTTP client for `/live/*` and `/alerts/*` endpoints. */
export const liveService = {
  /** Silent background poll of all radar sites and replication status. */
  getOverview(signal?: AbortSignal): Promise<LiveOverviewResponse> {
    return analyzerHttp.poll<LiveOverviewResponse>("/live/overview", { signal });
  },

  /** Silent background poll of recent activity, trails, heat and series for one site. */
  getSiteDetail(
    siteId: number,
    minutes = 10,
    signal?: AbortSignal,
  ): Promise<LiveSiteDetailResponse> {
    return analyzerHttp.poll<LiveSiteDetailResponse>(`/live/site/${siteId}`, {
      params: { minutes },
      signal,
    });
  },

  /** Fetch simplified GeoJSON zones across all configured sites. */
  getZones(signal?: AbortSignal): Promise<LiveZonesResponse> {
    return analyzerHttp.poll<LiveZonesResponse>("/live/zones", { signal });
  },

  /** Silent background poll of live track trajectories inside map viewport bounds. */
  getTracks(
    bbox: LiveTracksBBox,
    minutes = 5,
    signal?: AbortSignal,
  ): Promise<LiveTracksResponse> {
    return analyzerHttp.poll<LiveTracksResponse>("/live/tracks", {
      params: {
        south: bbox.south,
        west: bbox.west,
        north: bbox.north,
        east: bbox.east,
        minutes,
      },
      signal,
    });
  },

  /** Fetch behavioral rule metadata (kinds, severities, classes, zone categories). */
  getAlertMeta(signal?: AbortSignal): Promise<AlertMetaResponse> {
    return analyzerHttp.get<AlertMetaResponse>("/alerts/meta", { signal });
  },

  /** List configured behavioral alert rules with 24h firing counters. */
  listAlertRules(signal?: AbortSignal): Promise<AlertRule[]> {
    return analyzerHttp.get<AlertRule[]>("/alerts/rules", { signal });
  },

  /** Create a new behavioral alert rule. */
  createAlertRule(payload: AlertRuleInput): Promise<AlertRule> {
    return analyzerHttp.post<AlertRule>("/alerts/rules", payload);
  },

  /** Update an existing behavioral alert rule. */
  updateAlertRule(
    ruleId: string,
    payload: AlertRulePatch,
  ): Promise<AlertRule> {
    return analyzerHttp.put<AlertRule>(
      `/alerts/rules/${encodeURIComponent(ruleId)}`,
      payload,
    );
  },

  /** Delete an alert rule while preserving historical events. */
  deleteAlertRule(ruleId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/alerts/rules/${encodeURIComponent(ruleId)}`,
    );
  },

  /** Dry-run a rule draft against historical DuckDB positions without persisting events. */
  testAlertRule(
    rule: AlertRuleInput,
    hours = 6,
    signal?: AbortSignal,
  ): Promise<AlertTestResponse> {
    return analyzerHttp.post<AlertTestResponse>(
      "/alerts/test",
      { rule, hours },
      { signal },
    );
  },

  /** Silent background poll of alert events, summary counters, and engine state. */
  getAlertEvents(
    query: AlertEventsQuery = {},
    signal?: AbortSignal,
  ): Promise<AlertEventsResponse> {
    const params: Record<string, string | number | undefined> = {
      limit: query.limit ?? 200,
    };
    if (query.since != null) params.since = query.since;
    if (query.status) params.status = query.status;
    if (query.siteId != null) params.site_id = query.siteId;
    return analyzerHttp.poll<AlertEventsResponse>("/alerts/events", {
      params,
      signal,
    });
  },

  /** Acknowledge or dismiss a single alert event. */
  ackAlertEvent(
    eventId: string,
    status: AlertStatus = "reconocida",
    note?: string,
  ): Promise<AlertEvent> {
    return analyzerHttp.post<AlertEvent>(
      `/alerts/events/${encodeURIComponent(eventId)}/ack`,
      note ? { status, note } : { status },
    );
  },

  /** Acknowledge or dismiss all new alerts (optionally scoped to one site). */
  ackAllAlerts(
    status: AlertStatus = "reconocida",
    siteId?: number | null,
  ): Promise<{ updated: number }> {
    return analyzerHttp.post<{ updated: number }>(
      "/alerts/events/ack-all",
      siteId != null ? { status, site_id: siteId } : { status },
    );
  },
};
