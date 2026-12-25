// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ScrollToTop } from "./ScrollToTop";
afterEach(cleanup);

it("starts a new page at the top, but leaves the list alone under an event and when going back", async () => {
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  const router = createMemoryRouter([{ path: "*", element: <ScrollToTop /> }], { initialEntries: ["/events"] });
  render(<RouterProvider router={router} />);
  const go = async (to: string | number) => { scroll.mockClear(); await act(() => router.navigate(to as string)); return scroll.mock.calls.length; };
  expect(await go("/events/abc?view=past")).toBe(0);
  expect(await go("/events?view=past")).toBe(0);
  expect(await go("/members")).toBe(1);
  expect(await go(-1)).toBe(0);
});
