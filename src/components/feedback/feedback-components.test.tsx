import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";
import { ContentSkeleton } from "./content-skeleton";

describe("foundational feedback components", () => {
  it("renders an honest Phase 01 empty state", () => {
    const { container } = render(<EmptyState />);
    expect(screen.getByRole("heading", { name: "No financial activity yet" })).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringContaining("empty-state-mascot"),
    );
    expect(screen.queryByText(/Rp\s?\d/)).not.toBeInTheDocument();
  });

  it("renders a customized empty state with action", () => {
    render(
      <EmptyState
        title="No Split Bill history yet"
        description="Buat Split Bill pertamamu."
        action={<button type="button">Buat Split Bill</button>}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "No Split Bill history yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Buat Split Bill" }),
    ).toBeInTheDocument();
  });

  it("announces loading status", () => {
    render(<ContentSkeleton />);
    expect(screen.getByRole("status")).toHaveTextContent("Memuat konten...");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
});
