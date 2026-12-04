import { IconArrowRight, IconChevronRight } from "@tabler/icons-react";
import { Link } from "react-router";

export interface WorkflowStepItem {
  id: string;
  label: string;
  to: string;
  preserveSite?: boolean;
  preserveTrack?: boolean;
}

export interface WorkflowNextStep {
  label: string;
  to: string;
}

export type WorkflowPreset = "api" | "sites";

export interface WorkflowContextBarProps {
  title?: string;
  currentStep: string;
  preset?: WorkflowPreset;
  steps?: WorkflowStepItem[];
  siteId?: string | number | null;
  trackKey?: string | null;
  nextStep?: WorkflowNextStep | null;
  className?: string;
}

const DEFAULT_API_PIPELINE_STEPS: WorkflowStepItem[] = [
  {
    id: "review",
    label: "1. Revisión",
    to: "/revision",
    preserveSite: true,
    preserveTrack: true,
  },
  {
    id: "classcheck",
    label: "2. Verificación Categorías",
    to: "/verificacion-categorias",
    preserveTrack: true,
  },
  {
    id: "model",
    label: "3. Modelo ML",
    to: "/modelo-ml",
  },
  {
    id: "integrations",
    label: "4. API /v1/classify",
    to: "/integraciones",
  },
];

const SITE_SETUP_STEPS: WorkflowStepItem[] = [
  { id: "sites", label: "1. Centros y NVR", to: "/sitios" },
  { id: "zones", label: "2. Zonas geográficas", to: "/zonas" },
  { id: "site360", label: "3. Vista 360", to: "/360", preserveSite: true },
];

function buildStepHref(
  step: WorkflowStepItem,
  siteId?: string | number | null,
  trackKey?: string | null,
): string {
  const params = new URLSearchParams();
  if (step.preserveSite && siteId !== undefined && siteId !== null && String(siteId).trim() !== "") {
    params.set("site", String(siteId));
  }
  if (step.preserveTrack && trackKey && trackKey.trim() !== "") {
    params.set("track", trackKey.trim());
  }
  const qs = params.toString();
  if (!qs) return step.to;
  return `${step.to}${step.to.includes("?") ? "&" : "?"}${qs}`;
}

/**
 * Barra contextual de flujo para conectar pasos relacionados (Revisión → Verificación → Modelo ML → API) sin perder sitio o track.
 */
export function WorkflowContextBar({
  title = "Flujo operativo",
  currentStep,
  preset = "api",
  steps,
  siteId,
  trackKey,
  nextStep,
  className = "",
}: WorkflowContextBarProps) {
  const resolvedSteps =
    steps ?? (preset === "sites" ? SITE_SETUP_STEPS : DEFAULT_API_PIPELINE_STEPS);
  return (
    <nav
      aria-label={title}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-foreground px-3.5 py-2.5 text-xs ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 font-semibold uppercase tracking-wide text-secondary">
          {title}:
        </span>
        {resolvedSteps.map((step, index) => {
          const isCurrent = step.id === currentStep;
          const href = buildStepHref(step, siteId, trackKey);
          return (
            <div key={step.id} className="flex items-center gap-1.5">
              {index > 0 && (
                <IconChevronRight size={13} className="text-secondary/70" />
              )}
              <Link
                to={href}
                aria-current={isCurrent ? "step" : undefined}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  isCurrent
                    ? "bg-contrast text-contrast-100"
                    : "bg-background/70 text-secondary hover:text-primary"
                }`}
              >
                {step.label}
              </Link>
            </div>
          );
        })}
      </div>

      {nextStep && (
        <Link
          to={nextStep.to}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 font-medium text-primary transition-colors hover:border-brand-100/60"
        >
          <span>{nextStep.label}</span>
          <IconArrowRight size={13} />
        </Link>
      )}
    </nav>
  );
}
