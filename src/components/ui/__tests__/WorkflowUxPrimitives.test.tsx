import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ConfirmDialog,
  HelpHint,
  WorkflowContextBar,
} from "@/components/ui";

afterEach(() => {
  cleanup();
});

describe("Workflow UX Primitives", () => {
  it("renders WorkflowContextBar highlighting the active step and propagating site/track query params", () => {
    render(
      <MemoryRouter>
        <WorkflowContextBar
          title="Flujo de categorización API"
          currentStep="model"
          siteId={7}
          trackKey="7:4401"
          nextStep={{
            label: "Probar en API /v1/classify",
            to: "/integraciones?tab=sandbox",
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/flujo de categorización api/i)).toBeInTheDocument();

    const activeStep = screen.getByRole("link", { name: /modelo ml/i });
    expect(activeStep).toHaveAttribute("aria-current", "step");

    const revisionLink = screen.getByRole("link", { name: /revisión/i });
    expect(revisionLink).toHaveAttribute(
      "href",
      "/revision?site=7&track=7%3A4401",
    );

    const verifyLink = screen.getByRole("link", {
      name: /verificación categorías/i,
    });
    expect(verifyLink).toHaveAttribute(
      "href",
      "/verificacion-categorias?track=7%3A4401",
    );

    const nextCta = screen.getByRole("link", {
      name: /probar en api \/v1\/classify/i,
    });
    expect(nextCta).toHaveAttribute("href", "/integraciones?tab=sandbox");
  });

  it("toggles HelpHint accessible explanation without submitting forms and closes on Escape", () => {
    render(
      <div>
        <HelpHint
          label="¿Cómo usa la API estas categorías?"
          description="Las etiquetas que confirmes aquí entrenan el modelo RandomForest que responde en POST /api/v1/classify."
        />
      </div>,
    );

    const toggle = screen.getByRole("button", {
      name: /¿cómo usa la api estas categorías\?/i,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText(/entrenan el modelo randomforest/i),
    ).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/entrenan el modelo randomforest/i),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("handles ConfirmDialog confirm, cancel and busy disabled state cleanly", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <ConfirmDialog
        open
        title="Revocar API Key"
        description="Los sistemas externos dejarán de autenticarse con esta credencial."
        confirmLabel="Sí, revocar"
        cancelLabel="Cancelar"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText("Revocar API Key")).toBeInTheDocument();
    expect(
      screen.getByText(/dejarán de autenticarse con esta credencial/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Sí, revocar" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        open
        title="Revocar API Key"
        description="Confirmando..."
        confirmLabel="Sí, revocar"
        cancelLabel="Cancelar"
        isConfirming
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole("button", { name: /procesando/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    onCancel.mockClear();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });
});
