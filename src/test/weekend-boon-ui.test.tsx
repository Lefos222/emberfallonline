import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeekendBoonCard } from "@/game/WeekendBoon";

/** Saturday 5 December 2026, 14:00 Greek. */
const SATURDAY = Date.UTC(2026, 11, 5, 12);
/** Tuesday 8 December 2026, 14:00 Greek. */
const TUESDAY = Date.UTC(2026, 11, 8, 12);

describe("the weekend boon card", () => {
  it("reads as live with its countdown on a Saturday", () => {
    render(<WeekendBoonCard now={SATURDAY} tz="Europe/Athens" />);
    expect(screen.getByText("Weekend Boon")).toBeInTheDocument();
    expect(screen.getByText(/15% more XP and gold/)).toBeInTheDocument();
    expect(screen.getByText(/live now/)).toBeInTheDocument();
  });

  it("counts down to the next weekend on a weekday", () => {
    render(<WeekendBoonCard now={TUESDAY} tz="Europe/Athens" />);
    expect(screen.getByText("Weekend Boon")).toBeInTheDocument();
    expect(screen.getByText(/^opens/)).toBeInTheDocument();
  });
});
