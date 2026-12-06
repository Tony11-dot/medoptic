// A cap on emails to customers per day. A booking emails whatever address was
// typed, so without a ceiling a script rotating IPs and phone numbers could make
// the clinic's Gmail send mail to a stranger again and again (and get the account
// flagged). Same shape as smsCeiling.ts: the count lives in Redis and resets each
// UTC day. Over the ceiling, the booking still succeeds; only the email is skipped.
// Mail to the clinic's own inbox is not counted.
import "server-only";
import { bumpDailyCounter } from "./db";

export const DEFAULT_EMAIL_DAILY_LIMIT = 150;

/** Count one customer email against today's ceiling; false means "don't send it". */
export async function maySendCustomerEmail(): Promise<boolean> {
  const limit = Number(process.env.EMAIL_DAILY_LIMIT) || DEFAULT_EMAIL_DAILY_LIMIT;
  return (await bumpDailyCounter("email")) <= limit;
}
