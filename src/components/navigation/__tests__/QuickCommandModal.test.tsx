import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuickCommandModal } from "@/components/navigation/QuickCommandModal";
import { configServer } from "@/config/ConfigServer";
import Header from "@/layouts/header/Header";
import Sidebar from "@/layouts/sidebar/Sidebar";

const { mockListSites } = vi.hoisted(() => ({
  mockListSites: vi.fn(),
}));

vi.mock("@/features/sites", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/sites")>();
  return {
    ...actual,
    sitesService: {
      ...actual.sitesService,
      list: mockListSites,
    },
  };
});

vi.mock("@/context/ThemeContext", () => ({
  useTheme: () => ({ theme: "dark", toggleTheme: vi.fn() }),
}));

vi.mock("@/hooks/useBreakpoints", () => ({
  useBreakpoint: () => ({ isMobile: false }),
}));

vi.mock("@/libs/zustand/hooks/useUI", () => ({
  useSidebar: () => ({ isCollapsed: false, setCollapsed: vi.fn() }),
}));

vi.mock("@/template/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/template/notifications")>();
  return {
    ...actual,
    NotificationDropdown: () => <div data-testid="notifications-mock" />,
  };
});

vi.mock("@/template/components", () => ({
  UserMenu: () => <div data-testid="user-menu-mock" />,
}));

vi.mock("@/layouts/modeColor/ThemeToggleButton", () => ({
  default: () => <button type="button">Theme</button>,
}));

function renderWithQuery(ui: React.ReactNode, initialEntry = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="*" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("QuickCommandModal, Header & Sidebar UX Navigation", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockListSites.mockResolvedValue([
      {
        id: 3,
        name: "Centro Chiloé Norte",
        tracks_24h: 145,
        empresa: "Aquachile",
      },
      {
        id: 12,
        name: "Centro Aysén Sur",
        tracks_24h: 42,
        empresa: "Aquachile",
      },
    ]);
  });

  it("opens via Header button or Ctrl/Cmd+K, searches screens/sites/track_key, and clears stale query on reopen", async () => {
    const { useConfigApp } = configServer();
    renderWithQuery(
      <div>
        <input aria-label="Campo externo" />
        <Header
          useConfigApp={useConfigApp}
          isOpenSidebar={false}
          setIsOpenSidebar={vi.fn()}
        />
      </div>,
    );

    const openBtn = screen.getByRole("button", { name: /buscar/i });
    expect(openBtn).toBeInTheDocument();

    // Typing "/" inside an input must not open the palette
    const externalInput = screen.getByLabelText("Campo externo");
    fireEvent.keyDown(externalInput, { key: "/", target: externalInput });
    expect(
      screen.queryByPlaceholderText(/buscar vista, centro o pegar track_key/i),
    ).not.toBeInTheDocument();

    // Ctrl+K opens QuickCommandModal
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const searchInput = await screen.findByPlaceholderText(
      /buscar vista, centro o pegar track_key/i,
    );

    await waitFor(() => {
      expect(mockListSites).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(searchInput, { target: { value: "Chiloé" } });
    expect(await screen.findByText(/centro chiloé norte/i)).toBeInTheDocument();

    // Direct track jump option appears for site-track format
    fireEvent.change(searchInput, { target: { value: "265-208287" } });
    expect(
      screen.getByRole("button", { name: /abrir track 265-208287 en revisión/i }),
    ).toBeInTheDocument();

    // Escape closes and reopen clears query
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByPlaceholderText(/buscar vista, centro o pegar track_key/i),
    ).not.toBeInTheDocument();

    fireEvent.click(openBtn);
    const reopenedInput = await screen.findByPlaceholderText(
      /buscar vista, centro o pegar track_key/i,
    );
    expect((reopenedInput as HTMLInputElement).value).toBe("");
  });

  it("handles sitesService failure silently inside QuickCommandModal without poisoning shared SITES_QUERY_KEY cache", async () => {
    const { useConfigApp } = configServer();
    mockListSites.mockRejectedValue(new Error("401 unauthorized"));

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Routes>
            <Route
              path="*"
              element={
                <QuickCommandModal
                  open
                  onClose={vi.fn()}
                  navigationItems={[
                    ...useConfigApp.NAVIGATION_APP,
                    ...useConfigApp.NAVIGATION_APP_HEADER,
                  ]}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const searchInput = await screen.findByPlaceholderText(
      /buscar vista, centro o pegar track_key/i,
    );
    fireEvent.change(searchInput, { target: { value: "integraciones" } });
    expect(await screen.findByText(/api e integraciones/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(mockListSites).toHaveBeenCalledTimes(1);
    });
    expect(queryClient.getQueryData(["sites"])).toBeUndefined();
  });

  it("collapses Sidebar 'laboratorio' group by default, toggles on click, and auto-expands when visiting a lab route", () => {
    const { useCompany, useConfigApp } = configServer();

    const { unmount } = renderWithQuery(
      <Sidebar
        useCompany={useCompany}
        useConfigApp={useConfigApp}
        isOpenSidebar={false}
        setIsOpenSidebar={vi.fn()}
      />,
      "/",
    );

    expect(screen.getByText("Inicio")).toBeInTheDocument();
    expect(screen.getByText("API e Integraciones")).toBeInTheDocument();
    expect(screen.queryByText("Workspace + SQL")).not.toBeInTheDocument();

    const labToggle = screen.getByRole("button", { name: /laboratorio/i });
    expect(labToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(labToggle);
    expect(labToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Workspace + SQL")).toBeInTheDocument();

    unmount();

    // Auto-expands when visiting a lab route directly
    renderWithQuery(
      <Sidebar
        useCompany={useCompany}
        useConfigApp={useConfigApp}
        isOpenSidebar={false}
        setIsOpenSidebar={vi.fn()}
      />,
      "/workspace",
    );
    expect(screen.getByRole("button", { name: /laboratorio/i })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByText("Workspace + SQL")).toBeInTheDocument();
  });
});
