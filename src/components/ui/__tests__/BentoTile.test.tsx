import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BentoTile } from "@/components/ui";

afterEach(() => {
  cleanup();
});

describe("BentoTile", () => {
  it("renders a semantic <article> with title, subtitle, badge and action slots", () => {
    render(
      <BentoTile
        title="Actividad de hoy"
        subtitle="Ventana de 24 horas"
        badge={<span>En línea</span>}
        action={<button type="button">Ver detalle</button>}
        variant="spotlight"
        className="lg:col-span-7"
      >
        <p>Contenido Bento</p>
      </BentoTile>,
    );

    const article = screen.getByRole("article");
    expect(article).toHaveClass("min-w-0", "rounded-2xl", "lg:col-span-7");
    expect(
      screen.getByRole("heading", { name: "Actividad de hoy" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ventana de 24 horas")).toBeInTheDocument();
    expect(screen.getByText("En línea")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ver detalle" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Contenido Bento")).toBeInTheDocument();
  });

  it("omits empty header wrapper when no header props are passed", () => {
    render(
      <BentoTile variant="subtle">
        <span>Bloque directo</span>
      </BentoTile>,
    );

    const article = screen.getByRole("article");
    expect(article).toHaveClass("bg-background/60");
    expect(article.querySelector("header")).toBeNull();
    expect(screen.getByText("Bloque directo")).toBeInTheDocument();
  });
});
