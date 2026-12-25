// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { makeAuthState, toAuthContext, type MockAuthState } from "@/test/auth-mock";

let authState: MockAuthState = makeAuthState();
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => toAuthContext(authState) }));

const { ProtectedRoute } = await import("./ProtectedRoute");

function renderAdminRoute() {
  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <Routes>
        <Route path="/auth" element={<p>Sign-in page</p>} />
        <Route path="/join" element={<p>Join page</p>} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute requireAnyRole={["admin", "e_board"]}>
              <p>Admin tools</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("FUNC-3 ProtectedRoute", () => {
  afterEach(cleanup);

  it("shows only a loading state while the session and roles load (no admin UI flash)", () => {
    authState = makeAuthState({ loading: true, user: { id: "u1" } });
    renderAdminRoute();
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Admin tools")).toBeNull();
    expect(screen.queryByText("Access denied")).toBeNull();
  });

  it("redirects signed-out visitors to sign in", () => {
    authState = makeAuthState();
    renderAdminRoute();
    expect(screen.getByText("Sign-in page")).toBeTruthy();
  });

  it("sends accounts without a chapter to the join screen", () => {
    authState = makeAuthState({ user: { id: "u1" }, activeChapter: null });
    renderAdminRoute();
    expect(screen.getByText("Join page")).toBeTruthy();
  });

  it("reports a failed account load instead of treating it as having no chapter", () => {
    authState = makeAuthState({ user: { id: "u1" }, activeChapter: null, accountError: true });
    renderAdminRoute();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Join page")).toBeNull();
  });

  it("denies members without the required role", () => {
    authState = makeAuthState({ user: { id: "u1" }, roles: ["member"] });
    renderAdminRoute();
    expect(screen.getByText("Access denied")).toBeTruthy();
    expect(screen.queryByText("Admin tools")).toBeNull();
  });

  it("renders the page for e_board and admins", () => {
    for (const role of ["e_board", "admin"] as const) {
      authState = makeAuthState({ user: { id: "u1" }, roles: [role] });
      renderAdminRoute();
      expect(screen.getByText("Admin tools")).toBeTruthy();
      cleanup();
    }
  });
});
