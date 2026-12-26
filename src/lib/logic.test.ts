import { describe, expect, it, vi } from "vitest";
import { combinedRate } from "./attendance";
import { codeFromScan } from "./checkin";
import { toCsv } from "./csv";
import { groupPeople, leadersOf, personById, type Person } from "./directory";
import { amountLabel, statusLabel, myProgress, type Requirement, type Standing } from "./requirements";
import { dayLabel, today } from "./careers";
import { onHome } from "./announcements";
import { describe as detail, words } from "./audit";
import { groupTasks, progressOf, tasksByDue, tasksInView, type Task } from "./tasks";
import { eventsInView } from "./events";
import { detectThreats } from "./threat-detection";
import { formatRange, toZonedInput, zonedInputToIso } from "./time";
import { validateNewPassword } from "./password-policy";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("event times", () => {
  it("reads a wall clock in the chosen zone on both sides of a clock change", () => {
    expect(zonedInputToIso("2027-01-15T18:00", "America/New_York")).toBe("2027-01-15T23:00:00.000Z");
    expect(zonedInputToIso("2027-07-15T18:00", "America/New_York")).toBe("2027-07-15T22:00:00.000Z");
    expect(zonedInputToIso("2027-03-14T03:00", "America/New_York")).toBe("2027-03-14T07:00:00.000Z");
    expect(zonedInputToIso("2027-01-15T18:00", "Asia/Kolkata")).toBe("2027-01-15T12:30:00.000Z");
  });

  it("rejects a time that daylight saving skips, and nonsense", () => {
    expect(() => zonedInputToIso("2027-03-14T02:30", "America/New_York")).toThrow(/does not exist/);
    expect(() => zonedInputToIso("soon", "UTC")).toThrow();
  });

  it("returns what was typed when an event is edited", () => {
    for (const value of ["2027-11-07T01:30", "2027-12-31T23:59", "2027-06-01T00:00"]) {
      expect(toZonedInput(zonedInputToIso(value, "America/Chicago"), "America/Chicago")).toBe(value);
    }
  });

  it("names the event's zone", () => {
    expect(formatRange("2027-01-15T23:00:00Z", "2027-01-16T01:00:00Z", "America/New_York")).toBe("Fri, Jan 15, 6:00 PM – 8:00 PM EST");
  });
});

describe("event views", () => {
  const now = new Date("2026-10-25T12:00:00Z");
  const e = (id: string, start: string, event_type: string | null, end: string | null = null, meeting_type: string | null = null) =>
    ({ id, start_time: start, end_time: end, event_type, meeting_type });
  const events = [
    e("social", "2026-10-01T18:00:00Z", "social"),
    e("running", "2026-10-25T10:00:00Z", "meeting", "2026-10-25T14:00:00Z"),
    e("service", "2026-11-01T18:00:00Z", "service"),
    e("untyped", "2026-11-02T18:00:00Z", null),
    e("eboard", "2026-09-01T18:00:00Z", "executive"),
  ];
  const ids = (view: Parameters<typeof eventsInView>[1], rsvps = new Map<string, string>(), type = "") => {
    const { upcoming, past } = eventsInView(events, view, rsvps, type, now);
    return [upcoming.map((x) => x.id), past.map((x) => x.id)];
  };

  it("keeps a running event upcoming and orders each side", () => {
    expect(ids("upcoming")).toEqual([["running", "service", "untyped"], []]);
    expect(ids("past")).toEqual([[], ["social", "eboard"]]);
    expect(ids("all")).toEqual([["running", "service", "untyped"], ["social", "eboard"]]);
  });

  it("splits meetings from chapter events without losing old records", () => {
    expect(ids("meetings")).toEqual([["running", "untyped"], ["eboard"]]);
    expect(ids("chapter")).toEqual([["service"], ["social"]]);
  });

  it("narrows any view to one type", () => {
    expect(ids("past", new Map(), "Social")).toEqual([[], ["social"]]);
    expect(ids("meetings", new Map(), "E-Board meeting")).toEqual([[], ["eboard"]]);
    expect(ids("upcoming", new Map(), "Social")).toEqual([[], []]);
  });

  it("shows only events I said yes or maybe to", () => {
    expect(ids("mine", new Map([["service", "going"], ["social", "maybe"], ["running", "not_going"]]))).toEqual([["service"], ["social"]]);
  });
});

