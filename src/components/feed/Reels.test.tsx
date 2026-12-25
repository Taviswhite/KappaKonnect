// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ activeChapter: { timezone: "America/New_York" } }) }));
vi.mock("@/lib/directory", async (original) => ({ ...(await original<object>()), useDirectory: () => ({ data: [{ user_id: "u1", full_name: "Test Author" }] }) }));
vi.mock("@/lib/feed", () => ({ useFeedUrls: () => (path: string) => `/file/${path}` }));
vi.mock("@/lib/utils", async (original) => ({ ...(await original<object>()), resolveAvatarUrl: () => undefined }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {}, SUPABASE_URL: "" }));
import type { Post } from "@/lib/feed";
import { Reels } from "./Reels";

const post = (id: string, kind = "image", files = 1) => ({
  id, author_id: "u1", caption: `Caption ${id}`, created_at: "2026-12-25T12:00:00Z",
  post_media: Array.from({ length: files }, (_, i) => ({ id: `${id}-${i}`, path: `${id}-${i}`, kind, position: i })),
}) as unknown as Post;
const play = vi.fn(async () => undefined);
beforeEach(() => {
  play.mockClear();
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(cleanup);

it("loads the open post and the next one, not the rest", () => {
  render(<Reels posts={["a", "b", "c", "d"].map((id) => post(id))} onClose={() => undefined} />);
  expect(screen.getByAltText("Caption a")).toBeTruthy();
  expect(screen.getByAltText("Caption b")).toBeTruthy();
  expect(screen.queryByAltText("Caption c")).toBeNull();
  expect(screen.getAllByText("Caption d")).toHaveLength(1);
});

it("plays only the video on screen, silently until asked", () => {
  render(<Reels posts={[post("a", "video"), post("b", "video")]} onClose={() => undefined} />);
  expect(play).toHaveBeenCalledOnce();
  const video = document.querySelector("video")!;
  expect(video.muted).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Turn sound on" }));
  expect(video.muted).toBe(false);
});

it("moves with the arrow keys and closes", () => {
  const close = vi.fn();
  render(<Reels posts={[post("a"), post("b")]} onClose={close} />);
  fireEvent.keyDown(screen.getByRole("region", { name: "Posts" }), { key: "ArrowDown" });
  expect(Element.prototype.scrollTo).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(close).toHaveBeenCalledOnce();
});

it("says so when a video cannot play", () => {
  render(<Reels posts={[post("a", "video")]} onClose={() => undefined} />);
  fireEvent.error(document.querySelector("video")!);
  expect(screen.getByRole("alert").textContent).toBe("This video cannot play on this device");
});
