// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { addDays, addMinutes, format, setHours, startOfDay } from "date-fns";
import { afterEach, expect, it, vi } from "vitest";

const tomorrow = setHours(addDays(startOfDay(new Date()), 1), 18);
const rows = [
  { id: "a", title: "Service day", start_time: tomorrow.toISOString(), location: "Quad" },
  { id: "b", title: "Next month", start_time: addMinutes(addDays(tomorrow, 30), 5).toISOString(), location: null },
];
vi.mock("@/lib/active-chapter", () => ({ activeChapterId: () => "c1" }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => void) => ok({ data: rows, error: null }) };
  for (const m of ["from", "select", "eq", "gte", "order", "limit"]) q[m] = () => q;
  return { supabase: q };
});
import { UpcomingEvents } from "./UpcomingEvents";

afterEach(cleanup);

it("lists what is ahead and narrows to a chosen day", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter><UpcomingEvents /></MemoryRouter></QueryClientProvider>,
  );
  expect(await screen.findByText("Service day")).toBeTruthy();
  expect(screen.getByText(/Quad/)).toBeTruthy();
  expect(screen.getByText("Next month")).toBeTruthy();

  const day = screen.getByRole("button", { name: `${format(tomorrow, "EEEE, MMMM d")}, 1 event` });
  fireEvent.click(day);
  expect(screen.queryByText("Next month")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: `${format(addDays(tomorrow, 1), "EEEE, MMMM d")}, 0 events` }));
  expect(screen.getByText("No events this day")).toBeTruthy();
});
