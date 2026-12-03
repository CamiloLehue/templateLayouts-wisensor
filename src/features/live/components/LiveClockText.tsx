import { memo, useSyncExternalStore } from "react";
import { fmtNum } from "@/utils/format";
import { useNowEpoch } from "../hooks/useLive";
import {
  formatRelativeAgo,
  formatShortAgo,
  type PlaybackClockChannel,
} from "../libs/liveHelpers";

/** Isolated leaf text rendering relative age (`hace X s`) without ticking parent trees. */
export const LiveRelativeAgo = memo(function LiveRelativeAgo({
  epoch,
  prefix = "",
  fallback = "—",
  intervalMs = 1000,
  short = false,
}: {
  epoch?: number | null;
  prefix?: string;
  fallback?: string;
  intervalMs?: number;
  short?: boolean;
}) {
  const now = useNowEpoch(intervalMs);
  if (!epoch) return <>{fallback}</>;
  const formatted = short ? formatShortAgo(epoch, now) : formatRelativeAgo(epoch, now);
  return <>{prefix}{formatted}</>;
});

/** Isolated 1-second polling countdown readout (`↻ N s`). */
export const LivePollCountdown = memo(function LivePollCountdown({
  fetchedAt,
  intervalS,
  suffix = "",
}: {
  fetchedAt: number;
  intervalS: number;
  suffix?: string;
}) {
  const now = useNowEpoch(1000);
  const nextS = Math.max(0, Math.round(intervalS - (now - fetchedAt)));
  return (
    <>
      ↻ {nextS} s{suffix}
    </>
  );
});

/** Isolated playback clock badge for `LivePage` (`Reproducción en vivo · HH:MM:SS · retraso X s · N moviéndose`). */
export const LiveOverviewPlaybackReadout = memo(function LiveOverviewPlaybackReadout({
  channel,
  trailsCount,
}: {
  channel: PlaybackClockChannel;
  trailsCount: number;
}) {
  const clock = useSyncExternalStore(channel.subscribe, channel.get, channel.get);
  return (
    <span>
      <strong className="text-primary">Reproducción en vivo</strong>
      {clock && (
        <>
          {" · "}
          <span className="font-mono">
            {new Date(clock.clock * 1000).toLocaleTimeString("es-CL", {
              hour12: false,
            })}
          </span>
          {" · "}retraso {fmtNum(clock.delay, 0)} s
        </>
      )}
      {" · "}
      <strong className="text-primary">{fmtNum(clock?.active ?? 0)}</strong>{" "}
      moviéndose · {fmtNum(trailsCount)} tracks en 5 min
    </span>
  );
});

/** Isolated playback clock summary for `LiveSitePanel`. */
export const LiveSitePlaybackReadout = memo(function LiveSitePlaybackReadout({
  channel,
  enabled,
  activeCount,
}: {
  channel: PlaybackClockChannel;
  enabled: boolean;
  activeCount: number;
}) {
  const clock = useSyncExternalStore(channel.subscribe, channel.get, channel.get);
  if (enabled && clock) {
    return (
      <>
        <strong className="text-primary">Reproducción en vivo</strong>
        <span className="font-mono">
          {new Date(clock.clock * 1000).toLocaleTimeString("es-CL", {
            hour12: false,
          })}
        </span>
        <span>retraso {fmtNum(clock.delay, 0)} s</span>
        <span>
          <strong className="text-primary">{fmtNum(clock.active)}</strong>{" "}
          moviéndose
        </span>
      </>
    );
  }
  return <span>{fmtNum(activeCount)} objetivos activos</span>;
});
