// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

let role = "member";
let permissions: string[] = [];
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { full_name: "Test Member" }, chapters: [], activeChapter: { id: "c1" }, hasRole: (r: string) => r === role }) }));
vi.mock("@/lib/active-chapter", () => ({ activeChapterId: () => "c1" }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => void) => ok({ count: 3, error: null }) };
  for (const m of ["from", "select", "eq", "neq"]) q[m] = () => q;
  q.rpc = async () => ({ data: permissions, error: null });
  return { supabase: q, SUPABASE_URL: "" };
});
import { AppNavBar } from "./AppNavBar";

const show = (path = "/") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}><AppNavBar /></MemoryRouter>
    </QueryClientProvider>,
  );

describe("mobile navigation", () => {
  afterEach(cleanup);

  it("labels each tab, marks the current page and counts open tasks", async () => {
    role = "member";
    show("/events");
    expect(await screen.findByText("3 open")).toBeTruthy();
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/", "/events", "/members", "/tasks"]);
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe("/events");
  });

  it("puts the profile button beside the menu and marks a section from inside it", () => {
    show("/events/abc");
    expect(screen.getByRole("navigation").contains(screen.getByRole("button", { name: "Profile and account" }))).toBe(false);
    expect(screen.queryByRole("link", { name: /Scan/ })).toBeNull();
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe("Events");
    expect(screen.getByText("Members")).toBeTruthy();
    expect(screen.queryByText("People")).toBeNull();
  });

  it("shows Admin only to leaders and people given a permission", async () => {
    const admin = () => screen.queryByRole("link", { name: "Admin" });
    for (const [r, p, seen] of [["member", ["use_tasks"], false], ["member", ["moderate_feed"], true], ["e_board", [], true], ["admin", [], true]] as const) {
      [role, permissions] = [r, [...p]];
      show();
      await screen.findAllByText("Home");
      if (seen) expect((await screen.findByRole("link", { name: "Admin" })).getAttribute("href")).toBe("/admin");
      else { await new Promise((done) => setTimeout(done, 20)); expect(admin()).toBeNull(); }
      expect(screen.queryByText("Documents")).toBeNull();
      cleanup();
    }
    permissions = [];
  });

  it("leaves tasks out for alumni", () => {
    role = "alumni";
    show();
    expect(screen.queryByRole("link", { name: /Tasks/ })).toBeNull();
  });
});
