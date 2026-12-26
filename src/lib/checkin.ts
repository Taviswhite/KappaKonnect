import { siteUrl } from "@/lib/site";

export const checkInUrl = (code: string) => `${siteUrl()}/c/${code}`;

/** Reads the code out of a scanned link. Anything else is not one of ours. */
export const codeFromScan = (text: string) => text.match(/^https?:\/\/[^/\s]+\/c\/([0-9a-f]{32})$/)?.[1] ?? null;

export function currentPosition(): Promise<{ _lat: number; _lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("unavailable"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ _lat: p.coords.latitude, _lng: p.coords.longitude }),
      reject,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}
