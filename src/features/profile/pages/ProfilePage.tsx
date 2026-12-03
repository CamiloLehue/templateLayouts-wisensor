import { useState } from "react";
import { IconBuilding, IconFaceId, IconKey, IconShieldLock } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import {
  AnalyzerSessionBridge,
  useAuthSession,
  usePermissions,
} from "@/features/auth";
import { UserProfilePanel } from "@/template/user-profile";
import { AccountAndDevicesTab } from "../components/AccountAndDevicesTab";
import { BiometricEnrollCard } from "../components/BiometricEnrollCard";
import { InstallPromptBanner } from "../components/InstallPromptBanner";
import { SecurityAdminTab } from "../components/SecurityAdminTab";

type ProfileTab = "bio" | "acc" | "adm" | "template";

/**
 * Integrated User Profile, Biometrics (face & voice), Trusted Devices, Security Admin,
 * Template Company/Services summary, and PWA installability (`/template/perfil` & `/template/configuracion`).
 */
export default function ProfilePage() {
  const { analyzerUser, betterUser } = useAuthSession({
    checkAnalyzerSession: true,
  });
  const { isAdmin } = usePermissions();
  const [tab, setTab] = useState<ProfileTab>("bio");

  const displayEmail = analyzerUser?.email || betterUser?.email || "—";
  const displayName = analyzerUser?.name || betterUser?.name || "Usuario";
  const displayRole = analyzerUser?.role || "operador";
  const sessionMethod =
    (analyzerUser as { session_method?: string } | null)?.session_method ===
    "biometric"
      ? "rostro y voz"
      : "contraseña";

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <InstallPromptBanner />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">Mi perfil</h1>
          <p className="text-xs text-secondary">
            {displayEmail} · {displayRole} · ingreso por {sessionMethod}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`rounded-full border px-2.5 py-0.5 font-medium ${
              analyzerUser?.face_enrolled
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
            }`}
          >
            rostro {analyzerUser?.face_enrolled ? "vinculado" : "pendiente"}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-medium ${
              analyzerUser?.voice_enrolled
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
            }`}
          >
            voz {analyzerUser?.voice_enrolled ? "vinculada" : "pendiente"}
          </span>
        </div>
      </header>

      <nav className="flex flex-wrap gap-1.5" aria-label="Secciones de perfil">
        <Button
          type="button"
          size="sm"
          variant={tab === "bio" ? "solid" : "outline"}
          leftIcon={<IconFaceId size={14} />}
          onClick={() => setTab("bio")}
        >
          Rostro y voz
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "acc" ? "solid" : "outline"}
          leftIcon={<IconKey size={14} />}
          onClick={() => setTab("acc")}
        >
          Cuenta y dispositivos
        </Button>
        {isAdmin && (
          <Button
            type="button"
            size="sm"
            variant={tab === "adm" ? "solid" : "outline"}
            leftIcon={<IconShieldLock size={14} />}
            onClick={() => setTab("adm")}
          >
            Usuarios y seguridad
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant={tab === "template" ? "solid" : "outline"}
          leftIcon={<IconBuilding size={14} />}
          onClick={() => setTab("template")}
        >
          Empresa y servicios
        </Button>
      </nav>

      {!analyzerUser && tab !== "template" && (
        <Alert variant="warning">
          Inicia sesión en el backend analizador para gestionar biometría, dispositivos y seguridad.
        </Alert>
      )}

      {tab === "bio" && <BiometricEnrollCard userName={displayName} />}

      {tab === "acc" && (
        <AccountAndDevicesTab key={displayName} initialName={displayName} />
      )}

      {tab === "adm" && isAdmin && (
        <SecurityAdminTab currentUserId={analyzerUser?.id ?? ""} />
      )}

      {tab === "template" && (
        <div className="rounded-xl border border-border bg-foreground p-2">
          <UserProfilePanel />
        </div>
      )}
    </div>
  );
}
