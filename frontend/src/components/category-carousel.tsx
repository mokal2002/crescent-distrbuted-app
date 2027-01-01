"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Wrench,
  Car,
  Hammer,
  Laptop,
  Home,
  Zap,
  Paintbrush,
  Droplets,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CategoryCarouselItem {
  id: string;
  name: string;
  slug: string;
  _count: { services: number };
}

const categoryIcons: Record<string, React.ReactNode> = {
  appliance: <Wrench className="h-5 w-5" />,
  "car-wash": <Car className="h-5 w-5" />,
  carpentry: <Hammer className="h-5 w-5" />,
  cleaning: <Sparkles className="h-5 w-5" />,
  computer: <Laptop className="h-5 w-5" />,
  "it-support": <Laptop className="h-5 w-5" />,
  construction: <Home className="h-5 w-5" />,
  electrical: <Zap className="h-5 w-5" />,
  interior: <Paintbrush className="h-5 w-5" />,
  plumbing: <Droplets className="h-5 w-5" />,
};

const categoryIconTones = [
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-primary/10 text-primary",
];

export function CategoryCarousel({ categories }: { categories: CategoryCarouselItem[] }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    syncScrollState();
    const el = trackRef.current;
    if (!el) return;

    el.addEventListener("scroll", syncScrollState, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncScrollState);
      observer.observe(el);
    } else {
      window.addEventListener("resize", syncScrollState);
    }

    return () => {
      el.removeEventListener("scroll", syncScrollState);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener("resize", syncScrollState);
      }
    };
  }, [categories.length, syncScrollState]);

  function scrollByDirection(direction: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.75));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollByDirection(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollByDirection(-1);
    }
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Service categories"
      className="relative"
    >
      <div className="hidden md:flex items-center justify-end gap-2 mb-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => scrollByDirection(-1)}
          disabled={!canPrev}
          aria-label="Previous categories"
          className="h-9 w-9 rounded-full border-border bg-card shadow-xs disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => scrollByDirection(1)}
          disabled={!canNext}
          aria-label="Next categories"
          className="h-9 w-9 rounded-full border-border bg-card shadow-xs disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Scrollable categories list"
        className="flex gap-3 md:gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categories.map((cat, idx) => (
          <Link
            key={cat.id}
            href={`/categories/${cat.slug}`}
            className="group snap-start shrink-0 w-[calc(50%-6px)] md:w-[calc(50%-10px)] rounded-xl border border-border bg-card p-3 md:p-5 lg:p-6 transition-colors hover:border-primary flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4"
          >
            {/* Mobile top row: icon + count */}
            <div className="flex items-center justify-between gap-2 md:hidden">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-md shrink-0 ${
                  categoryIconTones[idx % categoryIconTones.length]
                }`}
              >
                {categoryIcons[cat.slug] ?? <Sparkles className="h-4 w-4" />}
              </div>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {cat._count.services}
              </span>
            </div>

            {/* Desktop/Tablet icon + text */}
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`hidden md:flex h-12 w-12 items-center justify-center rounded-md shrink-0 ${
                  categoryIconTones[idx % categoryIconTones.length]
                }`}
              >
                {categoryIcons[cat.slug] ?? <Sparkles className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm md:text-base leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                  {cat.name}
                </p>
                <p className="text-xs md:text-sm text-muted-foreground mt-0.5 tabular-nums">
                  <span className="md:hidden">
                    {cat.slug.includes("electrical") ? "Onsite" : "Remote & Onsite"}
                  </span>
                  <span className="hidden md:inline">
                    {cat._count.services}{" "}
                    {cat._count.services === 1 ? "published service" : "published services"}
                  </span>
                </p>
              </div>
            </div>

            <ChevronRight className="hidden md:block h-5 w-5 text-muted-foreground shrink-0 group-hover:text-primary transition-colors" />
          </Link>
        ))}
      </div>
    </div>
  );
}
