import { vi } from "vitest";
import type { AppRole } from "@/contexts/AuthContext";

export interface MockAuthState {
  user: { id: string; email?: string } | null;
  session: object | null;
  loading: boolean;
  roles: AppRole[];
  /** Defaults to a chapter; null simulates an account that has not joined one. */
  activeChapter: { id: string; name: string } | null;
  accountError: boolean;
  isPasswordRecovery: boolean;
  authRedirectError: string | null;
  sendPasswordReset: ReturnType<typeof vi.fn>;
  signIn: ReturnType<typeof vi.fn>;
  signUp: ReturnType<typeof vi.fn>;
  resendConfirmationEmail: ReturnType<typeof vi.fn>;
  completePasswordRecovery: ReturnType<typeof vi.fn>;
}

export function makeAuthState(overrides: Partial<MockAuthState> = {}): MockAuthState {
  return {
    user: null,
    session: null,
    loading: false,
    roles: [],
    activeChapter: { id: "c1", name: "Xi" },
    accountError: false,
    isPasswordRecovery: false,
    authRedirectError: null,
    sendPasswordReset: vi.fn(async () => ({ error: null })),
    signIn: vi.fn(async () => ({ error: null })),
    signUp: vi.fn(async () => ({ error: null })),
    resendConfirmationEmail: vi.fn(async () => ({ error: null })),
    completePasswordRecovery: vi.fn(),
    ...overrides,
  };
}

export function toAuthContext(state: MockAuthState) {
  return {
    ...state,
    profile: null,
    roles: state.roles.map((role) => ({ role })),
    hasRole: (role: AppRole) => state.roles.includes(role),
    signOut: vi.fn(async () => {}),
  };
}
