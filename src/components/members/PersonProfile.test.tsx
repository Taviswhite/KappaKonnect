// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
let role = "member";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" }, activeChapter: { id: "c1" }, hasRole: (r: string) => r === role }) }));
vi.mock("@/lib/permissions", () => ({ useCan: () => true }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {}, SUPABASE_URL: "" }));
import type { Person } from "@/lib/directory";
import { ManagePerson } from "./ManagePerson";
import { PersonProfile } from "./PersonProfile";
afterEach(cleanup);

const person = (extra: Partial<Person> = {}) => ({ key: "m:u1", user_id: "u1", alumni_id: null, full_name: "Test Person", role: "member", title: "Historian", committees: ["Service"], chairs: [], phone: null, email: null, linkedin_url: null, ...extra }) as Person;
const show = (p = person()) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PersonProfile person={p} onClose={() => undefined} /></MemoryRouter></QueryClientProvider>);

it("offers only the ways to reach someone that they share", () => {
  show(person({ phone: "555-0100", linkedin_url: "javascript:alert(1)" }));
  expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["tel:555-0100", "sms:555-0100"]);
  expect(screen.getByRole("heading", { name: "Test Person" })).toBeTruthy();
});

it("never offers role or permission controls, not even to an admin", () => {
  role = "admin";
  show(person({ alumni_id: "a1" }));
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Report"]);
  expect(screen.queryByRole("combobox")).toBeNull();
  cleanup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ManagePerson person={person()} onClose={() => undefined} /></MemoryRouter></QueryClientProvider>);
  expect(screen.getByRole("combobox", { name: "Role" })).toBeTruthy();
});
