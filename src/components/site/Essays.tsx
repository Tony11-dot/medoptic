"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { Essay } from "@/lib/types";
import { ImageBlock } from "@/components/ui/ImageBlock";
import { SectionHeading } from "./SectionHeading";
import { SectionBg } from "./SectionBg";

// Public "Articles" section, built like "Our Services" and edited with the same tools: a card per article with its
// cover photo on top (its own frame shape and crop), the title and the start of the text; tapping a card opens the
// whole article full screen with all its photos and its own detail background.
export function Essays({ essays, bg }: { essays: Essay[]; bg?: string }) {
  const { t, pick } = useI18n();
  const visible = essays.filter((e) => pick(e.title) || pick(e.body));
  const [openId, setOpenId] = useState<string | null>(null);
  const open = visible.find((e) => e.id === openId) ?? null;
  // With a detail background photo the backdrop is the soft, faded section style, so the text is dark.
  const light = !!open?.detailBg;

  // The cover plus any extra photos (de-duped), like a service's detail gallery.
  const detailImages = open
    ? [open.image, ...(open.images ?? [])].filter((v, i, a): v is string => !!v && a.indexOf(v) === i)
    : [];

  // More than one photo: they scroll by themselves every 4 s, like a service's.
  const trackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = trackRef.current;
    if (!el || detailImages.length <= 1) return;
    const id = setInterval(() => {
      const first = el.children[0] as HTMLElement | undefined;
      const step = first ? first.getBoundingClientRect().width + 16 : el.clientWidth;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) el.scrollTo({ left: 0, behavior: "smooth" });
      else el.scrollBy({ left: step, behavior: "smooth" });
    }, 4000);
    return () => clearInterval(id);
  }, [detailImages.length, openId]);

  // Close the article on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (visible.length === 0) return null;

  return (
    <section id="essays" className={`relative scroll-mt-20 overflow-hidden py-20 md:py-28 ${bg ? "flex min-h-screen flex-col justify-center" : ""}`}>
      <SectionBg url={bg} />
      <div className="container-x">
        <SectionHeading eyebrow={t.essays.eyebrow} title={t.essays.heading} subtitle={t.essays.subheading} />

        <div className="mx-auto mt-12 grid max-w-5xl items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((e, i) => (
            <motion.article
              key={e.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: (i % 3) * 0.1, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setOpenId(e.id)}
              role="button"
              tabIndex={0}
              aria-label={pick(e.title) || t.essays.readMore}
              onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && setOpenId(e.id)}
              className="flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-card"
            >
              <div className="overflow-hidden" style={{ aspectRatio: e.aspectRatio ?? "16 / 10" }}>
                {e.image ? (
                  <ImageBlock src={e.image} alt={pick(e.title)} icon="glasses" rounded="rounded-none" objectPosition={e.imagePosition} />
                ) : (
                  <div className="h-full w-full brand-gradient" aria-hidden />
                )}
              </div>
              <div className="flex flex-1 flex-col p-5 pt-4">
                {pick(e.title) && <h3 className="whitespace-pre-line text-xl font-bold text-ink">{pick(e.title)}</h3>}
                {pick(e.body) && (
                  <p className="mt-2 line-clamp-4 whitespace-pre-line text-base leading-relaxed text-muted">{pick(e.body)}</p>
                )}
                <span className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-base font-semibold text-white transition hover:bg-brand-dark">
                  {t.essays.readMore}
                </span>
              </div>
            </motion.article>
          ))}
        </div>
      </div>

      {/* The whole article, full screen, exactly like a service's detail view */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpenId(null)}
            className="fixed inset-0 z-[70] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={pick(open.title)}
          >
            {/* A solid, fixed backdrop: the page never shows through, even under a long article. */}
            {open.detailBg ? (
              <div className="fixed inset-0 bg-white" aria-hidden>
                <SectionBg url={open.detailBg} />
              </div>
            ) : (
              <div className="fixed inset-0 brand-gradient" aria-hidden />
            )}

            <button
              type="button"
              onClick={() => setOpenId(null)}
              aria-label={t.essays.close}
              className="fixed end-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white/90 text-2xl text-ink shadow-lg transition hover:bg-white"
            >
              ✕
            </button>

            <div className="relative z-0 flex min-h-full items-center justify-center p-6">
              <motion.div
                initial={{ scale: 0.96, y: 16 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                onClick={(ev) => ev.stopPropagation()}
                className={`w-full text-center ${detailImages.length > 1 ? "max-w-5xl" : "max-w-3xl"}`}
              >
                {detailImages.length === 1 && (
                  <div className="mx-auto mb-6 w-full max-w-3xl overflow-hidden rounded-2xl shadow-2xl" style={{ aspectRatio: open.aspectRatio ?? "16 / 10" }}>
                    <ImageBlock src={detailImages[0]} alt={pick(open.title)} icon="glasses" rounded="rounded-none" objectPosition={open.imagePosition} />
                  </div>
                )}
                {detailImages.length > 1 && (
                  <div
                    ref={trackRef}
                    dir="ltr"
                    className="mb-6 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {detailImages.map((src, idx) => (
                      <div
                        key={idx}
                        className="shrink-0 basis-[88%] snap-center overflow-hidden rounded-2xl shadow-2xl sm:basis-[78%] lg:basis-[62%]"
                        style={{ aspectRatio: open.aspectRatio ?? "16 / 10" }}
                      >
                        <ImageBlock src={src} alt={`${pick(open.title)} ${idx + 1}`} icon="glasses" rounded="rounded-none" />
                      </div>
                    ))}
                  </div>
                )}
                {pick(open.title) && (
                  <h3 className={`whitespace-pre-line text-3xl font-extrabold md:text-4xl ${light ? "text-ink" : "text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.7)]"}`}>
                    {pick(open.title)}
                  </h3>
                )}
                {pick(open.body) && (
                  // Long text reads better aligned to the start of the line than centred.
                  <p className={`mx-auto mt-5 max-w-2xl whitespace-pre-line text-start text-lg leading-relaxed ${light ? "text-muted" : "text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.7)]"}`}>
                    {pick(open.body)}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setOpenId(null)}
                  className={`mt-8 inline-flex h-12 items-center justify-center rounded-xl px-7 text-base font-semibold shadow-lg transition hover:-translate-y-0.5 ${light ? "bg-brand text-white hover:bg-brand-dark" : "bg-white text-brand-dark"}`}
                >
                  {t.essays.close}
                </button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
