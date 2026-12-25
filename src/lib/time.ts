// Events are stored as instants and shown in the event's own time zone.
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function timeZones(): string[] {
  const all = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone");
  return all ?? ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "UTC"];
}

/** An instant as the `YYYY-MM-DDTHH:mm` wall clock in a zone. */
export function toZonedInput(instant: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(instant));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The instant at which a zone's clock reads `value`. Throws for a time skipped by daylight saving. */
export function zonedInputToIso(value: string, timeZone: string): string {
  const wall = Date.parse(`${value}:00Z`);
  if (Number.isNaN(wall)) throw new Error("Enter a valid date and time");
  const offset = (t: number) => Date.parse(`${toZonedInput(new Date(t), timeZone)}:00Z`) - t;
  let t = wall - offset(wall);
  t = wall - offset(t);
  if (toZonedInput(new Date(t), timeZone) !== value) throw new Error("Clocks change then, so this time does not exist");
  return new Date(t).toISOString();
}

export const formatIn = (instant: string, timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone, ...options }).format(new Date(instant));

export const zoneLabel = (instant: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(new Date(instant)).find((p) => p.type === "timeZoneName")?.value ?? timeZone;

/** "Fri, Jan 30, 6:00 PM – 8:00 PM EST" */
export function formatRange(start: string, end: string | null, timeZone: string): string {
  const day: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
  const time: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  let text = formatIn(start, timeZone, { ...day, ...time });
  if (end) {
    const sameDay = toZonedInput(start, timeZone).slice(0, 10) === toZonedInput(end, timeZone).slice(0, 10);
    text += ` – ${formatIn(end, timeZone, sameDay ? time : { ...day, ...time })}`;
  }
  return `${text} ${zoneLabel(start, timeZone)}`;
}
