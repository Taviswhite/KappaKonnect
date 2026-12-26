// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {}, SUPABASE_URL: "" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, activeChapter: { id: "c" }, loading: false }) }));
vi.mock("./Sidebar", () => ({ Sidebar: () => null }));
vi.mock("@/components/layout/AccountMenu", () => ({ AccountAvatar: () => null, AccountMenu: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/lib/navigation", () => ({ useNavigation: () => [{ label: "Home", path: "/", icon: () => null }], isCurrent: () => false }));
import { AppLayout, AppShell } from "./AppLayout";

const scroll = (y: number) => act(() => { window.scrollY = y; window.dispatchEvent(new Event("scroll")); });
const bar = () => screen.getByRole("navigation", { name: "Main" }).parentElement!;
const away = () => bar().className.includes("opacity-0");

beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  vi.useFakeTimers();
  window.scrollY = 0;
  Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
  render(<MemoryRouter><Routes><Route element={<AppShell />}><Route path="/" element={<AppLayout><Link to="/two">Next</Link></AppLayout>} /><Route path="/two" element={<AppLayout>Two</AppLayout>} /></Route></Routes></MemoryRouter>);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("keeps the very same bar when the page changes", () => {
  const before = bar();
  fireEvent.click(screen.getByText("Next"));
  expect(screen.getByText("Two")).toBeTruthy();
  expect(bar()).toBe(before);
});

it("hides while scrolling down and returns on the way up, at the end and on a new page", () => {
  vi.advanceTimersByTime(600);
  scroll(300);
  expect(away()).toBe(true);
  scroll(296);
  expect(away()).toBe(true);
  scroll(200);
  expect(away()).toBe(false);
  scroll(400);
  expect(away()).toBe(true);
  scroll(5000 - window.innerHeight);
  expect(away()).toBe(false);
  scroll(900);
  scroll(1200);
  expect(away()).toBe(true);
  fireEvent.click(screen.getByText("Next"));
  expect(away()).toBe(false);
  // Being put back where one was is not scrolling.
  scroll(700);
  expect(away()).toBe(false);
});
