// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/components/announcements/AnnouncementDialog", () => ({ AnnouncementDialog: () => null }));
vi.mock("@/components/dashboard/HomeAnnouncements", () => ({ HomeAnnouncements: () => <p>notice</p> }));
vi.mock("@/components/dashboard/TaskList", () => ({ TaskList: () => <p>task</p> }));
vi.mock("@/lib/permissions", () => ({ useCan: () => false }));
vi.mock("@/lib/navigation", () => ({ useNavigation: () => ({ main: [{ path: "/tasks", badge: 2 }], more: [] }) }));
import { HomeTabs } from "./HomeTabs";
afterEach(cleanup);

it("switches between announcements and tasks", () => {
  render(<MemoryRouter><HomeTabs shown={["announcements", "taskList"]} /></MemoryRouter>);
  expect(screen.getByText("notice")).toBeTruthy();
  expect(screen.queryByText("task")).toBeNull();
  fireEvent.mouseDown(screen.getByRole("tab", { name: /My tasks 2 open/ }), { button: 0 });
  expect(screen.getByText("task")).toBeTruthy();
  expect(screen.queryByText("notice")).toBeNull();
});

it("shows only what the member may use", () => {
  render(<MemoryRouter><HomeTabs shown={["announcements"]} /></MemoryRouter>);
  expect(screen.getAllByRole("tab")).toHaveLength(1);
});

it("opens on the tasks side from an objective's notification", () => {
  render(<MemoryRouter initialEntries={["/?tab=tasks"]}><HomeTabs shown={["announcements", "taskList"]} /></MemoryRouter>);
  expect(screen.getByText("task")).toBeTruthy();
});
