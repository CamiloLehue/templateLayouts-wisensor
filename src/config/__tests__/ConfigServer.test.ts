import { describe, expect, it } from "vitest";
import {
  configServer,
  NAVIGATION_DATA,
  NAVIGATION_DATA_HEADER,
} from "@/config/ConfigServer";
import { ClassCheckPage, ModelPage } from "@/features/classification";
import { HomePage } from "@/features/home";
import { PanoramaPage } from "@/features/panorama";
import { ReviewPage } from "@/features/review";
import { SiteIntelPage } from "@/features/site-intel";
import { SitesPage } from "@/features/sites";
import { TracksPage } from "@/features/tracks";
import { ZonesPage } from "@/features/zones";

describe("ConfigServer", () => {
  it("returns NAVIGATION_APP with unique links and active Fase 2 + Fase 3 routes", () => {
    const { useConfigApp } = configServer();
    const links = useConfigApp.NAVIGATION_APP.map((item) => item.link);

    expect(new Set(links).size).toBe(links.length);
    expect(useConfigApp.NAVIGATION_APP.every((item) => item.state)).toBe(true);
    expect(links).toEqual([
      "/",
      "/sitios",
      "/verificacion-categorias",
      "/modelo-ml",
      "/zonas",
      "/tracks",
    ]);

    const home = useConfigApp.NAVIGATION_APP.find((item) => item.link === "/");
    expect(home).toMatchObject({
      id: 0,
      name: "Inicio",
      category: "general",
      component: HomePage,
      state: true,
    });

    const sites = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/sitios",
    );
    expect(sites).toMatchObject({
      id: 1,
      name: "Sitios y capas",
      category: "detección",
      component: SitesPage,
      state: true,
    });

    const classCheck = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/verificacion-categorias",
    );
    expect(classCheck).toMatchObject({
      id: 3,
      name: "Verificación Categorías",
      category: "detección",
      component: ClassCheckPage,
      state: true,
    });

    const modelMl = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/modelo-ml",
    );
    expect(modelMl).toMatchObject({
      id: 4,
      name: "Modelo y confiabilidad",
      category: "detección",
      component: ModelPage,
      state: true,
    });

    const zones = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/zonas",
    );
    expect(zones).toMatchObject({
      id: 6,
      name: "Zonas",
      category: "análisis y datos",
      component: ZonesPage,
      state: true,
    });

    const tracks = useConfigApp.NAVIGATION_APP.find(
      (item) => item.link === "/tracks",
    );
    expect(tracks).toMatchObject({
      id: 8,
      name: "Tracks y similitud",
      category: "análisis y datos",
      component: TracksPage,
      state: true,
    });
  });

  it("returns NAVIGATION_APP_HEADER with Fase 4, Fase 3 (/revision), and Fase 5 (/panorama, /360) active", () => {
    const { useConfigApp } = configServer();
    const headerLinks = useConfigApp.NAVIGATION_APP_HEADER.map(
      (item) => item.link,
    );

    expect(useConfigApp.NAVIGATION_APP_HEADER.every((item) => item.state)).toBe(
      true,
    );
    expect(headerLinks).toEqual(["/live", "/panorama", "/360", "/revision"]);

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

    const inactiveHeaderLinks = ["/casos", "/videoanalitica"];
    for (const link of inactiveHeaderLinks) {
      expect(headerLinks).not.toContain(link);
    }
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
      "/sitios",
      "/repositorio",
      "/verificacion-categorias",
      "/modelo-ml",
      "/workspace",
      "/zonas",
      "/analisis-zonas",
      "/tracks",
      "/relaciones",
      "/informes",
    ]);

    expect(headerLinks).toEqual([
      "/live",
      "/panorama",
      "/360",
      "/casos",
      "/revision",
      "/videoanalitica",
    ]);
  });
});
