import type { BetterAuthUser } from "@/libs/better-auth";

/** Roles emitidos por `analyzer-back` (BetterAuth central). */
export type BetterAuthRole = "superadmin" | "admin" | "cliente";

/** Roles de dominio emitidos por `analyzer-back` (:8000). */
export type AnalyzerBackendRole = "admin" | "operador" | "lector";

/** Unión de roles reconocidos en el frontend Wisensor Analyzer. */
export type AppRole = BetterAuthRole | AnalyzerBackendRole;

/** Usuario de BetterAuth extendido con metadatos corporativos opcionales. */
export interface BetterAuthExtendedUser extends BetterAuthUser {
  role?: AppRole;
  type_client?: number;
  is_superuser?: boolean;
  company_id?: number | null;
  company_name?: string | null;
  is_official_company?: boolean;
}

/** Perfil autenticado en el backend unificado (`analyzer-back` :8000). */
export interface AnalyzerUser {
  id: string;
  email: string;
  name: string;
  role: AnalyzerBackendRole;
  face_enrolled?: boolean;
  voice_enrolled?: boolean;
}

/** Permisos efectivos derivados de ambas sesiones. */
export interface AuthPermissions {
  role: AppRole | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isReadOnly: boolean;
  canMutate: boolean;
}