describe("member groups", () => {
  const p = (full_name: string, role: Person["role"], extra: Partial<Person> = {}) =>
    ({ key: full_name, full_name, role, title: null, is_advisor: false, committees: [], chairs: [], line_label: null, line_order: null, ...extra }) as Person;
  const people = [
    p("Gen", "member"), p("Vice", "e_board", { title: "Second Chair" }), p("Pole", "e_board", { title: "Captain" }),
    p("Chair", "member", { committees: ["Service"], chairs: ["Service"] }), p("Titled", "member", { title: "Scribe" }),
    p("Old", "alumni", { line_label: "SPRING 1999", is_advisor: true, industry: "Law", alumni_id: "old-id" }), p("New", "alumni", { user_id: "new-id", line_label: "FALL 2020 - Name" }),
  ];
  // This chapter's own words, in its own order.
  const titles = ["Captain", "Second Chair", "Scribe"];
  const names = (view: Parameters<typeof groupPeople>[1], search = "", committee = "") =>
    groupPeople(people, view, search, committee, titles).map((g) => [g.heading, g.people.map((x) => x.full_name)]);

  it("shows everyone in one list, by office, with alumni last", () => {
    expect(names("all")).toEqual([[null, ["Pole", "Vice", "Titled", "Chair", "Gen", "New", "Old"]]]);
    expect(names("active")).toEqual([[null, ["Pole", "Vice", "Titled", "Chair", "Gen"]]]);
  });
  it("lists officers, advisors and alumni by line", () => {
    expect(names("officers")).toEqual([[null, ["Pole", "Vice", "Titled", "Chair"]]]);
    expect(names("advisors")).toEqual([[null, ["Old"]]]);
    expect(names("alumni")).toEqual([["Fall 2020", ["New"]], ["Spring 1999", ["Old"]]]);
  });
  it("heads the page with the advisor, first title and E-Board, each person once", () => {
    const both = [...people, p("Both", "e_board", { is_advisor: true })];
    const shown = (lead?: string) => { const { advisor, head, eboard, rest } = leadersOf(both, lead, titles); return [[advisor!], [head!], eboard, rest].map((g) => g.map((x) => x.full_name)); };
    const usual = [["Both"], ["Pole"], ["Vice"], ["Gen", "Chair", "Titled", "Old", "New"]];
    expect(shown()).toEqual(usual);
    expect(shown("old-id")).toEqual([["Old"], ["Pole"], ["Vice", "Both"], ["Gen", "Chair", "Titled", "New"]]);
    // Someone who is no longer an advisor does not stay at the top.
    expect(shown("new-id")).toEqual(usual);
    expect(leadersOf([p("Gen", "member")], null, titles)).toMatchObject({ head: undefined, headTitle: "Captain" });
    // Another order puts someone else at the top, and no list at all puts nobody there.
    expect(leadersOf(people, null, ["scribe ", "Captain"]).head?.full_name).toBe("Titled");
    expect(leadersOf(people).head).toBeUndefined();
  });
  it("searches everyone whatever the filter, and filters by committee", () => {
    expect(names("eboard", "law")).toEqual([[null, ["Old"]]]);
    expect(names("officers", "", "Service")).toEqual([[null, ["Chair"]]]);
  });
});

it("finds nobody for a missing id, even when someone has no account", () => {
  const people = [{ user_id: null, full_name: "No Account" }, { user_id: "u1", full_name: "One" }] as Person[];
  expect([personById(people, null), personById(people, undefined), personById(people, "u1")?.full_name]).toEqual([undefined, undefined, "One"]);
});

describe("tasks", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  const t = (id: string, extra: Partial<Task> = {}) => ({ id, title: id, status: "todo", parent_id: null, assigned_to: null, committee_id: null, created_by: null, due_date: null, completed_at: null, ...extra }) as Task;
  const tasks = [
    t("parent", { created_by: "me" }), t("a", { parent_id: "parent", status: "completed" }), t("b", { parent_id: "parent", assigned_to: "me" }),
    t("b1", { parent_id: "b", status: "completed" }), t("b2", { parent_id: "b" }),
    t("late", { due_date: "2026-12-24T12:00:00Z", committee_id: "c1" }), t("soon", { due_date: "2026-12-28T12:00:00Z" }), t("done", { status: "completed", due_date: "2026-12-01T12:00:00Z" }),
  ];
  const ids = (view: Parameters<typeof tasksInView>[1]) => tasksInView(tasks, view, "me", ["c1"], now).map((x) => x.id);
  it("counts progress from the lowest steps", () => {
    expect(progressOf(tasks, "parent")).toEqual({ done: 2, total: 3 });
    expect(progressOf(tasks, "late")).toEqual({ done: 0, total: 0 });
  });
  it("sorts tasks into views", () => {
    expect([ids("mine"), ids("committee"), ids("created"), ids("done")]).toEqual([["b"], ["late"], ["parent"], ["done"]]);
    expect(ids("all")).toEqual(["parent", "late", "soon"]);
  });
  it("groups by person, with mine first and unassigned last", () => {
    const names: Record<string, string> = { me: "You", z: "Zed", a: "Amy" };
    const list = [t("1"), t("2", { assigned_to: "z" }), t("3", { assigned_to: "me" }), t("4", { assigned_to: "a" }), t("5", { assigned_to: "z" })];
    expect(groupTasks(list, (x) => names[x.assigned_to ?? ""], "Unassigned").map((g) => [g.heading, g.tasks.map((x) => x.id)]))
      .toEqual([["You", ["3"]], ["Amy", ["4"]], ["Zed", ["2", "5"]], ["Unassigned", ["1"]]]);
  });
  it("puts open tasks under how soon they are due, and shows a late subtask", () => {
    const more = [...tasks, t("far", { due_date: "2027-03-01T12:00:00Z" }), t("lateStep", { parent_id: "parent", due_date: "2026-12-20T12:00:00Z" })];
    expect(tasksByDue(tasksInView(more, "all", "me", [], now), now).map((g) => [g.heading, g.tasks.map((x) => x.id)]))
      .toEqual([["Overdue", ["late", "lateStep"]], ["Next 7 days", ["soon"]], ["Later", ["far"]], ["No due date", ["parent"]]]);
  });
});

