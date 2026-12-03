import type { VoiceFeaturesSample } from "../types/profile.types";

const DEVICE_TOKEN_KEY = "nx_device_token";

export interface FaceDetectionFrame {
  descriptor: number[];
  score: number;
  box: { x: number; y: number; w: number; h: number };
  mar: number;
}

export interface VoiceLiveFrame {
  level: number;
  voiced: boolean;
  pitch: number | null;
  bands: number[];
}

type FaceApiModule = typeof import("@vladmandic/face-api");

let faceApiPromise: Promise<FaceApiModule> | null = null;

export function getBiometricDeviceToken(): string | null {
  try {
    return localStorage.getItem(DEVICE_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setBiometricDeviceToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(DEVICE_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(DEVICE_TOKEN_KEY);
    }
  } catch {
    // storage unavailable
  }
}

export function isBiometricSecureContext(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.isSecureContext) &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function httpsUpgradeUrl(): string | null {
  if (typeof window === "undefined") return null;
  const { protocol, hostname, pathname } = window.location;
  if (protocol === "https:" || hostname === "localhost" || hostname === "127.0.0.1") {
    return null;
  }
  return `https://${hostname}:8443${pathname}`;
}

export function loadFaceModels(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = (async () => {
      const faceapi = await import("@vladmandic/face-api");
      const tfBackend = faceapi.tf as unknown as {
        setBackend?: (name: string) => Promise<unknown>;
        ready?: () => Promise<void>;
      };
      try {
        await tfBackend.setBackend?.("webgl");
      } catch {
        await tfBackend.setBackend?.("cpu");
      }
      await tfBackend.ready?.();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
        faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
        faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
      ]);
      return faceapi;
    })().catch((err) => {
      faceApiPromise = null;
      throw err;
    });
  }
  return faceApiPromise;
}

export function openUserMedia({
  video = true,
  audio = false,
}: { video?: boolean; audio?: boolean } = {}): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: video
      ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }
      : false,
    audio: audio
      ? { echoCancellation: true, noiseSuppression: true, autoGainControl: false }
      : false,
  });
}

export function stopUserMedia(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

function pointDist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export async function detectFaceFrame(
  faceapi: FaceApiModule,
  video: HTMLVideoElement | null,
): Promise<FaceDetectionFrame | null> {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null;
  }
  const res = await faceapi
    .detectSingleFace(
      video,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }),
    )
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (!res) return null;

  const mouth = res.landmarks.getMouth();
  const mar = pointDist(mouth[14], mouth[18]) / Math.max(1, pointDist(mouth[0], mouth[6]));
  const box = res.detection.box;

  return {
    descriptor: Array.from(res.descriptor),
    score: res.detection.score,
    box: {
      x: box.x / video.videoWidth,
      y: box.y / video.videoHeight,
      w: box.width / video.videoWidth,
      h: box.height / video.videoHeight,
    },
    mar,
  };
}

export function averageFaceDescriptors(list: number[][]): number[] {
  const n = list.length || 1;
  const out = new Array<number>(128).fill(0);
  for (const desc of list) {
    desc.forEach((v, i) => {
      out[i] += v / n;
    });
  }
  return out;
}

const N_MEL = 26;
const N_MFCC = 13;

function buildMelFilterbank(nBins: number, sr: number): Float32Array[] {
  const hz2mel = (h: number) => 2595 * Math.log10(1 + h / 700);
  const mel2hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
  const lo = hz2mel(80);
  const hi = hz2mel(Math.min(7600, sr / 2 - 100));
  const pts = Array.from(
    { length: N_MEL + 2 },
    (_, i) => mel2hz(lo + ((hi - lo) * i) / (N_MEL + 1)),
  );
  const bins = pts.map((h) => Math.floor((h / (sr / 2)) * (nBins - 1)));
  return Array.from({ length: N_MEL }, (_, m) => {
    const w = new Float32Array(nBins);
    for (let k = bins[m]; k < bins[m + 1]; k++) {
      w[k] = (k - bins[m]) / Math.max(1, bins[m + 1] - bins[m]);
    }
    for (let k = bins[m + 1]; k <= bins[m + 2]; k++) {
      w[k] = (bins[m + 2] - k) / Math.max(1, bins[m + 2] - bins[m + 1]);
    }
    return w;
  });
}

const DCT_BASIS = Array.from({ length: N_MFCC }, (_, k) =>
  Float32Array.from({ length: N_MEL }, (_, n) =>
    Math.cos((Math.PI / N_MEL) * (n + 0.5) * k),
  ),
);

function detectPitchHz(buf: Float32Array, sr: number): number | null {
  const step = 3;
  const n = Math.floor(buf.length / step);
  if (n < 16) return null;
  const x = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    x[i] = buf[i * step];
    mean += x[i] / n;
  }
  for (let i = 0; i < n; i++) x[i] -= mean;

  const fs = sr / step;
  const minLag = Math.floor(fs / 400);
  const maxLag = Math.min(n - 1, Math.ceil(fs / 60));
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 += x[i] * x[i];
  if (e0 <= 0) return null;

  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += x[i] * x[i + lag];
    const corr = s / e0;
    if (corr > best) {
      best = corr;
      bestLag = lag;
    }
  }
  return best > 0.45 && bestLag ? fs / bestLag : null;
}

