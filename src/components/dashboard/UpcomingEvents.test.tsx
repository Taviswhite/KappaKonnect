// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const rows = [
  { id: "over", title: "Already over", start_time: at(-20), end_time: at(-18), location: null },
  { id: "now", title: "Running now", start_time: at(-1), end_time: at(1), location: "Quad" },
  { id: "late", title: "Late show", start_time: "2099-01-02T03:30:00Z", end_time: null, location: null },
];
vi.mock("@/lib/active-chapter", () => ({ activeChapterId: () => "c1" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, activeChapter: { id: "c1", timezone: "America/New_York" } }) }));
vi.mock("@/components/events/EventDialog", () => ({ EventDialog: () => null }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const data = table === "events" ? rows : [{ event_id: "now", status: "going" }];
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => void) => ok({ data, error: null }) };
      for (const m of ["select", "eq", "gte", "order", "limit"]) q[m] = () => q;
      return q;
    },
  },
}));
import { UpcomingEvents } from "./UpcomingEvents";

afterEach(cleanup);

it("keeps a running event, drops finished ones and uses the chapter's date", async () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><UpcomingEvents /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Running now")).toBeTruthy();
  expect(screen.queryByText("Already over")).toBeNull();
  expect(await screen.findByText(/Quad · Going/)).toBeTruthy();
  // 03:30 UTC on the 2nd is still the evening of the 1st in New York.
  expect(screen.getByRole("link", { name: /Late show/ }).textContent).toMatch(/Jan1.*Thu.*10:30 PM EST/);
});
