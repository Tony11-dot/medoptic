import { Fragment } from "react";
import { promises as fs } from "fs";
import path from "path";
import { getPublicHome } from "@/lib/publicData";
import { Navbar } from "@/components/site/Navbar";
import { ScrollProgress } from "@/components/site/ScrollProgress";
import { Hero } from "@/components/site/Hero";
import { Gallery } from "@/components/site/Gallery";
import { Optometrists } from "@/components/site/Optometrists";
import { Services } from "@/components/site/Services";
import { Reviews } from "@/components/site/Reviews";
import { Essays } from "@/components/site/Essays";
import { Booking } from "@/components/site/Booking";
import { Footer } from "@/components/site/Footer";
import { BlocksLive } from "@/components/site/Blocks";
import { getGoogleRating, getGoogleReviews } from "@/lib/reviews";
import { issueFormToken } from "@/lib/formToken";
import { dateStrInTz, upcomingExtraHours } from "@/lib/schedule";
import type { BlocksPosition, Review } from "@/lib/types";

// Rendered per request (the nonce CSP needs that); the data comes from a shared cache that the
// admin's saves empty at once (see lib/publicCache.ts), so edits still show immediately.
export const dynamic = "force-dynamic";

// Returns `/<name>` if that file exists under /public, else undefined. Lets you
// drop in a default background image without going through the admin uploader.
// public/ never changes while the server runs, so each name is checked once.
const fileBgChecked = new Map<string, Promise<string | undefined>>();
function fileBg(name: string): Promise<string | undefined> {
  let found = fileBgChecked.get(name);
  if (!found) {
    found = fs.access(path.join(process.cwd(), "public", name)).then(
      () => `/${name}`,
      () => undefined,
    );
    fileBgChecked.set(name, found);
  }
  return found;
}

export default async function HomePage() {
  const { content, enabledServices, bookingSettings, vacations } = await getPublicHome();
  // Live Google rating when a Place ID + API key are configured, else the
  // admin-entered figures.
  const rating =
    (await getGoogleRating(content.googlePlaceId)) ??
    (content.googleRating ? { rating: content.googleRating, count: content.googleReviewCount ?? 0 } : null);
  // Extra opening hours customers can still book, shown under the hours.
  const extraHours = upcomingExtraHours(bookingSettings, dateStrInTz(new Date()), vacations);

  const position: BlocksPosition = content.blocksPosition ?? "afterProducts";
  const bg = (id: string) => content.backgrounds?.[id];

  // Reviews: admin-entered + approved visitor submissions (pending ones hidden).
  // Plus the latest live Google reviews when the admin turned that on.
  const liveGoogle = content.showGoogleReviews ? await getGoogleReviews(content.googlePlaceId, "he") : [];
  const reviews: Review[] = [
    ...liveGoogle,
    ...(content.reviews ?? []).filter((r) => r.approved !== false),
  ];

  // "Who We Are" is the home/Hero section. Use the admin-uploaded background if
  // set, otherwise fall back to public/who-we-are.jpg if you've dropped one in.
  const homeBg = bg("home") ?? (await fileBg("who-we-are.jpg"));

  // Every section can be reordered / hidden from the admin (Sections page).
  const sectionEls: Record<string, React.ReactNode> = {
    home: <Hero key="home" hero={content.hero} styles={content.styles} bg={homeBg} />,
    gallery: <Gallery key="gallery" gallery={content.gallery ?? []} bg={bg("gallery")} styles={content.styles} />,
    team: <Optometrists key="team" team={content.team} styles={content.styles} bg={bg("team")} />,
    services: <Services key="services" services={enabledServices} bg={bg("services")} />,
    reviews: (
      <Reviews
        key="reviews"
        reviews={reviews}
        bg={bg("reviews")}
        rating={rating}
        footer={content.footer}
        openingRules={bookingSettings.rules}
        extraHours={extraHours}
      />
    ),
    essays: <Essays key="essays" essays={content.essays ?? []} bg={bg("essays")} />,
    book: <Booking key="book" bg={bg("book")} formToken={issueFormToken()} enabledServices={enabledServices} />,
    contact: <Footer key="contact" footer={content.footer} styles={content.styles} openingRules={bookingSettings.rules} extraHours={extraHours} />,
  };
  const DEFAULT_ORDER = ["home", "gallery", "team", "services", "reviews", "essays", "book", "contact"];
  const order = (content.sectionOrder ?? DEFAULT_ORDER).filter((id) => id in sectionEls);
  for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id);
  const hidden = new Set(content.hiddenSections ?? []);
  const visibleOrder = order.filter((id) => !hidden.has(id));

  // Custom blocks (if any) anchor relative to certain sections.
  const blocksBefore: Record<string, BlocksPosition> = { book: "beforeBooking", contact: "beforeFooter" };
  const blocksAfter: Record<string, BlocksPosition> = { home: "afterHero", gallery: "afterProducts" };
  const blocks = (at: BlocksPosition | undefined) =>
    at && position === at ? <BlocksLive blocks={content.blocks} /> : null;

  return (
    <>
      <ScrollProgress />
      <Navbar sections={visibleOrder} />
      <main>
        {visibleOrder.map((id) => (
          <Fragment key={id}>
            {blocks(blocksBefore[id])}
            {sectionEls[id]}
            {blocks(blocksAfter[id])}
          </Fragment>
        ))}
      </main>
    </>
  );
}
