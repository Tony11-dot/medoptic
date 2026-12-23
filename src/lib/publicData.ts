// What the home page shows, read through the shared cache (see publicCache.ts). Only public site
// data: text and photos, the services a visitor may book, opening hours and closures.
import "server-only";
import { getBookingSettings, getContent, getServices, getVacations } from "./db";
import { cachedPublic } from "./publicCache";

export const getPublicHome = cachedPublic(
  async () => {
    const [content, services, bookingSettings, vacations] = await Promise.all([getContent(), getServices(), getBookingSettings(), getVacations()]);
    // Only the enabled services leave this function (the switched-off ones are not public).
    const enabledServices = services.filter((s) => s.enabled).sort((a, b) => a.order - b.order);
    return { content, enabledServices, bookingSettings, vacations };
  },
  ["public-home"],
  ["content", "services", "bookingSettings", "vacations"],
);
