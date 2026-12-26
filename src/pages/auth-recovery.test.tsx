// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { makeAuthState, toAuthContext, type MockAuthState } from "@/test/auth-mock";

let authState: MockAuthState = makeAuthState();
const updateUser = vi.fn(async () => ({ error: null }));
const signOut = vi.fn(async () => ({ error: null }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => toAuthContext(authState) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { updateUser, signOut } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/assets/app-logo.png", () => ({ default: "app-logo.png" }));

const { default: Auth } = await import("./Auth");
const { default: ResetPassword } = await import("./ResetPassword");

const renderPage = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("FUNC-4 forgot-password request", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("uses a dedicated, validated email field", async () => {
    authState = makeAuthState();
    renderPage(<Auth />);
    fireEvent.click(screen.getByText("Forgot password?"));
    expect(screen.getByText("Reset your password")).toBeTruthy();
    expect(screen.queryByLabelText("Password")).toBeNull();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByText("Send reset link"));
    expect(await screen.findByText("Enter a valid email address")).toBeTruthy();
    expect(authState.sendPasswordReset).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " Brother@Example.com " } });
    fireEvent.click(screen.getByText("Send reset link"));
    await waitFor(() => expect(authState.sendPasswordReset).toHaveBeenCalledWith("Brother@Example.com"));
    expect(await screen.findByText(/If an account exists for/)).toBeTruthy();
  });

  it("still accepts short legacy passwords at sign-in", async () => {
    authState = makeAuthState();
    renderPage(<Auth />);
    fireEvent.change(screen.getByLabelText("Email, Username, or Phone"), { target: { value: "jordan" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "abc123" } });
    fireEvent.click(screen.getByText("Sign In"));
    await waitFor(() => expect(authState.signIn).toHaveBeenCalledWith("jordan", "abc123"));
  });
});

describe("FUNC-4 reset-password page", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("refuses to change a password without a recovery session", () => {
    authState = makeAuthState();
    renderPage(<ResetPassword />);
    expect(screen.queryByLabelText("New Password")).toBeNull();
    expect(screen.getByText("Send a new reset link")).toBeTruthy();
  });

  it("explains an expired link and offers a new one", () => {
    authState = makeAuthState({ authRedirectError: "Email link is invalid or has expired" });
    renderPage(<ResetPassword />);
    expect(screen.getByText("This password reset link is invalid or has expired.")).toBeTruthy();
  });

  it("sends an ordinary signed-in user to Settings instead of allowing a reset", () => {
    authState = makeAuthState({ user: { id: "u1" }, session: {} });
    renderPage(<ResetPassword />);
    expect(screen.queryByLabelText("New Password")).toBeNull();
    expect(screen.getByText("Go to Settings")).toBeTruthy();
  });

  it("validates, updates the password, then revokes all sessions", async () => {
    authState = makeAuthState({ user: { id: "u1" }, session: {}, isPasswordRecovery: true });
    renderPage(<ResetPassword />);

    fireEvent.change(screen.getByLabelText("New Password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: "short" } });
    fireEvent.click(screen.getByText("Update Password"));
    expect(await screen.findByText("Password must be at least 8 characters")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("New Password"), { target: { value: "long enough pw" } });
    fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: "different pw!!" } });
    fireEvent.click(screen.getByText("Update Password"));
    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(updateUser).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: "long enough pw" } });
    fireEvent.click(screen.getByText("Update Password"));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: "long enough pw" }));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "global" }));
    expect(authState.completePasswordRecovery).toHaveBeenCalled();
  });
});
