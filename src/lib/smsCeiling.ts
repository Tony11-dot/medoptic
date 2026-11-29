// A cap on SMS per day. Each text costs money and a booking sends one to
// whatever number was typed, so without a ceiling a script rotating IPs and
// numbers could run up the bill. The count lives in Redis (shared by every
// serverless instance) and resets each UTC day. Over the ceiling, the booking
// still succeeds; only the text is skipped.
import "server-only";
import { bumpDailyCounter } from "./db";

export const DEFAULT_SMS_DAILY_LIMIT = 200;

/** Count one SMS against today's ceiling; false means "don't send it". */
export async function maySendSms(): Promise<boolean> {
  const limit = Number(process.env.SMS_DAILY_LIMIT) || DEFAULT_SMS_DAILY_LIMIT;
  return (await bumpDailyCounter("sms")) <= limit;
}