it("keeps an announcement on Home for its time, or until it is opened", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  const read = new Set(["opened"]);
  expect([["opened", null], ["new", null], ["opened", "2026-12-26T00:00:00Z"], ["new", "2026-12-24T00:00:00Z"]].map(([id, show_until]) => onHome({ id: id!, show_until: show_until! }, read, now))).toEqual([false, true, true, false]);
});

describe("requirement wording", () => {
  it("counts my current requirements, leaving out exemptions, other people and old ones", () => {
    const now = Date.parse("2026-12-25T12:00:00Z");
    const rs = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id })) as Requirement[];
    const st = (requirement_id: string, status: Standing["status"], due: string, user_id = "me") => ({ requirement_id, user_id, status, value: 1, due_at: `${due}T00:00:00Z` });
    const { done, total, left } = myProgress(rs, [
      st("a", "open", "2027-02-01"), st("b", "met", "2027-01-05"), st("c", "exempt", "2027-01-05"), st("d", "missed", "2026-12-20"), st("e", "missed", "2026-05-01"), st("f", "met", "2026-05-01"), st("b", "open", "2027-01-05", "other"),
    ], "me", now);
    expect([done, total, left.map((x) => x.r.id)]).toEqual([1, 3, ["d", "a"]]);
  });
  it("says what was done and never claims a rate is final early", () => {
    expect(amountLabel({ kind: "events", target: 3, unit: null }, 2)).toBe("2 of 3 events");
    expect(amountLabel({ kind: "manual", target: 10, unit: "hours" }, 4.5)).toBe("4.5 of 10 hours");
    expect(amountLabel({ kind: "attendance", target: 75, unit: null }, null)).toBe("No events yet, goal 75%");
    const s = { status: "met" as const, due_at: "2026-12-31T00:00:00Z" };
    expect(statusLabel({ kind: "attendance" }, s, Date.parse("2026-12-25"))).toBe("On track");
    expect(statusLabel({ kind: "attendance" }, s, Date.parse("2027-01-02"))).toBe("Done");
  });
});

describe("check-in codes, exports and rates", () => {
  const code = "0123456789abcdef0123456789abcdef";
  it("accepts only this app's check-in links", () => {
    expect(codeFromScan(`https://kappakonnect.vercel.app/c/${code}`)).toBe(code);
    for (const bad of [`javascript:alert(1)//x/c/${code}`, "https://x.test/attendance?event=1&checkin=true", `https://x.test/c/${code}/more`, code]) {
      expect(codeFromScan(bad)).toBeNull();
    }
  });

  it("stops spreadsheet formulas in exports", () => {
    expect(toCsv([["=1+1", 'a "b"', null]])).toBe('"\'=1+1","a ""b""",""');
  });

  it("leaves excused out and reports nothing when nothing counted", () => {
    const r = (eligible: number, attended: number, excused: number) => ({ user_id: "u", eligible, attended, excused, rate: null });
    expect(combinedRate([r(4, 2, 1), r(4, 3, 0)])).toBe(71.4);
    expect(combinedRate([r(2, 0, 2)])).toBeNull();
    expect(combinedRate([])).toBeNull();
  });
});

describe("suspicious links", () => {
  const threat = (query: string) => detectThreats(`https://x.test/events?${query}`);
  it("allows ordinary links with several parameters", () => {
    expect(threat("layout=calendar&view=meetings")).toBe(false);
  });
  it("still blocks what it blocked before", () => {
    for (const q of ["a=1&b=<script>x</script>", "q=%27%20or%201=1", "q=x%26y", "q=a;ls", "onload=1", "q=../../etc", "q=javascript:alert(1)"]) expect(threat(q), q).toBe(true);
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

it("writes the activity log in the app's own words", () => {
  expect(["post_approve", "requirement_insert", "requirement_record_delete", "committee_member_insert", "title_changed", "violations_checked"].map(words))
    .toEqual(["Post approved", "Objective added", "Objective progress removed", "Committee member added", "Title changed", "Violations checked"]);
  expect(detail({ kind: "credit", note: "Food bank", amount: 4, requirement_id: "11111111-1111-1111-1111-111111111111" }, "UTC")).toBe("Credit given · Food bank · Amount: 4");
});

it("keeps a job's last day on its own calendar day", () => {
  expect([today(0, new Date(2026, 11, 25, 23, 30)), today(30, new Date(2026, 11, 25))]).toEqual(["2026-12-25", "2027-01-24"]);
  expect(dayLabel("2027-01-24")).toBe("Jan 24, 2027");
});
