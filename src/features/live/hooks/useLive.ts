import { useEffect, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import {
  ALERT_EVENTS_ROOT_KEY,
  ALERT_META_KEY,
  ALERT_RULES_KEY,
  LIVE_OVERVIEW_KEY,
  LIVE_ZONES_KEY,
  liveService,
  liveSiteDetailKey,
  liveTracksKey,
} from "../services/live.service";
import type {
  AlertRuleInput,
  AlertRulePatch,
  AlertStatus,
  LiveTracksBBox,
} from "../types/live.types";

/** Reactive epoch clock in seconds used for countdowns and relative timestamps. */
export function useNowEpoch(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() / 1000), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Poll global live overview every 15 seconds with AbortSignal cancellation. */
export function useLiveOverview() {
  return useQuery({
    queryKey: LIVE_OVERVIEW_KEY,
    queryFn: ({ signal }) => liveService.getOverview(signal),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });
}

/** Load simplified live zones across all sites. */
export function useLiveZones(enabled = true) {
  return useQuery({
    queryKey: LIVE_ZONES_KEY,
    queryFn: ({ signal }) => liveService.getZones(signal),
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** Poll moving tracks within the visible map bounding box every 10 seconds. */
export function useLiveTracks(
  bbox: LiveTracksBBox | null,
  enabled: boolean,
  minutes = 5,
) {
  const bboxKey = bbox
    ? `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`
    : "none";
  return useQuery({
    queryKey: liveTracksKey(bboxKey, minutes),
    queryFn: ({ signal }) => liveService.getTracks(bbox!, minutes, signal),
    enabled: Boolean(enabled && bbox),
    refetchInterval: enabled && bbox ? 10_000 : false,
    placeholderData: keepPreviousData,
  });
}

/** Poll live detail for a selected radar site (trails, heat, series, recent). */
export function useLiveSiteDetail(
  siteId: number | null,
  minutes = 10,
  paused = false,
) {
  return useQuery({
    queryKey: liveSiteDetailKey(siteId ?? -1, minutes),
    queryFn: ({ signal }) => liveService.getSiteDetail(siteId!, minutes, signal),
    enabled: siteId != null,
    refetchInterval: siteId != null && !paused ? 10_000 : false,
    placeholderData: keepPreviousData,
  });
}

/** Poll behavioral alert events over a rolling lookback window. */
export function useAlertEvents(options?: {
  hoursBack?: number;
  siteId?: number | null;
  limit?: number;
  refetchMs?: number | false;
}) {
  const hoursBack = options?.hoursBack ?? 6;
  const siteId = options?.siteId ?? null;
  const limit = options?.limit ?? 400;
  const refetchMs = options?.refetchMs ?? 10_000;

  return useQuery({
    queryKey: [...ALERT_EVENTS_ROOT_KEY, hoursBack, siteId, limit] as const,
    queryFn: ({ signal }) =>
      liveService.getAlertEvents(
        {
          since: Math.floor(Date.now() / 1000 - hoursBack * 3600),
          siteId,
          limit,
        },
        signal,
      ),
    refetchInterval: refetchMs,
    placeholderData: keepPreviousData,
  });
}

/** Load behavioral rule metadata (kinds, severities, classes, zone categories). */
export function useAlertMeta(enabled = true) {
  return useQuery({
    queryKey: ALERT_META_KEY,
    queryFn: ({ signal }) => liveService.getAlertMeta(signal),
    staleTime: 10 * 60_000,
    enabled,
  });
}

/** Load configured alert rules. */
export function useAlertRules(enabled = true) {
  return useQuery({
    queryKey: ALERT_RULES_KEY,
    queryFn: ({ signal }) => liveService.listAlertRules(signal),
    enabled,
  });
}

/** Create a behavioral alert rule and await rules cache invalidation. */
export function useCreateAlertRule() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (payload: AlertRuleInput) => liveService.createAlertRule(payload),
    onSuccess: (created) => {
      toast.success(`Regla «${created.name}» guardada`);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ALERT_RULES_KEY }),
        queryClient.invalidateQueries({ queryKey: ALERT_EVENTS_ROOT_KEY }),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo crear la regla"));
    },
  });
}

/** Update or toggle an alert rule and await rules cache invalidation. */
export function useUpdateAlertRule() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (vars: { ruleId: string; payload: AlertRulePatch }) =>
      liveService.updateAlertRule(vars.ruleId, vars.payload),
    onSuccess: (updated) => {
      toast.success(`Regla «${updated.name}» actualizada`);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ALERT_RULES_KEY }),
        queryClient.invalidateQueries({ queryKey: ALERT_EVENTS_ROOT_KEY }),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo actualizar la regla"));
    },
  });
}

/** Delete an alert rule and await cache invalidation. */
export function useDeleteAlertRule() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (ruleId: string) => liveService.deleteAlertRule(ruleId),
    onSuccess: () => {
      toast.success("Regla eliminada");
      return queryClient.invalidateQueries({ queryKey: ALERT_RULES_KEY });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo eliminar la regla"));
    },
  });
}

/** Dry-run a rule against historical DuckDB positions. */
export function useTestAlertRule() {
  const toast = useToast();

  return useMutation({
    mutationFn: (vars: { rule: AlertRuleInput; hours?: number }) =>
      liveService.testAlertRule(vars.rule, vars.hours ?? 6),
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo probar la regla"));
    },
  });
}

/** Acknowledge or dismiss a single alert event. */
export function useAckAlertEvent() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (vars: {
      eventId: string;
      status: AlertStatus;
      note?: string;
    }) => liveService.ackAlertEvent(vars.eventId, vars.status, vars.note),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ALERT_EVENTS_ROOT_KEY }),
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudo actualizar la alerta"));
    },
  });
}

/** Acknowledge or dismiss all new alert events (optionally for one site). */
export function useAckAllAlerts() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (vars: { status?: AlertStatus; siteId?: number | null }) =>
      liveService.ackAllAlerts(vars.status ?? "reconocida", vars.siteId),
    onSuccess: (res) => {
      toast.success(`${fmtNum(res.updated)} alertas reconocidas`);
      return queryClient.invalidateQueries({ queryKey: ALERT_EVENTS_ROOT_KEY });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "No se pudieron reconocer las alertas"));
    },
  });
}
