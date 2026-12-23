import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";
import { ContentSkeleton } from "./content-skeleton";

describe("foundational feedback components", () => {
  it("renders a cardless centered mascot empty state with a short non-bold message", () => {
    const { container } = render(<EmptyState />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute(
      "src",
      expect.stringContaining("empty-state-mascot.png"),
    );
    expect(screen.getByText("Nothing to show here yet.")).toHaveClass(
      "font-normal",
    );
    expect(container.firstElementChild).not.toHaveClass("border-dashed");
    expect(screen.queryByText(/Rp\s?\d/)).not.toBeInTheDocument();
  });

  it("renders a customized empty state with action", () => {
    render(
      <EmptyState
        title="No Split Bill history yet"
        description="Create your first split bill."
        action={<button type="button">Create Split Bill</button>}
      />,
    );
    expect(screen.getByText("No Split Bill history yet")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Split Bill" }),
    ).toBeInTheDocument();
  });

  it("announces loading status", () => {
    render(<ContentSkeleton />);
    expect(screen.getByRole("status")).toHaveTextContent("Memuat konten...");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
});
