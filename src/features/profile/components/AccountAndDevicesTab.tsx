import { useState, type FormEvent } from "react";
import { IconDeviceLaptop, IconTrash } from "@tabler/icons-react";
import { Button, Input, Label } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { fmtDate } from "@/utils/format";
import { useProfileMutations, useTrustedDevices } from "../hooks/useProfile";
import {
  getBiometricDeviceToken,
  setBiometricDeviceToken,
} from "../services/biometrics";

/** Display-name editor, password change form, and trusted biometric device manager. */
export function AccountAndDevicesTab({ initialName }: { initialName: string }) {
  const toast = useToast();
  const devicesQuery = useTrustedDevices();
  const { updateName, changePassword, trustDevice, revokeDevice } =
    useProfileMutations();

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? initialName;
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [hasLocalToken, setHasLocalToken] = useState(() =>
    Boolean(getBiometricDeviceToken()),
  );

  const handlePasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newPass || newPass !== confirmPass) return;
    changePassword.mutate(
      { current: curPass, next: newPass },
      {
        onSuccess: () => {
          setCurPass("");
          setNewPass("");
          setConfirmPass("");
        },
      },
    );
  };

  const linkCurrentDevice = () => {
    trustDevice.mutate(navigator.userAgent.slice(0, 120), {
      onSuccess: (dev) => {
        setBiometricDeviceToken(dev.token);
        setHasLocalToken(true);
        toast.success("Dispositivo vinculado");
      },
    });
  };

  const forgetLocal = () => {
    setBiometricDeviceToken(null);
    setHasLocalToken(false);
    toast.info("Vínculo local eliminado");
  };

  const devices = devicesQuery.data ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">Datos de cuenta</h3>
          <div>
            <Label htmlFor="prof-name">Nombre con el que el sistema te saluda</Label>
            <Input
              id="prof-name"
              value={name}
              onChange={(e) => setNameDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={!name.trim() || updateName.isPending}
            isLoading={updateName.isPending}
            onClick={() =>
              updateName.mutate(name.trim(), {
                onSuccess: () => setNameDraft(null),
              })
            }
          >
            Guardar nombre
          </Button>
        </div>

        <form
          onSubmit={handlePasswordSubmit}
          className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs"
        >
          <h3 className="text-sm font-semibold text-primary">Cambiar contraseña</h3>
          <div>
            <Label htmlFor="prof-cur-pass">Actual</Label>
            <Input
              id="prof-cur-pass"
              type="password"
              autoComplete="current-password"
              value={curPass}
              onChange={(e) => setCurPass(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="prof-new-pass">Nueva (mín. 8 caracteres)</Label>
            <Input
              id="prof-new-pass"
              type="password"
              autoComplete="new-password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="prof-conf-pass">Repetir</Label>
            <Input
              id="prof-conf-pass"
              type="password"
              autoComplete="new-password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
            />
          </div>
          {confirmPass && newPass !== confirmPass && (
            <p className="text-rose-500">Las contraseñas no coinciden</p>
          )}
          <Button
            type="submit"
            size="sm"
            variant="solid"
            disabled={!newPass || newPass !== confirmPass || changePassword.isPending}
            isLoading={changePassword.isPending}
          >
            Guardar contraseña
          </Button>
        </form>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-primary">
            Dispositivos vinculados
          </h3>
          {!hasLocalToken ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconDeviceLaptop size={14} />}
              isLoading={trustDevice.isPending}
              onClick={linkCurrentDevice}
            >
              Vincular este dispositivo
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={forgetLocal}>
              Olvidar en este equipo
            </Button>
          )}
        </div>

        <p className="text-secondary">
          Solo los dispositivos vinculados pueden iniciar sesión mediante biometría facial y vocal.
        </p>

        {devices.length === 0 ? (
          <p className="text-secondary">Sin dispositivos vinculados.</p>
        ) : (
          <div className="space-y-2">
            {devices.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-primary">{d.name}</p>
                  <p className="text-[11px] text-secondary">
                    alta {fmtDate(d.created_at)} · último uso {fmtDate(d.last_used_at)}
                  </p>
                </div>
                {d.revoked ? (
                  <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-500">
                    revocado
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<IconTrash size={13} />}
                    onClick={() => revokeDevice.mutate(d.id)}
                  >
                    Revocar
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
