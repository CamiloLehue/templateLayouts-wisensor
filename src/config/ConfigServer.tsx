//  Configuración de empresa
import logoWhite from "@/assets/company/AST-LOGO_BLANCO.png";
import logoBlack from "@/assets/company/AST-LOGO_NEGRO.png";
import { IconApi, IconBrain, IconBrandParsinta, IconCapStraight, IconCategory, IconChecklist, IconCirclesRelation, IconDatabase, IconEaseInOutControlPoints, IconFileAnalytics, IconFlagCheck, IconHexagonLetterA, IconHexagonLetterZ, IconLayoutDashboard, IconLivePhoto, IconLiveView, IconPackageImport, IconPlugConnected, IconView360Number } from "@tabler/icons-react";
import React from "react";
import { CasesPage } from "@/features/cases";
import { ClassCheckPage, ModelPage } from "@/features/classification";
import { HomePage } from "@/features/home";
import { IntegrationsPage } from "@/features/integrations";
import { PanoramaPage } from "@/features/panorama";
import { ProfilePage } from "@/features/profile";
import { ReportsPage } from "@/features/reports";
import { ReviewPage } from "@/features/review";
import { SiteIntelPage } from "@/features/site-intel";
import { SitesPage } from "@/features/sites";
import { SourcesPage } from "@/features/sources";
import { TrackOutputPage } from "@/features/track-output";
import { TracksPage } from "@/features/tracks";
import { VisionPage } from "@/features/video-analytics";
import { GeoAnalysisPage, RelationsPage, WorkspacePage } from "@/features/workspace";
import { ZonesPage } from "@/features/zones";

// Imports del template (rutas base de la plantilla)
import { ServicesStatusPage } from "@/features/services-status";
import { AdminPage } from "@/template/admin";
import { CompaniesPage } from "@/template/companies";
import { NotificationsPage } from "@/template/notifications";
import Live from "@/features/live/pages/Live";

const name = import.meta.env.VITE_COMPANY_NAME;
const address = import.meta.env.VITE_COMPANY_ADDRESS;
const phone = import.meta.env.VITE_COMPANY_PHONE;
const email = import.meta.env.VITE_COMPANY_EMAIL;
const website = import.meta.env.VITE_COMPANY_WEBSITE;

// Configuración de la aplicación
const app_name = import.meta.env.VITE_APP_NAME;
const app_provider = import.meta.env.VITE_APP_PROVEEDOR;
const app_theme = import.meta.env.VITE_APP_DEFAULT_THEME;

// Configuración de autenticación
const auth_url = import.meta.env.VITE_AUTH_URL || "http://localhost:8000";
const auth_callback_url = import.meta.env.VITE_AUTH_CALLBACK_URL || "/";
const auth_endpoint = "/authentication";

// Configuración del servidor de desarrollo
const server_port = import.meta.env.VITE_SERVER_PORT || 3001;
const server_host = import.meta.env.VITE_SERVER_HOST === "true";

export interface CompanyConfig {
  NAME_COMPANY: string;
  ADDRESS_COMPANY: string;
  PHONE_COMPANY: string;
  EMAIL_COMPANY: string;
  WEBSITE_COMPANY: string;
  LOGO_COMPANY_BLACK: string;
  LOGO_COMPANY_WHITE: string;
}

export interface NavigationItem {
  id: number;
  name: string;
  link: string;
  category: string;
  icon: React.ElementType;
  component: React.ComponentType;
  target: boolean;
  state: boolean;
}

export interface AppConfig {
  NAME_APP: string;
  PROVIDER_APP: string;
  THEME_APP?: string;
  NAVIGATION_APP: NavigationItem[];
  NAVIGATION_APP_HEADER: NavigationItem[];
  TEMPLATE_ROUTES?: NavigationItem[];
}

export interface AuthConfigServer {
  AUTH_URL: string;
  AUTH_CALLBACK_URL: string;
  AUTH_ENDPOINT: string;
  AUTH_LOGIN_PATH: string;
  AUTH_REGISTER_PATH: string;
  AUTH_FORGOT_PASSWORD_PATH: string;
}

