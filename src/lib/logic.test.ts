import { describe, expect, it, vi } from "vitest";
import { filterEvents, localInputToIso } from "./events";
import { validateNewPassword } from "./password-policy";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const { attachmentPath, validateAttachment } = await import("@/components/chat/chat-data");

describe("event time handling", () => {
  it("interprets datetime-local values in the device time zone, not UTC", () => {
    const iso = localInputToIso("2026-11-05T18:30");
    expect(new Date(iso).getHours()).toBe(18);
    expect(new Date(iso).getMinutes()).toBe(30);
  });

  it("rejects invalid input instead of storing garbage", () => {
    expect(() => localInputToIso("not a date")).toThrow();
  });
});

describe("event filters", () => {
  const now = new Date("2026-10-25T12:00:00Z");
  const events = [
    { id: "past-social", start_time: "2026-10-01T18:00:00Z", end_time: null, event_type: "social" },
    { id: "running", start_time: "2026-10-25T10:00:00Z", end_time: "2026-10-25T14:00:00Z", event_type: "meeting" },
    { id: "future-service", start_time: "2026-11-01T18:00:00Z", end_time: null, event_type: "service" },
    { id: "untyped", start_time: "2026-11-02T18:00:00Z", end_time: null, event_type: null },
  ];
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("filters by type, treating a missing type as meeting", () => {
    expect(ids(filterEvents(events, { type: "meeting", scope: "all" }, now))).toEqual(["running", "untyped"]);
  });

  it("treats an event that has started but not ended as upcoming", () => {
    expect(ids(filterEvents(events, { type: "all", scope: "upcoming" }, now))).toEqual(["running", "future-service", "untyped"]);
    expect(ids(filterEvents(events, { type: "all", scope: "past" }, now))).toEqual(["past-social"]);
  });
});

describe("new password policy", () => {
  it("enforces length and confirmation", () => {
    expect(validateNewPassword("short", "short")).toMatch(/at least 8/);
    expect(validateNewPassword("x".repeat(73), "x".repeat(73))).toMatch(/at most 72/);
    expect(validateNewPassword("long enough", "long enougH")).toBe("Passwords do not match");
    expect(validateNewPassword("long enough", "long enough")).toBeNull();
  });
});

describe("chat attachments", () => {
  const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type });

  it("accepts images, PDFs and Word documents up to 10 MB", () => {
    expect(validateAttachment(file("a.pdf", "application/pdf", 1024))).toBeNull();
    expect(validateAttachment(file("a.png", "image/png", 1024))).toBeNull();
  });

  it("rejects other types and oversized files", () => {
    expect(validateAttachment(file("a.html", "text/html", 10))).toMatch(/Only images/);
    expect(validateAttachment(file("a.svg", "image/svg+xml", 10))).toMatch(/Only images/);
    expect(validateAttachment(file("big.pdf", "application/pdf", 10 * 1024 * 1024 + 1))).toMatch(/10 MB/);
  });

  it("builds a path scoped to channel and uploader with a sanitised name", () => {
    const path = attachmentPath("chan", "user", "../../etc/passwd <script>.pdf");
    expect(path.startsWith("chan/user/")).toBe(true);
    expect(path.split("/")).toHaveLength(3);
    expect(path).not.toContain("..");
    expect(path).not.toMatch(/[<> ]/);
  });
});
