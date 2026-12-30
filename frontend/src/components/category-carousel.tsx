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
  construction: <Home className="h-5 w-5" />,
  electrical: <Zap className="h-5 w-5" />,
  interior: <Paintbrush className="h-5 w-5" />,
  plumbing: <Droplets className="h-5 w-5" />,
};

const categoryIconTones = [
  "bg-pink-500/10 text-pink-600 dark:text-pink-400",
  "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  "bg-blue-500/10 text-blue-600 dark:text-blue-400",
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
      <div className="flex items-center justify-end gap-2 mb-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => scrollByDirection(-1)}
          disabled={!canPrev}
          aria-label="Previous categories"
          className="h-9 w-9 rounded-full border-border/80 bg-card shadow-xs disabled:opacity-40"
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
          className="h-9 w-9 rounded-full border-border/80 bg-card shadow-xs disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Scrollable categories list"
        className="flex gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categories.map((cat, idx) => (
          <Link
            key={cat.id}
            href={`/categories/${cat.slug}`}
            className="group snap-start shrink-0 w-[68%] sm:w-[44%] md:w-[30%] lg:w-[23.5%] rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-purple-400/50 flex flex-row items-center text-left gap-3.5"
          >
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl shrink-0 transition-transform group-hover:scale-105 ${
                categoryIconTones[idx % categoryIconTones.length]
              }`}
            >
              {categoryIcons[cat.slug] ?? <Sparkles className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                {cat.name}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {cat._count.services} {cat._count.services === 1 ? "service" : "services"}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
