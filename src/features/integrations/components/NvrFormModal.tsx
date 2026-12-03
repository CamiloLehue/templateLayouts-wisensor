import { useState } from "react";
import { Button, Modal } from "@/components/ui";
import { useNvrActions } from "../hooks/useIntegrations";
import type { NvrConfig, NvrInput, NvrTestResponse } from "../types/integrations.types";

const EMPTY_NVR: NvrInput = {
  name: "",
  host: "",
  port: 80,
  scheme: "http",
  rtsp_port: 554,
  username: "admin",
  password: "",
  timezone: "America/Santiago",
  method: "http",
};

interface NvrFormModalProps {
  open: boolean;
  initial?: NvrConfig | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Accessible Dahua NVR create/edit & connectivity test modal. */
export function NvrFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: NvrFormModalProps) {
  const { create, update, testSaved, testPayload } = useNvrActions();

  const [form, setForm] = useState<NvrInput>(() => ({
    ...EMPTY_NVR,
    ...(initial
      ? {
          name: initial.name,
          host: initial.host,
          port: initial.port,
          scheme: initial.scheme,
          rtsp_port: initial.rtsp_port,
          username: initial.username ?? "admin",
          timezone: initial.timezone ?? "America/Santiago",
          method: initial.method,
        }
      : {}),
    password: "",
  }));

  const [testResult, setTestResult] = useState<NvrTestResponse | null>(null);

  const setField = <K extends keyof NvrInput>(key: K, value: NvrInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleTest = async () => {
    const normalized: NvrInput = {
      ...form,
      port: Number(form.port) || 80,
      rtsp_port: Number(form.rtsp_port) || 554,
    };
    const res =
      initial?.id && !form.password
        ? await testSaved.mutateAsync(initial.id)
        : await testPayload.mutateAsync(normalized);
    setTestResult(res);
  };

  const handleSave = async () => {
    const body: NvrInput = {
      ...form,
      name: form.name.trim(),
      host: form.host.trim(),
      port: Number(form.port) || 80,
      rtsp_port: Number(form.rtsp_port) || 554,
    };
    if (initial?.id) {
      await update.mutateAsync({ id: initial.id, payload: body });
    } else {
      await create.mutateAsync(body);
    }
    onSaved();
  };

  const busy =
    create.isPending ||
    update.isPending ||
    testSaved.isPending ||
    testPayload.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial?.id ? `Editar ${initial.name}` : "Nuevo NVR Dahua"}
    >
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-secondary">
          Nombre
          <input
            type="text"
            value={form.name}
            placeholder="NVR Centro Staines"
            onChange={(e) => setField("name", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          IP / host
          <input
            type="text"
            value={form.host}
            placeholder="10.20.30.40"
            onChange={(e) => setField("host", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Protocolo
          <select
            value={form.scheme}
            onChange={(e) => setField("scheme", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
          >
            <option value="http">http</option>
            <option value="https">https</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Puerto web
          <input
            type="number"
            value={form.port}
            onChange={(e) => setField("port", Number(e.target.value))}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Usuario
          <input
            type="text"
            value={form.username ?? ""}
            autoComplete="off"
            onChange={(e) => setField("username", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Clave {initial?.has_password ? "(vacío = mantener)" : ""}
          <input
            type="password"
            value={form.password ?? ""}
            autoComplete="new-password"
            onChange={(e) => setField("password", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Descarga
          <select
            value={form.method}
            onChange={(e) => setField("method", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
          >
            <option value="http">HTTP (loadfile.cgi)</option>
            <option value="rtsp">RTSP playback (ffmpeg)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Puerto RTSP
          <input
            type="number"
            value={form.rtsp_port}
            onChange={(e) => setField("rtsp_port", Number(e.target.value))}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary sm:col-span-2">
          Zona horaria del NVR
          <input
            type="text"
            value={form.timezone ?? ""}
            onChange={(e) => setField("timezone", e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-primary"
          />
        </label>
      </div>

      {testResult && (
        <div
          className={`mt-3 rounded-lg border p-3 text-xs ${
            testResult.ok
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {testResult.ok ? (
            <>
              <strong>Conectado</strong> en {testResult.ms ?? 0} ms ·{" "}
              {testResult.device?.deviceType || testResult.device?.type || "Dahua"}{" "}
              {testResult.device?.serialNumber || ""}
              {testResult.clock_offset_s !== undefined &&
                testResult.clock_offset_s !== null && (
                  <div>
                    Desfase de reloj: {testResult.clock_offset_s} s (compensado automáticamente)
                  </div>
                )}
              <div>
                {(testResult.channels ?? []).length} canales:{" "}
                {(testResult.channels ?? [])
                  .map((c) => c.name || c.channel)
                  .join(", ")}
              </div>
            </>
          ) : (
            <div>
              <strong>No conecta:</strong>{" "}
              <span className="font-mono">{testResult.error}</span>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || !form.host.trim()}
          onClick={() => void handleTest()}
        >
          Probar conexión
        </Button>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={busy || !form.name.trim() || !form.host.trim()}
            onClick={() => void handleSave()}
          >
            Guardar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
