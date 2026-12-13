import { z } from "zod";

// Applies to NEW passwords only (sign-up, reset, change). Sign-in must keep
// accepting existing passwords created under the older 6-character rule.
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt (used by Supabase Auth) ignores bytes beyond 72.
export const PASSWORD_MAX_LENGTH = 72;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`);

export const emailSchema = z.string().trim().min(1, "Email is required").email("Enter a valid email address");

export function validateNewPassword(password: string, confirmation: string): string | null {
  const parsed = newPasswordSchema.safeParse(password);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid password";
  if (password !== confirmation) return "Passwords do not match";
  return null;
}
