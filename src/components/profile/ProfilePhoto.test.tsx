// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  profile: { full_name: "Test Person", avatar_url: null as string | null }, refresh: vi.fn(async () => undefined),
  upload: vi.fn(async (_path: string, _file: Blob, _options: object) => ({ error: null as object | null })), remove: vi.fn(async (_paths: string[]) => ({})), saved: [{ id: 1 }] as object[], update: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" }, profile: m.profile, refreshProfile: m.refresh }) }));
vi.mock("@/lib/media", () => ({ prepareImage: async () => new Blob(["x"]) }));
vi.mock("@/integrations/supabase/client", () => ({ SUPABASE_URL: "", supabase: {
  storage: { from: () => ({ upload: m.upload, remove: m.remove }) },
  from: () => ({ update: (row: object) => { m.update(row); return { eq: () => ({ select: async () => ({ data: m.saved, error: null }) }) }; } }),
} }));
import { ProfilePhoto } from "./ProfilePhoto";

const show = () => render(<QueryClientProvider client={new QueryClient()}><ProfilePhoto /></QueryClientProvider>);
const choose = (label: string) => fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(["x"], "me.jpg", { type: "image/jpeg" })] } });
beforeEach(() => { vi.clearAllMocks(); m.profile.avatar_url = null; m.saved = [{ id: 1 }]; });
afterEach(cleanup);

it("saves a chosen photo to the person's own folder", async () => {
  show();
  choose("Add photo");
  await waitFor(() => expect(m.refresh).toHaveBeenCalledOnce());
  const path = m.upload.mock.calls[0][0];
  expect(path).toMatch(/^me\/[0-9a-f-]{36}\.jpg$/);
  expect(m.update).toHaveBeenCalledWith({ avatar_url: `/avatars/${path}` });
  expect(m.remove).not.toHaveBeenCalled();
});

it("removes the person's own old file, but never someone else's", async () => {
  m.profile.avatar_url = "/avatars/me/old.jpg";
  show();
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  await waitFor(() => expect(m.remove).toHaveBeenCalledWith(["me/old.jpg"]));
  expect(m.update).toHaveBeenCalledWith({ avatar_url: null });
  cleanup();
  vi.clearAllMocks();
  m.profile.avatar_url = "/avatars/other/theirs.jpg";
  show();
  choose("Change photo");
  await waitFor(() => expect(m.refresh).toHaveBeenCalledOnce());
  expect(m.remove).not.toHaveBeenCalled();
});

it("takes the upload back when the profile cannot be saved", async () => {
  m.saved = [];
  show();
  choose("Add photo");
  await waitFor(() => expect(m.remove).toHaveBeenCalledWith([m.upload.mock.calls[0][0]]));
  expect(m.refresh).not.toHaveBeenCalled();
});
