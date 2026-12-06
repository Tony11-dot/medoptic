// Shared by the server (which enforces it) and the settings page (which warns early).
export const MIN_PASSWORD_LENGTH = 10;

export type PasswordProblem = "too_short" | "too_common";

// Common long passwords (from public breach lists) that pass the length rule.
const COMMON = new Set([
  "1234567890", "0123456789", "0987654321", "1q2w3e4r5t", "1qaz2wsx3edc", "qwertyuiop", "qwerty1234",
  "password12", "password123", "password1234", "passw0rd123", "iloveyou12", "letmein123", "welcome123",
  "abc1234567", "a1234567890", "123456789a", "123456789q", "abcdefghij", "absolutely", "basketball",
  "california", "charlie123", "christopher", "dragonball", "enterprise", "experience", "highlander",
  "manchester", "playstation", "primetime21", "unbelievable", "undertaker", "university", "washington",
]);

// Words that make a weak password whatever digits or symbols are added (medoptic2024!, Password#1...).
const WEAK_WORDS = new Set(["password", "passw", "medoptic", "optic", "optica", "admin", "administrator", "qwerty", "welcome", "letmein", "iloveyou", "clinic"]);

// Keyboard and alphabet runs: any 10+ characters taken from one of these, forwards or backwards.
const RUNS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm", "abcdefghijklmnopqrstuvwxyz"];

/** Why a new password is refused, or null if it's fine. */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "too_short";
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "too_common";
  if (/^(.)\1+$/u.test(password)) return "too_common"; // one character repeated
  if (/^\d+$/.test(password)) return "too_common"; // only digits: phone numbers, dates
  if (RUNS.some((r) => r.includes(lower) || [...r].reverse().join("").includes(lower))) return "too_common";
  const letters = lower.replace(/[^a-z]/g, "");
  if (WEAK_WORDS.has(letters)) return "too_common";
  return null;
}