export interface ServerConfig {
  SERVER_PORT: number;
  SERVER_HOST: boolean;
}

// Navegación del sistema (aparece en el Sidebar).
// Agrupada por flujo operativo: vigilancia, api y modelo, centros y datos, y laboratorio avanzado.
export const NAVIGATION_DATA: NavigationItem[] = [
  // category: "vigilancia"
  {
    id: 0,
    name: "Inicio",
    link: "/",
    category: "vigilancia",
    icon: IconLayoutDashboard,
    component: HomePage,
    target: false,
    state: true,
  },
  {
    id: 12,
    name: "Videoanalítica",
    link: "/videoanalitica",
    category: "vigilancia",
    icon: IconBrandParsinta,
    component: VisionPage,
    target: false,
    state: true,
  },
  {
    id: 10,
    name: "Informes",
    link: "/informes",
    category: "vigilancia",
    icon: IconFileAnalytics,
    component: ReportsPage,
    target: false,
    state: true,
  },
  // category: "api y modelo"
  {
    id: 3,
    name: "Verificación Categorías",
    link: "/verificacion-categorias",
    category: "api y modelo",
    icon: IconCategory,
    component: ClassCheckPage,
    target: false,
    state: true,
  },
  {
    id: 4,
    name: "Modelo y confiabilidad",
    link: "/modelo-ml",
    category: "api y modelo",
    icon: IconBrain,
    component: ModelPage,
    target: false,
    state: true,
  },
  {
    id: 11,
    name: "API e Integraciones",
    link: "/integraciones",
    category: "api y modelo",
    icon: IconPlugConnected,
    component: IntegrationsPage,
    target: false,
    state: true,
  },
  {
    id: 13,
    name: "Salidas API",
    link: "/salida-tracks",
    category: "api y modelo",
    icon: IconApi,
    component: TrackOutputPage,
    target: false,
    state: true,
  },
  // category: "centros y datos"
  {
    id: 1,
    name: "Sitios y capas",
    link: "/sitios",
    category: "centros y datos",
    icon: IconCapStraight,
    component: SitesPage,
    target: false,
    state: true,
  },
  {
    id: 6,
    name: "Zonas",
    link: "/zonas",
    category: "centros y datos",
    icon: IconHexagonLetterZ,
    component: ZonesPage,
    target: false,
    state: true,
  },
  {
    id: 2,
    name: "Repositorio en vivo",
    link: "/repositorio",
    category: "centros y datos",
    icon: IconPackageImport,
    component: SourcesPage,
    target: false,
    state: true,
  },
  // category: "laboratorio" (grupo colapsable avanzado)
  {
    id: 5,
    name: "Workspace + SQL",
    link: "/workspace",
    category: "laboratorio",
    icon: IconDatabase,
    component: WorkspacePage,
    target: false,
    state: true,
  },
  {
    id: 7,
    name: "Análisis por zonas",
    link: "/analisis-zonas",
    category: "laboratorio",
    icon: IconHexagonLetterA,
    component: GeoAnalysisPage,
    target: false,
    state: true,
  },
  {
    id: 8,
    name: "Tracks y similitud",
    link: "/tracks",
    category: "laboratorio",
    icon: IconEaseInOutControlPoints,
    component: TracksPage,
    target: false,
    state: true,
  },
  {
    id: 9,
    name: "Relaciones Automáticas",
    link: "/relaciones",
    category: "laboratorio",
    icon: IconCirclesRelation,
    component: RelationsPage,
    target: false,
    state: true,
  },
];

