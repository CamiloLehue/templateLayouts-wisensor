import { useState } from "react";
import { IconBuilding, IconKey, IconShieldLock } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import {
  AnalyzerSessionBridge,
  useAuthSession,
} from "@/features/auth";
import { UserProfilePanel } from "@/template/user-profile";
import { AccountAndDevicesTab } from "../components/AccountAndDevicesTab";
import { InstallPromptBanner } from "../components/InstallPromptBanner";
import { SecurityAdminTab } from "../components/SecurityAdminTab";

type ProfileTab = "acc" | "adm" | "template";

/**
 * Integrated User Profile, Trusted Devices, Security Admin,
 * Template Company/Services summary, and PWA installability (`/template/perfil` & `/template/configuracion`).
 */
export default function ProfilePage() {
  const { analyzerUser, betterUser } = useAuthSession({
    checkAnalyzerSession: true,
  });
  const isAnalyzerAdmin = analyzerUser?.role === "admin";
  const [tab, setTab] = useState<ProfileTab>("acc");

  const displayEmail = analyzerUser?.email || betterUser?.email || "—";
  const displayName = analyzerUser?.name || betterUser?.name || "Usuario";
  const displayRole = analyzerUser?.role || "operador";

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <InstallPromptBanner />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">Mi perfil</h1>
          <p className="text-xs text-secondary">
            {displayEmail} · {displayRole} · sesión BetterAuth
          </p>
        </div>
      </header>

      <nav className="flex flex-wrap gap-1.5" aria-label="Secciones de perfil">
        <Button
          type="button"
          size="sm"
          variant={tab === "acc" ? "solid" : "outline"}
          leftIcon={<IconKey size={14} />}
          onClick={() => setTab("acc")}
        >
          Cuenta y dispositivos
        </Button>
        {isAnalyzerAdmin && (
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
          Inicia sesión con tu cuenta para gestionar perfil, dispositivos y seguridad.
        </Alert>
      )}

      {tab === "acc" && (
        <AccountAndDevicesTab initialName={displayName} />
      )}

      {tab === "adm" && isAnalyzerAdmin && (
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
