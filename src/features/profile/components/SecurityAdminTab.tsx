import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconPlus } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label, Modal } from "@/components/ui";
import { DataTableWidget } from "@/components/widgets";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate } from "@/utils/format";
import {
  useAuthAccessLog,
  useBiometricThresholds,
  useManagedUsers,
  useProfileMutations,
} from "../hooks/useProfile";
import { PROFILE_USERS_KEY, profileService } from "../services/profile.service";
import type {
  AnalyzerManagedUser,
  BiometricThresholdsConfig,
} from "../types/profile.types";

const pct = (v?: number | null) => (v == null ? "" : `${Math.round(v * 100)}%`);

interface ThresholdsDraft {
  face_max_dist: string;
  voice_max_z: string;
  phrase_min: string;
  mouth_motion_min: string;
  require_voice: boolean;
  require_liveness: boolean;
}

/** Admin-only user management, biometric threshold tuning, and access log viewer. */
export function SecurityAdminTab({ currentUserId }: { currentUserId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const usersQuery = useManagedUsers(true);
  const thresholdsQuery = useBiometricThresholds(true);
  const logQuery = useAuthAccessLog(true);
  const { saveThresholds } = useProfileMutations();

  const [thDraft, setThDraft] = useState<ThresholdsDraft | null>(null);
  const [editing, setEditing] = useState<{
    id?: string;
    email: string;
    name: string;
    role: string;
    password: string;
    active: boolean;
  } | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const th: ThresholdsDraft | null =
    thDraft ??
    (thresholdsQuery.data
      ? {
          face_max_dist: String(thresholdsQuery.data.face_max_dist),
          voice_max_z: String(thresholdsQuery.data.voice_max_z),
          phrase_min: String(thresholdsQuery.data.phrase_min),
          mouth_motion_min: String(thresholdsQuery.data.mouth_motion_min),
          require_voice: Boolean(thresholdsQuery.data.require_voice),
          require_liveness: Boolean(thresholdsQuery.data.require_liveness),
        }
      : null);

  const thInvalid =
    !th ||
    [th.face_max_dist, th.voice_max_z, th.phrase_min, th.mouth_motion_min].some(
      (v) => !v.trim() || !Number.isFinite(Number(v)),
    );

  const handleSaveThresholds = () => {
    if (!th || thInvalid) return;
    const payload: BiometricThresholdsConfig = {
      face_max_dist: Number(th.face_max_dist),
      voice_max_z: Number(th.voice_max_z),
      phrase_min: Number(th.phrase_min),
      mouth_motion_min: Number(th.mouth_motion_min),
      require_voice: th.require_voice,
      require_liveness: th.require_liveness,
    };
    saveThresholds.mutate(payload, {
      onSuccess: () => setThDraft(null),
    });
  };

  const saveUser = async () => {
    if (!editing) return;
    setSavingUser(true);
    try {
      if (editing.id) {
        await profileService.updateUser(editing.id, {
          name: editing.name,
          role: editing.role,
          active: editing.active,
          password: editing.password || undefined,
        });
        toast.success("Usuario actualizado");
      } else {
        await profileService.createUser({
          email: editing.email,
          name: editing.name,
          role: editing.role,
          password: editing.password,
        });
        toast.success("Usuario creado");
      }
      await qc.invalidateQueries({ queryKey: PROFILE_USERS_KEY });
      setEditing(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "No se pudo guardar usuario"));
    } finally {
      setSavingUser(false);
    }
  };

  const clearUserBiometrics = async (uid: string) => {
    try {
      await profileService.updateUser(uid, { clear_face: true, clear_voice: true });
      await qc.invalidateQueries({ queryKey: PROFILE_USERS_KEY });
      toast.success("Biometría del usuario borrada");
    } catch (err) {
      toast.error(getErrorMessage(err, "Error limpiando biometría"));
    }
  };

  const users = usersQuery.data ?? [];
  const logs = logQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-foreground p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-primary">Usuarios del analizador</h3>
          <Button
            type="button"
            size="sm"
            variant="solid"
            leftIcon={<IconPlus size={14} />}
            onClick={() =>
              setEditing({
                email: "",
                name: "",
                role: "operador",
                password: "",
                active: true,
              })
            }
          >
            Nuevo usuario
          </Button>
        </div>

        {usersQuery.isError && (
          <Alert variant="error">
            {getErrorMessage(usersQuery.error, "No se pudieron cargar usuarios")}
          </Alert>
        )}

        <DataTableWidget
          data={users}
          pageSize={10}
          onRowClick={(u: AnalyzerManagedUser) =>
            setEditing({
              id: u.id,
              email: u.email,
              name: u.name,
              role: u.role,
              active: u.active,
              password: "",
            })
          }
          columns={[
            { key: "email", header: "Correo" },
            { key: "name", header: "Nombre" },
            { key: "role", header: "Rol" },
            { key: "active", header: "Activo", render: (v) => (v ? "sí" : "no") },
            { key: "face_enrolled", header: "Rostro", render: (v) => (v ? "sí" : "no") },
            { key: "voice_enrolled", header: "Voz", render: (v) => (v ? "sí" : "no") },
            {
              key: "last_login_at",
              header: "Último ingreso",
              render: (v) => fmtDate(v as number | null),
            },
          ]}
        />
      </div>

      {thresholdsQuery.isError && (
        <Alert variant="error">No se pudieron cargar los umbrales biométricos.</Alert>
      )}

      {th && (
        <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">Umbrales biométricos</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="th-face">Distancia facial máx.</Label>
              <Input
                id="th-face"
                type="text"
                inputMode="decimal"
                value={th.face_max_dist}
                onChange={(e) =>
                  setThDraft({ ...th, face_max_dist: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="th-voice">Desvío de voz máx.</Label>
              <Input
                id="th-voice"
                type="text"
                inputMode="decimal"
                value={th.voice_max_z}
                onChange={(e) =>
                  setThDraft({ ...th, voice_max_z: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="th-phrase">Fracción mínima oída</Label>
              <Input
                id="th-phrase"
                type="text"
                inputMode="decimal"
                value={th.phrase_min}
                onChange={(e) =>
                  setThDraft({ ...th, phrase_min: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="th-mouth">Movimiento boca mín.</Label>
              <Input
                id="th-mouth"
                type="text"
                inputMode="decimal"
                value={th.mouth_motion_min}
                onChange={(e) =>
                  setThDraft({ ...th, mouth_motion_min: e.target.value })
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <Checkbox
              checked={th.require_voice}
              onChange={(e) => setThDraft({ ...th, require_voice: e.target.checked })}
              label="Exigir voz"
            />
            <Checkbox
              checked={th.require_liveness}
              onChange={(e) => setThDraft({ ...th, require_liveness: e.target.checked })}
              label="Exigir vivacidad"
            />
          </div>

          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={thInvalid || saveThresholds.isPending}
            isLoading={saveThresholds.isPending}
            onClick={handleSaveThresholds}
          >
            Guardar umbrales
          </Button>
        </div>
      )}

      {logQuery.isError && (
        <Alert variant="error">No se pudo cargar la bitácora de accesos.</Alert>
      )}

      <DataTableWidget
        title="Bitácora de accesos"
        data={logs}
        pageSize={10}
        columns={[
          { key: "at", header: "Fecha", render: (v) => fmtDate(v as number) },
          { key: "email", header: "Correo" },
          { key: "method", header: "Método" },
          { key: "ok", header: "Resultado", render: (v) => (v ? "ok" : "rechazado") },
          {
            key: "detail",
            header: "Rostro / Voz",
            render: (_, row) => {
              const f = pct(row.detail?.face?.match);
              const v = pct(row.detail?.voice?.match);
              return f || v ? `${f || "—"} / ${v || "—"}` : "—";
            },
          },
          { key: "ip", header: "IP", render: (v) => String(v || "—") },
        ]}
      />

      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={editing.id ? `Editar ${editing.email}` : "Nuevo usuario"}
          size="sm"
        >
          <div className="space-y-3 text-xs">
            {!editing.id && (
              <div>
                <Label htmlFor="usr-email">Correo</Label>
                <Input
                  id="usr-email"
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                />
              </div>
            )}
            <div>
              <Label htmlFor="usr-name">Nombre</Label>
              <Input
                id="usr-name"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="usr-role">Rol</Label>
              <select
                id="usr-role"
                value={editing.role}
                disabled={editing.id === currentUserId}
                onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
              >
                <option value="admin">Administrador</option>
                <option value="operador">Operador</option>
                <option value="lector">Solo lectura</option>
              </select>
            </div>
            <div>
              <Label htmlFor="usr-pass">
                {editing.id ? "Nueva contraseña (opcional)" : "Contraseña"}
              </Label>
              <Input
                id="usr-pass"
                type="password"
                autoComplete="new-password"
                value={editing.password}
                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
              />
            </div>
            {editing.id && editing.id !== currentUserId && (
              <Checkbox
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                label="Activo"
              />
            )}
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              {editing.id && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void clearUserBiometrics(editing.id!)}
                >
                  Borrar rostro y voz
                </Button>
              )}
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="solid"
                  isLoading={savingUser}
                  onClick={() => void saveUser()}
                >
                  Guardar
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
