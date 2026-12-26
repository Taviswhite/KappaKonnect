// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ SUPABASE_URL: "" }));
vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
import { EventCard } from "./card-24";

afterEach(cleanup);

it("links the card, keeps its button separate and invents nothing", () => {
  const press = vi.fn();
  const { container } = render(
    <MemoryRouter><EventCard to="/events/1" title="Career Panel" month="Jan" day="5" action={<button onClick={press}>RSVP</button>} /></MemoryRouter>,
  );
  const link = screen.getByRole("link", { name: "Career Panel" });
  expect(link.getAttribute("href")).toBe("/events/1");
  const button = screen.getByRole("button", { name: "RSVP" });
  expect(link.contains(button)).toBe(false);
  fireEvent.click(button);
  expect(press).toHaveBeenCalledOnce();
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).toBe("Jan5Career PanelRSVP");
});

it("opens a hero card from anywhere on the picture", () => {
  const open = vi.fn();
  const { container } = render(<MemoryRouter><EventCard hero onOpen={open} title="Mixer" attendeeLabel="Someone" /></MemoryRouter>);
  const face = screen.getByRole("button", { name: "Mixer" });
  expect(face.parentElement).toBe(container.firstElementChild);
  expect(face.className).toContain("inset-0");
  fireEvent.click(face);
  expect(open).toHaveBeenCalledOnce();
  // The picture stands alone; what it says comes after opening it.
  expect(container.textContent).toBe("");
});
