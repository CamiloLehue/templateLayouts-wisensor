import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { visionService } from "../services/vision.service";
import VisionPage from "../pages/VisionPage";
import { EvidencePanel } from "../components/EvidencePanel";
import { VideoAnalysisPanel } from "../components/VideoAnalysisPanel";
import type { VisionAnalysis, VisionStatusResponse } from "../types/vision.types";
import type { ReviewTrackDetail } from "@/features/review";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

const mockPerms = vi.hoisted(() => ({
  canMutate: true,
  isReadOnly: false,
  isAdmin: true,
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  usePermissions: () => mockPerms,
}));

const sampleStatus: VisionStatusResponse = {
  total: 8,
  ok: 6,
  pending: 0,
  errors: 1,
  by_verdict: { confirmado: 4, sin_deteccion: 2 },
  with_object: { persona: 3, embarcacion: 3 },
  tracks_verified: 5,
  checkable: 6,
  confirmed: 4,
  confirmation_rate: 0.667,
  frames: 240,
  ms_per_frame: 28,
  config: {
    fps: 2,
    imgsz: 640,
    conf: 0.35,
    max_frames: 600,
    auto_evidence: true,
    auto_case_videos: true,
  },
  model: {
    path: "/opt/models/yolo11n.onnx",
    available: true,
    description: "YOLO 11 Nano ONNX",
    version: "11n",
    classes: ["persona", "embarcacion"],
    size: 11534336,
    license: "AGPL-3.0",
  },
};

const sampleAnalyses: VisionAnalysis[] = [
  {
    id: "an-1",
    source_type: "evidence",
    source_id: "ev-1",
    track_key: "10-888",
    status: "ok",
    created_at: 1700600000,
    result: {
      verdict: "confirmado",
      expected: "embarcacion",
      expected_source: "radar",
      detected: ["embarcacion"],
      frames: 45,
      fps: 2,
      ms_per_frame: 27.5,
      summary: { embarcacion: { frames: 18, presence_s: 9, max_count: 1 } },
      keyframes: [{ file: "kf1.jpg", class: "embarcacion", t: 4.5 }],
      video: { width: 1280, height: 720, duration_s: 20 },
    },
  },
];

function wrap(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("VisionPage & EvidencePanel integration", () => {
  beforeEach(() => {
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;
    vi.spyOn(visionService, "getStatus").mockResolvedValue(sampleStatus);
    vi.spyOn(visionService, "listAnalyses").mockResolvedValue(sampleAnalyses);
    vi.spyOn(visionService, "getDetections").mockResolvedValue({
      detections: [[4.5, "embarcacion", 0.91, 0.2, 0.2, 0.6, 0.7]],
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("renders YOLO KPIs, verdicts, model metadata, and opens VideoAnalysisPanel modal", async () => {
    wrap(<VisionPage />);

    expect(await screen.findByText(/Videoanalítica YOLO/i)).toBeInTheDocument();
    expect(await screen.findByText("67%")).toBeInTheDocument();
    expect(screen.getByText("10-888")).toBeInTheDocument();

    fireEvent.click(screen.getByText("10-888"));
    expect(mockNavigate).toHaveBeenCalledWith("/revision?track=10-888");
  });

  it("saves YOLO parameters only for admins", async () => {
    const saveSpy = vi
      .spyOn(visionService, "saveConfig")
      .mockResolvedValue(sampleStatus.config!);

    const { unmount } = wrap(<VisionPage />);
    const saveBtn = await screen.findByRole("button", { name: /Guardar/i });
    fireEvent.click(saveBtn);
    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));
    unmount();

    mockPerms.isAdmin = false;
    wrap(<VisionPage />);
    await screen.findByText(/Videoanalítica YOLO/i);
    expect(screen.queryByRole("button", { name: /Guardar/i })).not.toBeInTheDocument();
  });

  it("renders EvidencePanel in Review track slot, requests rescue, and opens YOLO analysis modal", async () => {
    const reqSpy = vi
      .spyOn(visionService, "requestEvidence")
      .mockResolvedValue([{ id: "ev-2", status: "queued" }]);
    const onReload = vi.fn();

    const detail = {
      track_key: "10-888",
      site_id: 10,
      site: { id: 10, name: "Centro Quellón", nvr_id: "nvr-1", pre_s: 12, post_s: 15 },
      points: [],
      features: { duration_s: 42 },
      evidence: [
        {
          id: "ev-1",
          status: "ok",
          channel: 3,
          start_ts: 1700600000,
          end_ts: 1700600030,
          pre_s: 10,
          post_s: 10,
          bytes: 2_097_152,
        },
      ],
    } as ReviewTrackDetail;

    wrap(<EvidencePanel detail={detail} onReloadTrack={onReload} />);

    expect(await screen.findByText(/Evidencia de video \(NVR\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Canal 3/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Rescatar video/i }));
    await waitFor(() => {
      expect(reqSpy).toHaveBeenCalledWith({
        track_key: "10-888",
        pre_s: 12,
        post_s: 15,
      });
    });
    expect(onReload).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /YOLO/i }));
    expect(await screen.findByText(/Evidencia con videoanalítica/i)).toBeInTheDocument();
  });

  it("transitions VideoAnalysisPanel cleanly from queued re-run job to completed ok result", async () => {
    const queuedJob: VisionAnalysis = {
      id: "an-new",
      source_type: "evidence",
      source_id: "ev-1",
      status: "queued",
    };
    const completedJob: VisionAnalysis = {
      ...sampleAnalyses[0],
      id: "an-new",
      status: "ok",
    };

    vi.spyOn(visionService, "analyzeVideo").mockResolvedValue(queuedJob);
    const getAnalysisSpy = vi
      .spyOn(visionService, "getAnalysis")
      .mockResolvedValue(completedJob);

    wrap(
      <VideoAnalysisPanel
        sourceType="evidence"
        sourceId="ev-1"
        src="/api/evidence/ev-1/video"
        analysis={sampleAnalyses[0]}
      />,
    );

    const rerunBtn = await screen.findByRole("button", { name: /Reanalizar con YOLO/i });
    fireEvent.click(rerunBtn);

    await waitFor(() => {
      expect(getAnalysisSpy).toHaveBeenCalledWith("an-new", expect.any(AbortSignal));
    });
    expect(await screen.findByText(/video confirma/i)).toBeInTheDocument();
  });
});
