// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LinkedText } from "./linked-text";
afterEach(cleanup);

it("links https addresses by site name and leaves everything else as text", () => {
  const { container } = render(<p><LinkedText>{"Hello <b>there</b>\nOriginal post: https://www.instagram.com/p/abc/ javascript:alert(1) http://plain.test"}</LinkedText></p>);
  expect(screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["instagram.com", "https://www.instagram.com/p/abc/"]]);
  expect(container.querySelector("b")).toBeNull();
  expect(container.textContent).toContain("javascript:alert(1) http://plain.test");
});
