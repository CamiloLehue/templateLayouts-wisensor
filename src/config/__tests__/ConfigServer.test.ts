import { describe, expect, it } from "vitest";
import {
  configServer,
  NAVIGATION_DATA,
  NAVIGATION_DATA_HEADER,
} from "@/config/ConfigServer";
import { SitesPage } from "@/features/sites";
import { ZonesPage } from "@/features/zones";

describe("ConfigServer", () => {
  it("returns NAVIGATION_APP with unique links and '/', '/sitios', '/zonas' active", () => {
    const { useConfigApp } = configServer();
    const links = useConfigApp.NAVIGATION_APP.map((item) => item.link);

    expect(new Set(links).size).toBe(links.length);
    expect(useConfigApp.NAVIGATION_APP.every((item) => item.state)).toBe(true);
    expect(links).toEqual(["/", "/sitios", "/zonas"]);

    const home = useConfigApp.NAVIGATION_APP.find((item) => item.link === "/");
    expect(home).toMatchObject({
      id: 0,
      name: "Inicio",
      category: "general",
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
  });

  it("returns NAVIGATION_APP_HEADER with '/live' active and hides inactive placeholder routes", () => {
    const { useConfigApp } = configServer();
    const headerLinks = useConfigApp.NAVIGATION_APP_HEADER.map(
      (item) => item.link,
    );

    expect(useConfigApp.NAVIGATION_APP_HEADER.every((item) => item.state)).toBe(
      true,
    );
    expect(headerLinks).toContain("/live");

    const inactiveHeaderLinks = [
      "/panorama",
      "/360",
      "/casos",
      "/revision",
      "/videoanalitica",
    ];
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
