// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" }, activeChapter: { timezone: "America/New_York" } }) }));
vi.mock("@/lib/directory", async (original) => ({ ...(await original<object>()), useDirectory: () => ({ data: [{ user_id: "u1", full_name: "Test Author" }] }) }));
vi.mock("@/lib/feed", () => ({ useFeedUrls: () => (path: string) => `/file/${path}` }));
vi.mock("@/lib/utils", async (original) => ({ ...(await original<object>()), resolveAvatarUrl: () => undefined }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {}, SUPABASE_URL: "" }));
vi.mock("./NewPostDialog", () => ({ NewPostDialog: ({ children }: { children: unknown }) => children }));
vi.mock("./DeletePost", () => ({ DeletePost: ({ children }: { children: unknown }) => children }));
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

it("goes on and back with a tap on either side, through a post's own photos first", () => {
  const scrolled = Element.prototype.scrollTo as unknown as ReturnType<typeof vi.fn>;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, width: 300 } as DOMRect);
  render(<Reels canAdd posts={[post("a", "image", 2), post("b", "video")]} onClose={() => undefined} />);
  const tap = (el: Element, x: number) => { scrolled.mockClear(); fireEvent.click(el, { detail: 1, clientX: x }); return scrolled.mock.calls.map(([to]) => Object.keys(to as object)[0]); };
  expect(tap(screen.getByAltText("Caption a, 1 of 2"), 250)).toEqual(["left"]);
  // Nothing comes before the first photo.
  expect(tap(screen.getByAltText("Caption a, 1 of 2"), 20)).toEqual([]);
  const video = document.querySelector("video")!;
  expect(tap(video, 20)).toEqual(["top"]);
  play.mockClear();
  expect(tap(video, 150)).toEqual([]);
  expect(play).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Add yours" })).toBeTruthy();
});

it("stays where the reader went instead of jumping back to the post it opened on", () => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  render(<Reels posts={[post("a"), post("b"), post("c")]} start={1} onClose={() => undefined} />);
  const region = screen.getByRole("region", { name: "Posts" });
  expect(region.scrollTop).toBe(800);
  region.scrollTop = 1600;
  fireEvent.scroll(region);
  expect(region.scrollTop).toBe(1600);
});
