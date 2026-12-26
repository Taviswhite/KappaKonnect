// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  profile: { full_name: "Test Person", avatar_url: null as string | null }, refresh: vi.fn(async () => undefined), update: vi.fn(), saved: [{ id: 1 }] as object[],
  upload: vi.fn(async (_path: string, _file: Blob, _options: object) => ({ error: null as object | null })), remove: vi.fn(async (_paths: string[]) => ({})),
  download: vi.fn(async (_path: string) => ({ data: new Blob(["kept"]) as Blob | null, error: null as object | null })),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" }, profile: m.profile, refreshProfile: m.refresh }) }));
vi.mock("@/lib/directory", () => ({ useDirectory: () => ({ data: [] }), personById: () => undefined, positionLabel: () => null }));
vi.mock("@/lib/media", () => ({ prepareImage: async () => new Blob(["whole"]) }));
vi.mock("@/components/profile/PhotoEditor", () => ({ PhotoEditor: ({ onSave }: { onSave: (b: Blob) => void }) => <button onClick={() => onSave(new Blob(["framed"]))}>Save framing</button> }));
vi.mock("@/integrations/supabase/client", () => ({ SUPABASE_URL: "", supabase: {
  storage: { from: (bucket: string) => ({
    upload: (path: string, file: Blob, options: object) => m.upload(`${bucket}/${path}`, file, options),
    remove: (paths: string[]) => m.remove(paths.map((p) => `${bucket}/${p}`)), download: (path: string) => m.download(`${bucket}/${path}`),
  }) },
  from: () => ({ update: (row: object) => { m.update(row); return { eq: () => ({ select: async () => ({ data: m.saved, error: null }) }) }; } }),
} }));
import { ProfilePhoto } from "./ProfilePhoto";

const show = () => render(<QueryClientProvider client={new QueryClient()}><ProfilePhoto /></QueryClientProvider>);
const choose = (label: string) => fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(["x"], "me.jpg", { type: "image/jpeg" })] } });
const frame = async () => fireEvent.click(await screen.findByText("Save framing"));
beforeEach(() => { vi.clearAllMocks(); m.profile.avatar_url = null; m.saved = [{ id: 1 }]; });
afterEach(cleanup);

it("frames a chosen photo before saving it, and keeps the whole picture beside it", async () => {
  show();
  choose("Add photo");
  await screen.findByText("Save framing");
  expect(m.upload).not.toHaveBeenCalled();
  await frame();
  await waitFor(() => expect(m.refresh).toHaveBeenCalledOnce());
  const [path, original] = m.upload.mock.calls.map(([name]) => name);
  expect(path).toMatch(/^avatars\/me\/[0-9a-f-]{36}_[0-9a-z]+\.jpg$/);
  // Never in the public place, where what was cropped out could be opened.
  expect(original).toBe(path.replace("avatars/", "avatar-originals/").replace(/_[0-9a-z]+\.jpg$/, ".jpg"));
  expect(m.update).toHaveBeenCalledWith({ avatar_url: `/${path}` });
  expect(m.remove).not.toHaveBeenCalled();
});

it("adjusts from the whole picture and replaces only the framed one", async () => {
  m.profile.avatar_url = "/avatars/me/abc_1.jpg";
  show();
  fireEvent.click(screen.getByRole("button", { name: "Adjust" }));
  await frame();
  await waitFor(() => expect(m.remove).toHaveBeenCalledWith(["avatars/me/abc_1.jpg"]));
  expect(m.remove).toHaveBeenCalledOnce();
  expect(m.download).toHaveBeenCalledWith("avatar-originals/me/abc.jpg");
  expect(m.upload.mock.calls.map(([name]) => name)).toEqual([expect.stringMatching(/^avatars\/me\/abc_[0-9a-z]+\.jpg$/)]);
});

it("changes and removes one's own files, but never someone else's", async () => {
  m.profile.avatar_url = "/avatars/me/abc_1.jpg";
  show();
  choose("Change photo");
  await frame();
  await waitFor(() => expect(m.remove).toHaveBeenCalledWith(["avatar-originals/me/abc.jpg"]));
  expect(m.remove).toHaveBeenCalledWith(["avatars/me/abc_1.jpg"]);
  cleanup();
  vi.clearAllMocks();
  m.profile.avatar_url = "/avatars/other/theirs.jpg";
  show();
  expect(screen.queryByRole("button", { name: "Adjust" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  await waitFor(() => expect(m.update).toHaveBeenCalledWith({ avatar_url: null }));
  await waitFor(() => expect(m.refresh).toHaveBeenCalledOnce());
  expect(m.remove).not.toHaveBeenCalled();
});

it("takes the upload back when the profile cannot be saved", async () => {
  m.saved = [];
  show();
  choose("Add photo");
  await frame();
  await waitFor(() => expect(m.remove.mock.calls.flatMap(([names]) => names)).toEqual(m.upload.mock.calls.map(([name]) => name)));
  expect(m.refresh).not.toHaveBeenCalled();
});
