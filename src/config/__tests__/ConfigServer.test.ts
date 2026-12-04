import { describe, expect, it } from "vitest";
import {
  configServer,
  NAVIGATION_DATA,
  NAVIGATION_DATA_HEADER,
} from "@/config/ConfigServer";
import { CasesPage } from "@/features/cases";
import { ClassCheckPage, ModelPage } from "@/features/classification";
import { HomePage } from "@/features/home";
import { IntegrationsPage } from "@/features/integrations";
import { PanoramaPage } from "@/features/panorama";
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

describe("ConfigServer", () => {
  it("returns NAVIGATION_APP with unique links and workflow-grouped routes including Videoanalítica", () => {
    const { useConfigApp } = configServer();
    const links = useConfigApp.NAVIGATION_APP.map((item) => item.link);

    expect(new Set(links).size).toBe(links.length);
    expect(useConfigApp.NAVIGATION_APP.every((item) => item.state)).toBe(true);
    expect(links).toEqual([
      "/",
      "/videoanalitica",
      "/informes",
      "/verificacion-categorias",
      "/modelo-ml",
      "/integraciones",
      "/salida-tracks",
      "/sitios",
      "/zonas",
      "/repositorio",
      "/workspace",
      "/analisis-zonas",
      "/tracks",
      "/relaciones",
    ]);

    const home = useConfigApp.NAVIGATION_APP.find((item) => item.link === "/");
    expect(home).toMatchObject({
      id: 0,
      name: "Inicio",
      category: "vigilancia",
      component: HomePage,
      state: true,
    });

    const vision = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/videoanalitica",
    );
    expect(vision).toMatchObject({
      name: "Videoanalítica",
      category: "vigilancia",
      component: VisionPage,
      state: true,
    });

    expect(
      useConfigApp.NAVIGATION_APP.find((item) => item.link === "/informes"),
    ).toMatchObject({
      id: 10,
      category: "vigilancia",
      component: ReportsPage,
      state: true,
    });

    const classCheck = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/verificacion-categorias",
    );
    expect(classCheck).toMatchObject({
      id: 3,
      name: "Verificación Categorías",
      category: "api y modelo",
      component: ClassCheckPage,
      state: true,
    });

    const modelMl = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/modelo-ml",
    );
    expect(modelMl).toMatchObject({
      id: 4,
      name: "Modelo y confiabilidad",
      category: "api y modelo",
      component: ModelPage,
      state: true,
    });

    const integrations = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/integraciones",
    );
    expect(integrations).toMatchObject({
      id: 11,
      name: "API e Integraciones",
      category: "api y modelo",
      component: IntegrationsPage,
      state: true,
    });

    const trackOutput = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/salida-tracks",
    );
    expect(trackOutput).toMatchObject({
      id: 13,
      name: "Salidas API",
      category: "api y modelo",
      component: TrackOutputPage,
      state: true,
    });

    const sites = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/sitios",
    );
    expect(sites).toMatchObject({
      id: 1,
      name: "Sitios y capas",
      category: "centros y datos",
      component: SitesPage,
      state: true,
    });

    const zones = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/zonas",
    );
    expect(zones).toMatchObject({
      id: 6,
      name: "Zonas",
      category: "centros y datos",
      component: ZonesPage,
      state: true,
    });

    const repo = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/repositorio",
    );
    expect(repo).toMatchObject({
      id: 2,
      name: "Repositorio en vivo",
      category: "centros y datos",
      component: SourcesPage,
      state: true,
    });

    expect(
      useConfigApp.NAVIGATION_APP.find((item) => item.link === "/workspace"),
    ).toMatchObject({
      id: 5,
      category: "laboratorio",
      component: WorkspacePage,
      state: true,
    });

    expect(
      useConfigApp.NAVIGATION_APP.find((item) => item.link === "/analisis-zonas"),
    ).toMatchObject({
      id: 7,
      category: "laboratorio",
      component: GeoAnalysisPage,
      state: true,
    });

    const tracks = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/tracks",
    );
    expect(tracks).toMatchObject({
      id: 8,
      name: "Tracks y similitud",
      category: "laboratorio",
      component: TracksPage,
      state: true,
    });

    expect(
      useConfigApp.NAVIGATION_APP.find((item) => item.link === "/relaciones"),
    ).toMatchObject({
      id: 9,
      category: "laboratorio",
      component: RelationsPage,
      state: true,
    });
  });

  it("returns NAVIGATION_APP_HEADER with the 5 core operational anti-theft views", () => {
    const { useConfigApp } = configServer();
    const headerLinks = useConfigApp.NAVIGATION_APP_HEADER.map(
      (item) => item.link,
    );

    expect(useConfigApp.NAVIGATION_APP_HEADER.every((item) => item.state)).toBe(
      true,
    );
    expect(headerLinks).toEqual([
      "/live",
      "/panorama",
      "/360",
      "/casos",
      "/revision",
    ]);

    expect(
      useConfigApp.NAVIGATION_APP_HEADER.find((item) => item.link === "/casos"),
    ).toMatchObject({
      id: 4,
      name: "Casos",
      component: CasesPage,
      state: true,
    });

    const panorama = useConfigApp.NAVIGATION_APP_HEADER.find(
      (item) => item.link === "/panorama",
    );
    expect(panorama).toMatchObject({
      id: 2,
      name: "Panorama",
      category: "intelligence",
      component: PanoramaPage,
      state: true,
    });

    const site360 = useConfigApp.NAVIGATION_APP_HEADER.find(
      (item) => item.link === "/360",
    );
    expect(site360).toMatchObject({
      id: 3,
      name: "360",
      category: "intelligence",
      component: SiteIntelPage,
      state: true,
    });

    const revision = useConfigApp.NAVIGATION_APP_HEADER.find(
      (item) => item.link === "/revision",
    );
    expect(revision).toMatchObject({
      id: 5,
      name: "Revisión",
      category: "intelligence",
      component: ReviewPage,
      state: true,
    });
  });

  it("defines unique links across NAVIGATION_DATA and NAVIGATION_DATA_HEADER", () => {
    const sidebarLinks = NAVIGATION_DATA.map((item) => item.link);
    const headerLinks = NAVIGATION_DATA_HEADER.map((item) => item.link);
    const allLinks = [...sidebarLinks, ...headerLinks];

    expect(new Set(sidebarLinks).size).toBe(sidebarLinks.length);
    expect(new Set(headerLinks).size).toBe(headerLinks.length);
    expect(new Set(allLinks).size).toBe(allLinks.length);

    expect(sidebarLinks).toEqual([
      "/",
      "/videoanalitica",
      "/informes",
      "/verificacion-categorias",
      "/modelo-ml",
      "/integraciones",
      "/salida-tracks",
      "/sitios",
      "/zonas",
      "/repositorio",
      "/workspace",
      "/analisis-zonas",
      "/tracks",
      "/relaciones",
    ]);

    expect(headerLinks).toEqual([
      "/live",
      "/panorama",
      "/360",
      "/casos",
      "/revision",
    ]);
  });
});