// Navegación del Header: las 5 vistas operativas de monitoreo anti-robo y revisión de tracks.
export const NAVIGATION_DATA_HEADER: NavigationItem[] = [
  {
    id: 1,
    name: "Live",
    link: "/live",
    icon: IconLivePhoto,
    category: "intelligence",
    component: Live,
    target: false,
    state: true,
  },
  {
    id: 2,
    name: "Panorama",
    link: "/panorama",
    icon: IconLiveView,
    category: "intelligence",
    component: PanoramaPage,
    target: false,
    state: true,
  },
  {
    id: 3,
    name: "360",
    link: "/360",
    icon: IconView360Number,
    category: "intelligence",
    component: SiteIntelPage,
    target: false,
    state: true,
  },
  {
    id: 4,
    name: "Casos",
    link: "/casos",
    icon: IconChecklist,
    category: "intelligence",
    component: CasesPage,
    target: false,
    state: true,
  },
  {
    id: 5,
    name: "Revisión",
    link: "/revision",
    icon: IconFlagCheck,
    category: "intelligence",
    component: ReviewPage,
    target: false,
    state: true,
  },
];

export const configServer = () => {
  const useCompany: CompanyConfig = {
    NAME_COMPANY: name,
    ADDRESS_COMPANY: address,
    PHONE_COMPANY: phone,
    EMAIL_COMPANY: email,
    WEBSITE_COMPANY: website,
    LOGO_COMPANY_BLACK: logoBlack,
    LOGO_COMPANY_WHITE: logoWhite,
  };

  // Rutas del template (aparecen en el menú de usuario del Header)
  // Estas rutas son parte de la plantilla base
  const TEMPLATE_ROUTES: NavigationItem[] = [
    {
      id: 100,
      name: "Mi Perfil",
      link: "/template/perfil",
      icon: IconLayoutDashboard,
      category: "system",
      component: ProfilePage,
      target: false,
      state: true,
    },
    {
      id: 101,
      name: "Mis Compañías",
      link: "/template/companias",
      icon: IconLayoutDashboard,
      category: "system",
      component: CompaniesPage,
      target: false,
      state: true,
    },
    {
      id: 102,
      name: "Mis Servicios",
      link: "/template/servicios",
      icon: IconLayoutDashboard,
      category: "system",
      component: ServicesStatusPage,
      target: false,
      state: true,
    },
    {
      id: 103,
      name: "Panel Admin",
      link: "/template/admin",
      icon: IconLayoutDashboard,
      category: "system",
      component: AdminPage,
      target: false,
      state: true,
    },
    {
      id: 104,
      name: "Configuración",
      link: "/template/configuracion",
      icon: IconLayoutDashboard,
      category: "system",
      component: ProfilePage,
      target: false,
      state: true,
    },
    {
      id: 105,
      name: "Notificaciones",
      link: "/template/notificaciones",
      icon: IconLayoutDashboard,
      category: "system",
      component: NotificationsPage,
      target: false,
      state: true,
    },
  ];

  // Solo se exponen rutas activas (`state: true`); cada fase activa las suyas y reemplaza `component`.
  const useConfigApp: AppConfig = {
    NAME_APP: app_name,
    PROVIDER_APP: app_provider,
    THEME_APP: app_theme,
    NAVIGATION_APP: NAVIGATION_DATA.filter((item) => item.state),
    NAVIGATION_APP_HEADER: NAVIGATION_DATA_HEADER.filter((item) => item.state),
    TEMPLATE_ROUTES: TEMPLATE_ROUTES,
  };

  const useAuthConfig: AuthConfigServer = {
    AUTH_URL: auth_url,
    AUTH_CALLBACK_URL: auth_callback_url,
    AUTH_ENDPOINT: auth_endpoint,
    AUTH_LOGIN_PATH: `${auth_endpoint}/login`,
    AUTH_REGISTER_PATH: `${auth_endpoint}/register`,
    AUTH_FORGOT_PASSWORD_PATH: `${auth_endpoint}/forgot-password`,
  };

  const useServerConfig: ServerConfig = {
    SERVER_PORT: Number(server_port),
    SERVER_HOST: server_host,
  };

  return { useCompany, useConfigApp, useAuthConfig, useServerConfig };
};
