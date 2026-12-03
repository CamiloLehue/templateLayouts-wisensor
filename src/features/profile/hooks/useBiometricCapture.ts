import { useCallback, useEffect, useRef, useState } from "react";
import {
  averageFaceDescriptors,
  createSpeechRecognizer,
  createVoiceAnalyzer,
  detectFaceFrame,
  loadFaceModels,
  openUserMedia,
  stopUserMedia,
  type FaceDetectionFrame,
} from "../services/biometrics";
import type {
  BiometricLivenessSample,
  VoiceFeaturesSample,
} from "../types/profile.types";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
  return Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length);
}

export type BioStatus = "idle" | "loading" | "ready" | "error";

export interface BiometricRecordingResult {
  descriptors: number[][];
  descriptor: number[] | null;
  liveness: BiometricLivenessSample;
  voice: VoiceFeaturesSample | null;
  transcript: string | null;
  speech_supported: boolean;
}

/** Manages browser webcam/microphone capture, `@vladmandic/face-api` loop, and MFCC voice capture. */
export function useBiometricCapture() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceapiRef = useRef<Awaited<ReturnType<typeof loadFaceModels>> | null>(null);
  const analyzerRef = useRef<ReturnType<typeof createVoiceAnalyzer> | null>(null);
  const liveRef = useRef<{
    bands: number[];
    pitch: number | null;
    level: number;
    voiced: boolean;
    history: Array<number | null>;
  }>({ bands: [], pitch: null, level: 0, voiced: false, history: [] });
  const recRef = useRef<{ descs: number[][]; mars: number[] } | null>(null);
  const aliveRef = useRef(false);
  const sessionIdRef = useRef(0);
  const faceRef = useRef<FaceDetectionFrame | null>(null);

  const [status, setStatus] = useState<BioStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [face, setFace] = useState<FaceDetectionFrame | null>(null);
  const [voice, setVoice] = useState<{
    pitch: number | null;
    level: number;
    voiced: boolean;
  }>({ pitch: null, level: 0, voiced: false });

  const runLoop = useCallback(async () => {
    while (aliveRef.current) {
      try {
        if (faceapiRef.current) {
          const detected = await detectFaceFrame(faceapiRef.current, videoRef.current);
          if (!aliveRef.current) break;
          faceRef.current = detected;
          setFace(detected);
          if (recRef.current && detected && detected.score > 0.6) {
            recRef.current.descs.push(detected.descriptor);
            recRef.current.mars.push(detected.mar);
          }
        }
      } catch {
        // dropped frame
      }
      await sleep(90);
    }
  }, []);

  const start = useCallback(
    async ({ audio = true }: { audio?: boolean } = {}): Promise<boolean> => {
      const sid = ++sessionIdRef.current;
      setError(null);
      setStatus("loading");
      try {
        const [faceapi, stream] = await Promise.all([
          loadFaceModels(),
          openUserMedia({ video: true, audio }),
        ]);
        if (sessionIdRef.current !== sid) {
          stopUserMedia(stream);
          return false;
        }
        faceapiRef.current = faceapi;
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          await video.play();
          if (sessionIdRef.current !== sid) {
            stopUserMedia(stream);
            streamRef.current = null;
            return false;
          }
        }

        if (audio) {
          let lastUi = 0;
          analyzerRef.current = createVoiceAnalyzer(stream, (frame) => {
            if (sessionIdRef.current !== sid) return;
            const live = liveRef.current;
            live.bands = frame.bands;
            live.pitch = frame.pitch;
            live.level = frame.level;
            live.voiced = frame.voiced;
            live.history.push(frame.voiced ? frame.pitch : null);
            if (live.history.length > 180) live.history.shift();

            const now = performance.now();
            if (now - lastUi > 160) {
              lastUi = now;
              setVoice({
                pitch: frame.pitch,
                level: frame.level,
                voiced: frame.voiced,
              });
            }
          });
        }

        if (sessionIdRef.current !== sid) {
          analyzerRef.current?.close();
          analyzerRef.current = null;
          stopUserMedia(stream);
          streamRef.current = null;
          return false;
        }

        aliveRef.current = true;
        setStatus("ready");
        void runLoop();
        return true;
      } catch (err) {
        if (sessionIdRef.current !== sid) return false;
        setStatus("error");
        const name = (err as { name?: string })?.name;
        const msgs: Record<string, string> = {
          NotAllowedError:
            "Permiso de cámara/micrófono denegado. Habilítalo en tu navegador.",
          NotReadableError:
            "La cámara o el micrófono están siendo usados por otra aplicación.",
          NotFoundError: "No se encontró cámara o micrófono en este equipo.",
        };
        setError(
          (name && msgs[name]) ||
            (err instanceof Error ? err.message : String(err)),
        );
        return false;
      }
    },
    [runLoop],
  );

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    aliveRef.current = false;
    analyzerRef.current?.close();
    analyzerRef.current = null;
    stopUserMedia(streamRef.current);
    streamRef.current = null;
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const record = useCallback(
    async (
      seconds: number,
      opts?: {
        onTick?: (pct: number) => void;
        onText?: (text: string) => void;
        speech?: boolean;
      },
    ): Promise<BiometricRecordingResult> => {
      const sr = opts?.speech === false ? null : createSpeechRecognizer();
      recRef.current = { descs: [], mars: [] };
      analyzerRef.current?.start();
      sr?.start(opts?.onText);

      const t0 = performance.now();
      while (performance.now() - t0 < seconds * 1000) {
        opts?.onTick?.(Math.min(1, (performance.now() - t0) / (seconds * 1000)));
        await sleep(100);
      }
      opts?.onTick?.(1);

      const voiceFeat = analyzerRef.current?.stop() ?? null;
      const transcript = sr ? await sr.stop() : null;
      const captured = recRef.current ?? { descs: [], mars: [] };
      recRef.current = null;

      return {
        descriptors: captured.descs,
        descriptor: captured.descs.length
          ? averageFaceDescriptors(captured.descs)
          : null,
        liveness: {
          mouth_motion: +stdDev(captured.mars).toFixed(4),
          face_frames: captured.descs.length,
        },
        voice: voiceFeat,
        transcript,
        speech_supported: Boolean(sr),
      };
    },
    [],
  );

  return {
    videoRef,
    liveRef,
    faceRef,
    status,
    error,
    face,
    voice,
    start,
    stop,
    record,
  };
}