export function createVoiceAnalyzer(
  stream: MediaStream,
  onFrame: (frame: VoiceLiveFrame) => void,
) {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  an.smoothingTimeConstant = 0;
  src.connect(an);

  const sr = ctx.sampleRate;
  const nBins = an.frequencyBinCount;
  const fb = buildMelFilterbank(nBins, sr);
  const timeBuf = new Float32Array(an.fftSize);
  const freqBuf = new Float32Array(nBins);
  const bandEdges = Array.from({ length: 33 }, (_, i) =>
    Math.floor(((80 * (8000 / 80) ** (i / 32)) / (sr / 2)) * nBins),
  );

  let noise = 0.004;
  let rec: {
    mfcc: number[][];
    pitches: number[];
    frames: number;
    t0: number;
  } | null = null;
  let raf = 0;
  let last = 0;

  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    if (t - last < 33) return;
    last = t;

    an.getFloatTimeDomainData(timeBuf);
    an.getFloatFrequencyData(freqBuf);

    let rms = 0;
    for (let i = 0; i < timeBuf.length; i++) rms += timeBuf[i] * timeBuf[i];
    rms = Math.sqrt(rms / timeBuf.length);

    const voicedLvl = rms > Math.max(0.01, noise * 3);
    if (!voicedLvl) noise = noise * 0.95 + rms * 0.05;
    const pitch = voicedLvl ? detectPitchHz(timeBuf, sr) : null;
    const voiced = voicedLvl && pitch !== null;

    const bands: number[] = [];
    for (let b = 0; b < 32; b++) {
      let mx = -140;
      for (
        let k = bandEdges[b];
        k <= Math.max(bandEdges[b], bandEdges[b + 1] - 1);
        k++
      ) {
        mx = Math.max(mx, freqBuf[k] ?? -140);
      }
      bands.push(Math.max(0, Math.min(1, (mx + 100) / 70)));
    }

    if (rec && voiced && pitch != null) {
      const logE = fb.map((w) => {
        let e = 0;
        for (let k = 0; k < nBins; k++) {
          if (w[k]) e += w[k] * 10 ** (freqBuf[k] / 10);
        }
        return Math.log(e + 1e-10);
      });
      const coeff = DCT_BASIS.map((row) =>
        row.reduce((s, v, n) => s + v * logE[n], 0),
      );
      rec.mfcc.push(coeff);
      rec.pitches.push(pitch);
    }
    if (rec) rec.frames += 1;

    onFrame({ level: Math.min(1, rms * 12), voiced, pitch, bands });
  };
  raf = requestAnimationFrame(tick);

  return {
    start() {
      rec = { mfcc: [], pitches: [], frames: 0, t0: performance.now() };
    },
    stop(): VoiceFeaturesSample {
      const r = rec;
      rec = null;
      if (!r || r.mfcc.length < 5) {
        return { voiced_s: 0, frames: r?.frames ?? 0 };
      }
      const n = r.mfcc.length;
      const mean = Array.from(
        { length: N_MFCC },
        (_, k) => r.mfcc.reduce((s, c) => s + c[k], 0) / n,
      );
      const std = mean.map((m, k) =>
        Math.sqrt(r.mfcc.reduce((s, c) => s + (c[k] - m) ** 2, 0) / n),
      );
      const sortedPitches = [...r.pitches].sort((a, b) => a - b);
      return {
        mfcc_mean: mean.map((v) => +v.toFixed(4)),
        mfcc_std: std.map((v) => +v.toFixed(4)),
        pitch_hz: +sortedPitches[Math.floor(sortedPitches.length / 2)].toFixed(1),
        voiced_s: +(
          (n / Math.max(1, r.frames)) *
          ((performance.now() - r.t0) / 1000)
        ).toFixed(2),
        frames: r.frames,
      };
    },
    close() {
      cancelAnimationFrame(raf);
      try {
        src.disconnect();
      } catch {
        // already disconnected
      }
      void ctx.close();
    },
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function createSpeechRecognizer(lang = "es-CL") {
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!SR) return null;

  const rec = new SR();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  let text = "";
  let interim = "";
  let listener: ((text: string) => void) | null = null;

  rec.onresult = (e) => {
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) text += ` ${e.results[i][0].transcript}`;
      else interim += ` ${e.results[i][0].transcript}`;
    }
    listener?.((text + interim).trim());
  };
  rec.onerror = () => {};

  return {
    start(onText?: (t: string) => void) {
      listener = onText ?? null;
      text = "";
      try {
        rec.start();
      } catch {
        // already started
      }
    },
    stop(): Promise<string> {
      return new Promise((resolve) => {
        const done = () => resolve((text + interim).trim());
        rec.onend = done;
        try {
          rec.stop();
        } catch {
          done();
        }
        window.setTimeout(done, 1200);
      });
    },
  };
}

export function speakPrompt(text: string, maxMs = 6000): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof speechSynthesis === "undefined") {
        resolve();
        return;
      }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "es-CL";
      const voice = speechSynthesis
        .getVoices()
        .find((x) => x.lang?.toLowerCase().startsWith("es"));
      if (voice) u.voice = voice;
      u.rate = 1.02;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      window.setTimeout(() => resolve(), maxMs);
    } catch {
      resolve();
    }
  });
}
