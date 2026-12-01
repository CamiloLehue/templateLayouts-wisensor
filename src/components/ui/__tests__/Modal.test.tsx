import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Modal } from "../Modal";

describe("Modal", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("does not render when open is false", () => {
    render(
      <Modal open={false} onClose={vi.fn()} title="Detalle">
        <p>Contenido oculto</p>
      </Modal>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Contenido oculto")).not.toBeInTheDocument();
  });

  it("renders dialog in document.body with title, subtitle, children, footer and accessibility attributes when open is true", () => {
    render(
      <Modal
        open={true}
        onClose={vi.fn()}
        title="Confirmar acción"
        subtitle="Esta operación no se puede deshacer"
        footer={<button type="button">Guardar</button>}
      >
        <p>Contenido del modal</p>
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.body.contains(dialog)).toBe(true);

    const titleEl = screen.getByText("Confirmar acción");
    expect(titleEl).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-labelledby", titleEl.id);

    expect(screen.getByText("Esta operación no se puede deshacer")).toBeInTheDocument();
    expect(screen.getByText("Contenido del modal")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
  });

  it("does not set aria-labelledby when title is omitted", () => {
    render(
      <Modal open={true} onClose={vi.fn()}>
        <p>Sin título</p>
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).not.toHaveAttribute("aria-labelledby");
  });

  it("calls onClose when clicking the close button", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Cerrar test">
        <p>Cuerpo</p>
      </Modal>
    );

    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when pressing Escape only while open is true", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={false} onClose={onClose} title="Escape test">
        <p>Cuerpo</p>
      </Modal>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal open={true} onClose={onClose} title="Escape test">
        <p>Cuerpo</p>
      </Modal>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose on backdrop click by default, ignores clicks inside dialog, and respects closeOnBackdrop=false", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={true} onClose={onClose} title="Backdrop test">
        <p>Contenido interno</p>
      </Modal>
    );

    fireEvent.click(screen.getByText("Contenido interno"));
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = screen.getByTestId("modal-backdrop");
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Modal open={true} onClose={onClose} title="Backdrop test" closeOnBackdrop={false}>
        <p>Contenido interno</p>
      </Modal>
    );

    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("applies the requested size class on the dialog panel", () => {
    const { rerender } = render(
      <Modal open={true} onClose={vi.fn()} size="sm">
        <p>Pequeño</p>
      </Modal>
    );

    expect(screen.getByRole("dialog").className).toContain("max-w-sm");

    rerender(
      <Modal open={true} onClose={vi.fn()} size="xl">
        <p>Extra grande</p>
      </Modal>
    );

    expect(screen.getByRole("dialog").className).toContain("max-w-4xl");
  });
});
