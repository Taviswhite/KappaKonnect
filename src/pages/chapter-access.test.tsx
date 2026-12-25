// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = { activeChapter: null, refreshChapters: vi.fn(async () => {}), signOut: vi.fn(), isPlatformOwner: false };
const rpc = vi.fn();
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { default: JoinChapter } = await import("./JoinChapter");
const { default: Platform } = await import("./Platform");

const XI = {
  id: "xi", name: "Xi", chapter_type: "undergraduate", university: "Howard University", location: null, status: "active",
  is_default: true, join_code: "ABCDEFGH23", aliases: [], active_members: 20, pending_members: 0, admins: [], created_at: "",
};

function show(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>Home</p>} />
          <Route path="/join" element={<JoinChapter />} />
          <Route path="/platform" element={<Platform />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  auth.isPlatformOwner = false;
  rpc.mockReset();
});
afterEach(cleanup);

describe("joining a chapter", () => {
  const submit = (status: string) => {
    rpc.mockResolvedValue({ data: { status, name: "Xi" }, error: null });
    show("/join");
    fireEvent.change(screen.getByLabelText("Chapter code"), { target: { value: "abcd" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
  };

  it("refreshes access and goes home once joined", async () => {
    submit("joined");
    expect(await screen.findByText("Home")).toBeTruthy();
    expect(auth.refreshChapters).toHaveBeenCalled();
  });

  it.each([["invalid", /isn't valid/], ["rate_limited", /Too many attempts/]])("explains %s", async (status, text) => {
    submit(status);
    expect((await screen.findByRole("alert")).textContent).toMatch(text);
  });

  it("shows when approval is needed", async () => {
    submit("pending");
    expect(await screen.findByText("Request sent")).toBeTruthy();
  });
});

describe("platform page", () => {
  it("shows nothing to anyone but the owner", () => {
    show("/platform");
    expect(screen.getByText("Page not found")).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("points to the existing chapter instead of creating a duplicate", async () => {
    auth.isPlatformOwner = true;
    rpc.mockImplementation(async (fn: string) =>
      fn === "create_chapter" ? { data: { status: "exists", chapter_id: "xi", name: "Xi" }, error: null } : { data: [XI], error: null });
    show("/platform");
    await screen.findByText("Xi");
    fireEvent.click(screen.getByRole("button", { name: "Create chapter" }));
    fireEvent.change(screen.getByLabelText("Chapter name"), { target: { value: "Ξ" } });
    fireEvent.change(screen.getByLabelText("University"), { target: { value: "Howard" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("This chapter already exists as Xi.")).toBeTruthy();
    expect(screen.queryByText("It's a different chapter")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open Xi" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Deactivate" })).toBeTruthy());
  });
});
