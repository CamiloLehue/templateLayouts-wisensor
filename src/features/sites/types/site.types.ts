import type { Zone } from "@/features/zones";

/** Visibility and exclusion configuration for site zone layers. */
export interface SiteLayersConfig {
  categories: Record<string, boolean>;
  excluded_zone_ids: string[];
}

/** Geographic pin associated with a site (e.g., estimated radar antenna). */
export interface SitePin {
  type?: string;
  name?: string;
  lat: number;
  lon: number;
  estimated?: boolean;
  median_error_m?: number;
  points?: number;
}

/** NVR camera channel mapped to site zones for evidence capture. */
export interface SiteChannel {
  channel: number;
  name: string;
  zone_ids: string[];
  lat?: number | null;
  lon?: number | null;
  default: boolean;
}

/** Radar sensor metadata linked to a site. */
export interface SiteRadarInfo {
  artefacto?: string;
  serial?: string;
  model?: string;
}

/** Geographic zone enriched with site-specific category and activation state. */
export type SiteZone = Zone & {
  active: boolean;
  category: string;
};

/** Summary representation of a site returned by `GET /sites`. */
export interface SiteSummary {
  id: number;
  name: string;
  empresa?: string | null;
  radars?: SiteRadarInfo[];
  layers?: SiteLayersConfig;
  pins?: SitePin[];
  channels?: SiteChannel[];
  pre_s?: number;
  post_s?: number;
  notes?: string | null;
  nvr_id?: string | null;
  nvr_name?: string | null;
  zones_by_category?: Record<string, number>;
  tracks_24h?: number;
  last_seen?: number | null;
}

/** Detailed site configuration returned by `GET /sites/:id` and `PUT /sites/:id`. */
export type SiteDetail = SiteSummary & {
  layers: SiteLayersConfig;
  zones: SiteZone[];
};

/** Partial update payload accepted by `PUT /sites/:id`. */
export interface SiteUpdateInput {
  name?: string;
  empresa?: string | null;
  layers?: SiteLayersConfig;
  nvr_id?: string | null;
  channels?: SiteChannel[];
  pre_s?: number;
  post_s?: number;
  notes?: string | null;
  pins?: SitePin[];
  radars?: SiteRadarInfo[];
}

/** Available NVR option returned by `GET /nvrs`. */
export interface NvrOption {
  id: string;
  name: string;
  host?: string;
}

/** Data lineage and provenance metadata returned by `GET /sites/:id/provenance`. */
export interface SiteProvenance {
  display_name?: string;
  source_name?: string;
  renamed?: boolean;
  empresa?: string | null;
  source?: {
    engine?: string;
    connection?: string;
    host?: string;
    port?: number | string;
    database?: string;
    mode?: string;
    interval_s?: number;
    filter?: string;
    collections?: Record<string, string>;
  };
  replica?: Record<string, { rows?: number; from?: number; to?: number }>;
  source_names?: Array<{
    name: string;
    tracks?: number;
    first?: number;
    last?: number;
  }>;
  zones?: {
    origin?: string;
    total?: number;
    by_category?: Record<string, number>;
  };
  sensors?: Array<{
    model?: string;
    serial?: string;
    artefacto?: string;
    tracks?: number;
    last?: number;
  }>;
  sync?: {
    enabled?: boolean;
    lag_s?: number;
    last_ok?: number;
    last_error?: string | null;
  };
}
