import { useState } from "react";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label, Modal } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useConnectionActions } from "../hooks/useSources";
import { sourcesService } from "../services/sources.service";
import type {
  ConnectionPayload,
  ConnectionRecord,
  ConnectionTestResult,
  EnginesMap,
} from "../types/sources.types";
import { TestResultPanel } from "./TestResultPanel";

export interface ConnectionFormModalProps {
  open: boolean;
  initial: ConnectionRecord | null;
  engines: EnginesMap;
  onClose: () => void;
}

/** Modal form to create or edit SQL/MongoDB connections including SSL, SSH, and `_src_*` profile metadata. */
export function ConnectionFormModal({
  open,
  initial,
  engines,
  onClose,
}: ConnectionFormModalProps) {
  const { save } = useConnectionActions();

  const [name, setName] = useState(initial?.name ?? "");
  const [engine, setEngine] = useState(initial?.engine ?? "mysql");
  const [profile, setProfile] = useState(initial?.profile ?? "default");
  const [host, setHost] = useState(initial?.host ?? "");
  const [port, setPort] = useState(initial?.port ? String(initial.port) : "");
  const [database, setDatabase] = useState(initial?.database ?? "");
  const [username, setUsername] = useState(initial?.username ?? "");
  const [password, setPassword] = useState("");
  const [schema, setSchema] = useState(initial?.options?.schema ?? "");
  const [authSource, setAuthSource] = useState(initial?.options?.auth_source ?? "");
  const [uri, setUri] = useState(initial?.options?.uri ?? "");
  const [replicaSet, setReplicaSet] = useState(initial?.options?.replica_set ?? "");
  const [readOnly, setReadOnly] = useState(initial?.options?.read_only ?? true);
  const [ssl, setSsl] = useState(initial?.options?.ssl ?? false);
  const [sslCa, setSslCa] = useState(initial?.options?.ssl_ca ?? "");
  const [sshEnabled, setSshEnabled] = useState(initial?.options?.ssh?.enabled ?? false);
  const [sshHost, setSshHost] = useState(initial?.options?.ssh?.host ?? "");
  const [sshPort, setSshPort] = useState(
    initial?.options?.ssh?.port ? String(initial.options.ssh.port) : "22",
  );
  const [sshUser, setSshUser] = useState(initial?.options?.ssh?.username ?? "");
  const [sshPassword, setSshPassword] = useState("");
  const [sshKeyPath, setSshKeyPath] = useState(
    initial?.options?.ssh?.private_key_path ?? "",
  );
  const [tagsText, setTagsText] = useState(
    Array.isArray(initial?.tags) ? initial.tags.join(", ") : String(initial?.tags ?? ""),
  );
  const [metaEntries, setMetaEntries] = useState<Array<[string, string]>>(() =>
    Object.entries(initial?.metadata ?? {}).map(([k, v]) => [k, String(v)]),
  );
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSqlite = engine === "sqlite";
  const isMongo = engine === "mongodb";
  const engineMeta = engines[engine];

  const buildPayload = (): ConnectionPayload => {
    const metadata: Record<string, unknown> = {};
    for (const [k, v] of metaEntries) {
      const key = k.trim();
      if (!key) continue;
      const num = Number(v);
      metadata[key] = v !== "" && !Number.isNaN(num) ? num : v;
    }

    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      id: initial?.id,
      name: name.trim(),
      engine,
      profile: profile.trim() || "default",
      host: host.trim() || null,
      port: port.trim() ? Number(port) : null,
      database: database.trim() || null,
      username: username.trim() || null,
      password: password || undefined,
      tags,
      metadata,
      options: {
        read_only: readOnly,
        ssl,
        ssl_ca: sslCa.trim() || undefined,
        schema: schema.trim() || undefined,
        auth_source: authSource.trim() || undefined,
        uri: uri.trim() || undefined,
        replica_set: replicaSet.trim() || undefined,
        ssh: {
          enabled: sshEnabled,
          host: sshHost.trim() || undefined,
          port: sshPort.trim() ? Number(sshPort) : 22,
          username: sshUser.trim() || undefined,
          password: sshPassword || undefined,
          private_key_path: sshKeyPath.trim() || undefined,
        },
      },
    };
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    try {
      const res = await sourcesService.testUnsavedConnection(buildPayload());
      setTestResult(res);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo probar la conexión"));
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({ id: initial?.id, payload: buildPayload() });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Error guardando conexión"));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial?.id ? `Editar: ${initial.name}` : "Nueva conexión"}
      subtitle="Credenciales cifradas en el servidor analizador."
      size="lg"
    >
      <div className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="conn-name">Nombre</Label>
            <Input
              id="conn-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Radar Norte"
            />
          </div>
          <div>
            <Label htmlFor="conn-engine">Motor</Label>
            <select
              id="conn-engine"
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-primary focus:outline-none"
            >
              {Object.entries(engines).map(([key, def]) => (
                <option key={key} value={key}>
                  {def.label}
                </option>
              ))}
              {!engines[engine] && <option value={engine}>{engine}</option>}
            </select>
          </div>
          <div>
            <Label htmlFor="conn-profile">Perfil / entorno</Label>
            <Input
              id="conn-profile"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              placeholder="produccion, sitio-norte"
            />
          </div>
        </div>

        {isSqlite ? (
          <div>
            <Label htmlFor="conn-sqlite">Ruta del archivo SQLite</Label>
            <Input
              id="conn-sqlite"
              value={database}
              onChange={(e) => setDatabase(e.target.value)}
              placeholder="/ruta/base.db"
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Label htmlFor="conn-host">Host (IP o DNS)</Label>
              <Input
                id="conn-host"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="10.20.7.93 · db.ejemplo.com"
              />
            </div>
            <div>
              <Label htmlFor="conn-port">Puerto</Label>
              <Input
                id="conn-port"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder={engineMeta?.default_port ? String(engineMeta.default_port) : ""}
              />
            </div>
            <div>
              <Label htmlFor="conn-db">Base de datos</Label>
              <Input
                id="conn-db"
                value={database}
                onChange={(e) => setDatabase(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="conn-user">Usuario</Label>
              <Input
                id="conn-user"
                value={username}
                autoComplete="off"
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="conn-pass">Contraseña</Label>
              <Input
                id="conn-pass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={initial?.has_password ? "•••••• (sin cambios)" : ""}
              />
            </div>
            {(engine === "postgresql" || engine === "mssql") && (
              <div>
                <Label htmlFor="conn-schema">Esquema por defecto</Label>
                <Input
                  id="conn-schema"
                  value={schema}
                  onChange={(e) => setSchema(e.target.value)}
                  placeholder={engine === "postgresql" ? "public" : "dbo"}
                />
              </div>
            )}
            {isMongo && (
              <div>
                <Label htmlFor="conn-authsrc">authSource</Label>
                <Input
                  id="conn-authsrc"
                  value={authSource}
                  onChange={(e) => setAuthSource(e.target.value)}
                  placeholder="admin"
                />
              </div>
            )}
          </div>
        )}

        {isMongo && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="conn-uri">URI completa (opcional, reemplaza host/puerto)</Label>
              <Input
                id="conn-uri"
                value={uri}
                onChange={(e) => setUri(e.target.value)}
                placeholder="mongodb://admin:pass@host:27017/?authSource=admin"
              />
            </div>
            <div>
              <Label htmlFor="conn-rs">Replica set (opcional)</Label>
              <Input
                id="conn-rs"
                value={replicaSet}
                onChange={(e) => setReplicaSet(e.target.value)}
              />
            </div>
          </div>
        )}

        {!isSqlite && (
          <div className="space-y-3 rounded-lg border border-border bg-foreground/60 p-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-primary">
              <Checkbox
                checked={readOnly}
                onChange={(e) => setReadOnly(e.target.checked)}
                label="Solo lectura (origen protegido)"
              />
              <Checkbox
                checked={ssl}
                onChange={(e) => setSsl(e.target.checked)}
                label="SSL/TLS"
              />
              <Checkbox
                checked={sshEnabled}
                onChange={(e) => setSshEnabled(e.target.checked)}
                label="Túnel SSH (bastión)"
              />
            </div>
            {ssl && (
              <Input
                value={sslCa}
                onChange={(e) => setSslCa(e.target.value)}
                placeholder="Ruta certificado CA (opcional)"
              />
            )}
            {sshEnabled && (
              <div className="grid gap-2 sm:grid-cols-4">
                <Input
                  value={sshHost}
                  onChange={(e) => setSshHost(e.target.value)}
                  placeholder="Host SSH"
                />
                <Input
                  value={sshPort}
                  onChange={(e) => setSshPort(e.target.value)}
                  placeholder="22"
                />
                <Input
                  value={sshUser}
                  onChange={(e) => setSshUser(e.target.value)}
                  placeholder="Usuario SSH"
                />
                <Input
                  type="password"
                  value={sshPassword}
                  onChange={(e) => setSshPassword(e.target.value)}
                  placeholder={
                    initial?.options?.ssh?.has_password
                      ? "•••••• (sin cambios)"
                      : "Contraseña SSH"
                  }
                />
                <div className="sm:col-span-4">
                  <Input
                    value={sshKeyPath}
                    onChange={(e) => setSshKeyPath(e.target.value)}
                    placeholder="Ruta llave privada (opcional)"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2 rounded-lg border border-border bg-foreground/60 p-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-semibold text-primary">
                Valores del perfil (`_src_*`)
              </h4>
              <p className="text-[11px] text-secondary">
                Se agregan al importar si activas enriquecimiento.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconPlus size={13} />}
              onClick={() => setMetaEntries((prev) => [...prev, ["", ""]])}
            >
              Agregar valor
            </Button>
          </div>
          {metaEntries.map(([k, v], idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <Input
                value={k}
                placeholder="clave (sitio, lat, lon)"
                onChange={(e) =>
                  setMetaEntries((prev) =>
                    prev.map((row, i) => (i === idx ? [e.target.value, row[1]] : row)),
                  )
                }
              />
              <Input
                value={v}
                placeholder="valor"
                onChange={(e) =>
                  setMetaEntries((prev) =>
                    prev.map((row, i) => (i === idx ? [row[0], e.target.value] : row)),
                  )
                }
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMetaEntries((prev) => prev.filter((_, i) => i !== idx))}
              >
                <IconTrash size={14} />
              </Button>
            </div>
          ))}
          <Input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Etiquetas separadas por coma (ej: radar, produccion)"
          />
        </div>

        <TestResultPanel result={testResult} />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button type="button" variant="outline" isLoading={testing} onClick={() => void handleTest()}>
            Probar conexión
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="solid"
              disabled={!name.trim() || save.isPending}
              isLoading={save.isPending}
              onClick={() => void handleSave()}
            >
              Guardar
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
