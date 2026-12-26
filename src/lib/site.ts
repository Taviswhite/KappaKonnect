import { Capacitor } from "@capacitor/core";

/** True inside the iPhone and Android apps, where the page has no public address of its own. */
export const isNative = () => Capacitor.isNativePlatform();

/** The website's address, for links that leave the app: check-in codes and emails. */
export const siteUrl = () => import.meta.env.VITE_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "") || (isNative() ? "https://kappakonnect.vercel.app" : window.location.origin);

/** Public contact address, shown on the privacy, rules and support pages. */
export const SUPPORT_EMAIL = "kappakonnect.support@gmail.com";
