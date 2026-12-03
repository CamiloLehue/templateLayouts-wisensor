import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconCamera, IconMicrophone, IconTrash } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { ANALYZER_AUTH_QUERY_KEY } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  useBiometricCapture,
  type BiometricRecordingResult,
} from "../hooks/useBiometricCapture";
import {
  getBiometricDeviceToken,
  httpsUpgradeUrl,
  isBiometricSecureContext,
  setBiometricDeviceToken,
  speakPrompt,
} from "../services/biometrics";
import { PROFILE_DEVICES_KEY, profileService } from "../services/profile.service";
import type { BiometricVerifyResult } from "../types/profile.types";
import { BiometricMeter, FaceView, VoiceScope } from "./BioCaptureWidgets";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const pct = (v?: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);

type EnrollStep =
  | "intro"
  | "face"
  | "face-capturing"
  | "voice"
  | "voice-recording"
  | "save"
  | "saving"
  | "test"
  | "testing";

/** Face & voice biometric enrollment wizard + liveness/match tester. */
export function BiometricEnrollCard({
  userName,
}: {
  userName: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const bio = useBiometricCapture();

  const [step, setStep] = useState<EnrollStep>("intro");
  const [faceSamples, setFaceSamples] = useState<number[][]>([]);
  const [rounds, setRounds] = useState<BiometricRecordingResult[]>([]);
  const [phrase, setPhrase] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [heard, setHeard] = useState("");
  const [testResult, setTestResult] = useState<BiometricVerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const totalRounds = 3;

  if (!isBiometricSecureContext()) {
    const url = httpsUpgradeUrl();
    return (
      <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
        <h3 className="text-sm font-semibold text-primary">Rostro y voz</h3>
        <p className="text-secondary">
          El registro biométrico requiere cámara y micrófono en contexto seguro (HTTPS o localhost).
        </p>
        {url && (
          <a
            href={url}
            className="inline-flex items-center rounded-lg bg-contrast px-3 py-1.5 text-xs font-medium text-contrast-100"
          >
            Abrir versión segura
          </a>
        )}
      </div>
    );
  }

  const startCamera = async () => {
    setError(null);
    const ok = await bio.start({ audio: true });
    if (ok) setStep("face");
  };

  const captureFace = async () => {
    const collected: number[][] = [];
    setStep("face-capturing");
    const t0 = Date.now();
    while (collected.length < 6 && Date.now() - t0 < 20_000) {
      const f = bio.faceRef.current;
      if (f && f.score > 0.75) {
        collected.push(f.descriptor);
      }
      setFaceSamples([...collected]);
      await sleep(450);
    }
    if (collected.length < 3) {
      toast.error("No se logró capturar bien el rostro; mejora la iluminación");
      setStep("face");
      return;
    }
    setStep("voice");
    void speakPrompt("Perfecto. Ahora lee en voz alta cada frase en pantalla.");
  };

  const recordVoiceRound = async () => {
    try {
      const ch = await profileService.newChallenge();
      setPhrase(ch.phrase);
      setHeard("");
      setStep("voice-recording");
      await sleep(900);
      const rec = await bio.record(ch.seconds ?? 5, {
        onTick: setProgress,
        onText: setHeard,
      });
      if (!rec.voice || rec.voice.voiced_s < 1.5) {
        toast.error("Se escuchó poca voz; lee la frase completa");
        setStep("voice");
        return;
      }
      const next = [...rounds, rec];
      setRounds(next);
      setStep(next.length >= totalRounds ? "save" : "voice");
    } catch (err) {
      setError(getErrorMessage(err, "Error obteniendo desafío biométrico"));
      setStep("voice");
    }
  };

  const saveBiometrics = async () => {
    setStep("saving");
    setError(null);
    try {
      const descriptors = [
        ...faceSamples,
        ...rounds
          .filter((r): r is BiometricRecordingResult & { descriptor: number[] } =>
            Boolean(r.descriptor),
          )
          .map((r) => r.descriptor),
      ];
      await profileService.enrollFace(descriptors);
      await profileService.enrollVoice(
        rounds
          .filter((r) => Boolean(r.voice))
          .map((r) => r.voice!),
      );
      if (!getBiometricDeviceToken()) {
        const dev = await profileService.trustDevice(navigator.userAgent.slice(0, 120));
        setBiometricDeviceToken(dev.token);
      }
      await qc.invalidateQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
      await qc.invalidateQueries({ queryKey: PROFILE_DEVICES_KEY });
      toast.success("Rostro y voz vinculados a este dispositivo");
      void speakPrompt(`Listo ${userName.split(" ")[0]}. Rostro y voz vinculados.`);
      setStep("test");
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo guardar el registro biométrico"));
      setStep("intro");
      setRounds([]);
      setFaceSamples([]);
    }
  };

  const runVerificationTest = async () => {
    setStep("testing");
    try {
      const ch = await profileService.newChallenge();
      setPhrase(ch.phrase);
      const rec = await bio.record(ch.seconds ?? 5, {
        onTick: setProgress,
        onText: setHeard,
      });
      const res = await profileService.verifySample(rec.descriptor, rec.voice);
      setTestResult({
        ...res,
        liveness: {
          ok: rec.liveness.mouth_motion >= 0.02,
          mouth_motion: rec.liveness.mouth_motion,
          face_frames: rec.liveness.face_frames,
        },
      });
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo verificar muestra"));
    } finally {
      setStep("test");
    }
  };

  const clearOwnBiometrics = async () => {
    try {
      await profileService.clearBiometrics({ face: true, voice: true });
      await qc.invalidateQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
      toast.success("Datos biométricos eliminados");
    } catch (err) {
      toast.error(getErrorMessage(err, "Error limpiando biometría"));
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-foreground p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary">Vincular rostro y voz</h2>
        <div className="flex items-center gap-2">
          {bio.status === "ready" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                bio.stop();
                setStep("intro");
              }}
            >
              Cerrar cámara
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={<IconTrash size={13} />}
            onClick={() => void clearOwnBiometrics()}
          >
            Borrar mi biometría
          </Button>
        </div>
      </div>

      {(error || bio.error) && <Alert variant="error">{error || bio.error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-2">
          <FaceView bio={bio} label={bio.face ? pct(bio.face.score) : null} />
          {bio.status === "ready" && <VoiceScope bio={bio} height={88} />}
        </div>

        <div className="space-y-3">
          {step === "intro" && (
            <>
              <p className="text-secondary">
                Se tomarán capturas de tu rostro y luego leerás 3 frases de 5 segundos. Solo se guardan vectores numéricos cifrados en el servidor (nunca fotos ni audio).
              </p>
              <Button
                type="button"
                variant="solid"
                leftIcon={<IconCamera size={15} />}
                onClick={() => void startCamera()}
              >
                Comenzar captura
              </Button>
            </>
          )}

          {step === "face" && (
            <>
              <p className="text-primary">
                Mira de frente a la cámara con buena luz y mueve levemente la cabeza durante la captura.
              </p>
              <Button
                type="button"
                variant="solid"
                disabled={!bio.face}
                onClick={() => void captureFace()}
              >
                Capturar rostro
              </Button>
            </>
          )}

          {step === "face-capturing" && (
            <BiometricMeter
              label="Capturas del rostro"
              value={faceSamples.length / 6}
              display={`${faceSamples.length}/6`}
              ok={faceSamples.length >= 3}
            />
          )}

          {(step === "voice" || step === "voice-recording") && (
            <div className="space-y-3">
              <BiometricMeter
                label="Frases leídas"
                value={rounds.length / totalRounds}
                display={`${rounds.length}/${totalRounds}`}
                ok={rounds.length >= totalRounds}
              />
              {step === "voice-recording" && phrase && (
                <div className="space-y-2 rounded-lg border border-border bg-background p-3">
                  <p className="text-sm font-semibold text-primary">«{phrase}»</p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground">
                    <div
                      className="h-full bg-cyan-500 transition-all"
                      style={{ width: `${progress * 100}%` }}
                    />
                  </div>
                  {heard && <p className="text-[11px] text-secondary">Oído: {heard}</p>}
                </div>
              )}
              <BiometricMeter
                label="Nivel de voz"
                value={bio.voice.level}
                display={
                  bio.voice.voiced && bio.voice.pitch
                    ? `${Math.round(bio.voice.pitch)} Hz`
                    : "silencio"
                }
                ok={bio.voice.voiced}
              />
              {step === "voice" && (
                <Button
                  type="button"
                  variant="solid"
                  leftIcon={<IconMicrophone size={15} />}
                  onClick={() => void recordVoiceRound()}
                >
                  Leer frase {rounds.length + 1}
                </Button>
              )}
            </div>
          )}

          {step === "save" && (
            <Button
              type="button"
              variant="solid"
              onClick={() => void saveBiometrics()}
            >
              Guardar y vincular este dispositivo
            </Button>
          )}

          {step === "saving" && <p className="text-secondary">Guardando vectores…</p>}

          {(step === "test" || step === "testing") && (
            <div className="space-y-3">
              <p className="text-secondary">
                Prueba la coincidencia leyendo una nueva frase de verificación.
              </p>
              {step === "testing" && phrase && (
                <div className="space-y-2 rounded-lg border border-border bg-background p-3">
                  <p className="text-sm font-semibold text-primary">«{phrase}»</p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground">
                    <div
                      className="h-full bg-cyan-500 transition-all"
                      style={{ width: `${progress * 100}%` }}
                    />
                  </div>
                  {heard && <p className="text-[11px] text-secondary">Oído: {heard}</p>}
                </div>
              )}
              {testResult && (
                <div className="space-y-2">
                  <BiometricMeter
                    label="Rostro"
                    value={testResult.face?.match}
                    display={pct(testResult.face?.match)}
                    ok={testResult.face?.ok}
                  />
                  <BiometricMeter
                    label="Voz"
                    value={testResult.voice?.match}
                    display={`${pct(testResult.voice?.match)} · ${testResult.voice?.pitch_hz ?? "—"} Hz`}
                    ok={testResult.voice?.ok}
                  />
                  <BiometricMeter
                    label="Vivacidad"
                    value={Math.min(1, (testResult.liveness?.mouth_motion ?? 0) / 0.06)}
                    display={String(testResult.liveness?.mouth_motion ?? 0)}
                    ok={testResult.liveness?.ok}
                  />
                </div>
              )}
              {step === "test" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={bio.status !== "ready"}
                  onClick={() => void runVerificationTest()}
                >
                  Probar coincidencia
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
