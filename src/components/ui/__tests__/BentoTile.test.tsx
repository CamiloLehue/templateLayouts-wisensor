import { createRef } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BentoTile } from "@/components/ui";

afterEach(() => {
  cleanup();
});

describe("BentoTile", () => {
  it("renders a semantic <article> with title, subtitle, badge and action slots", () => {
    const ref = createRef<HTMLElement>();
    render(
      <BentoTile
        ref={ref}
        title="Actividad de hoy"
        subtitle="Ventana de 24 horas"
        badge={<span>En línea</span>}
        action={<button type="button">Ver detalle</button>}
        variant="spotlight"
        headingLevel="h2"
        className="lg:col-span-7"
      >
        <p>Contenido Bento</p>
      </BentoTile>,
    );

    const article = screen.getByRole("article");
    expect(ref.current).toBe(article);
    expect(article).toHaveClass("min-w-0", "rounded-2xl", "lg:col-span-7");
    expect(
      screen.getByRole("heading", { level: 2, name: "Actividad de hoy" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ventana de 24 horas")).toBeInTheDocument();
    expect(screen.getByText("En línea")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ver detalle" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Contenido Bento")).toBeInTheDocument();
  });

  it("omits empty header wrapper when no header props are passed and supports compact density without conflicting padding classes", () => {
    render(
      <BentoTile variant="subtle" density="compact">
        <span>Bloque directo</span>
      </BentoTile>,
    );

    const article = screen.getByRole("article");
    expect(article).toHaveClass("bg-background/60", "p-3", "gap-1.5");
    expect(article).not.toHaveClass("p-4", "gap-3");
    expect(article.querySelector("header")).toBeNull();
    expect(screen.getByText("Bloque directo")).toBeInTheDocument();
  });
});
