// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {}, SUPABASE_URL: "" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, profile: { full_name: "Test Member" }, activeChapter: { id: "c", timezone: "America/New_York" }, chapters: [] }) }));
vi.mock("@/components/layout/AccountMenu", () => ({ AccountAvatar: () => null, AccountMenu: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/lib/navigation", () => ({ useUnreadCount: () => 3 }));
vi.mock("@/lib/directory", async (original) => ({ ...(await original<object>()), useDirectory: () => ({ data: [
  { key: "m:1", full_name: "Jordan Atkins", role: "member", title: "Historian", committees: ["Service"], chairs: [] }, { key: "m:2", full_name: "Other Person", role: "member", committees: [], chairs: [] }] }) }));
vi.mock("@/lib/events", () => ({ useEvents: () => ({ data: [{ id: "e1", title: "Service day", location: "Banneker Track", description: null, start_time: "2026-10-09T20:00:00Z", timezone: null }] }) }));
vi.mock("@/lib/documents", () => ({ useDocuments: () => ({ data: { documents: [{ id: "d1", name: "Bylaws" }] } }) }));
vi.mock("@/lib/careers", () => ({ useJobs: () => ({ data: [] }) }));
vi.mock("@/components/careers/JobDialogs", () => ({ JobDetails: () => null }));
vi.mock("@/components/members/PersonProfile", () => ({ PersonProfile: ({ person }: { person: { full_name: string } }) => <p>Profile of {person.full_name}</p> }));
import { TopBar } from "./TopBar";
import { pageFor } from "@/lib/page-titles";
import { profileSetup } from "@/lib/profile-setup";
import { matches } from "@/lib/search";

afterEach(cleanup);
const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><TopBar /><Routes><Route path="/events/:id" element={<p>The event</p>} /><Route path="*" element={null} /></Routes></MemoryRouter>);

it("names each page and offers a way back only from pages without a tab", () => {
  show("/events");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Events");
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  expect(screen.getByRole("link", { name: "Notifications, 3 unread" }).getAttribute("href")).toBe("/notifications");
  expect(screen.getByRole("button", { name: "Profile and account" })).toBeTruthy();
  cleanup();
  show("/admin/posts");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Posts");
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  // A task's own title is the heading of its page.
  expect(pageFor("/tasks/abc")).toMatchObject({ title: "Task", back: "/tasks", detail: true });
});

it("finds people, events and documents, and opens what is chosen", () => {
  show("/");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  const box = screen.getByRole("searchbox", { name: "Search" });
  fireEvent.change(box, { target: { value: "service" } });
  expect(screen.getByText("Jordan Atkins")).toBeTruthy();
  expect(screen.getByText("Service day")).toBeTruthy();
  expect(screen.queryByText("Other Person")).toBeNull();
  fireEvent.click(screen.getByText("Jordan Atkins"));
  expect(screen.getByText("Profile of Jordan Atkins")).toBeTruthy();
  fireEvent.change(box, { target: { value: "zzz" } });
  expect(screen.getByText("No matches")).toBeTruthy();
  fireEvent.change(box, { target: { value: "track day" } });
  fireEvent.click(screen.getByText("Service day"));
  expect(screen.getByText("The event")).toBeTruthy();
  expect(screen.queryByRole("searchbox")).toBeNull();
});

it("matches every word in any order", () => {
  expect(matches("atkins JOR", ["Jordan Atkins", null])).toBe(true);
  expect(matches("jordan smith", ["Jordan Atkins"])).toBe(false);
});

it("counts what is left of a profile and stops once it is complete", () => {
  const profile = { avatar_url: null, bio: " ", phone: "555-0100", graduation_year: 2026, linkedin_url: null };
  expect(profileSetup(profile)).toEqual({ done: 2, total: 5, next: "Add a profile photo" });
  expect(profileSetup({ ...profile, avatar_url: "/avatars/a.jpg", bio: "Hi", linkedin_url: "https://linkedin.com/in/a" })).toBeNull();
});
