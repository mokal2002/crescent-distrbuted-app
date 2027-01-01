"use client";

import Link from "next/link";
import { useState } from "react";
import { Heart, MapPin, Star, Zap, CheckCircle2, ArrowRight, Globe } from "lucide-react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatCurrency } from "@/lib/format";
import { toast } from "sonner";

export interface ServiceCardItem {
  id: string;
  title: string;
  slug: string;
  price: number | string;
  priceType?: string;
  deliveryType?: "REMOTE" | "ONSITE";
  ratingAvg: number;
  ratingCount: number;
  city?: string | null;
  instantBooking?: boolean;
  featured?: boolean;
  gallery?: string[];
  category: { name: string; slug: string };
  provider: {
    id: string;
    name: string;
    businessName?: string | null;
    avatarUrl?: string | null;
    isVerifiedProvider?: boolean;
  };
}

const SERVICE_PHOTOS = [
  "/images/services/cleaning.jpg",
  "/images/services/appliance.jpg",
  "/images/services/carwash.jpg",
  "/images/services/carpentry.jpg",
  "/images/services/plumbing.jpg",
  "/images/services/electrical.jpg",
];

const CATEGORY_IMAGES: Record<string, string> = {
  cleaning: "/images/services/cleaning.jpg",
  plumbing: "/images/services/plumbing.jpg",
  electrical: "/images/services/electrical.jpg",
  appliance: "/images/services/appliance.jpg",
  computer: "/images/services/appliance.jpg",
  "car-wash": "/images/services/carwash.jpg",
  carpentry: "/images/services/carpentry.jpg",
  construction: "/images/services/carpentry.jpg",
  interior: "/images/services/cleaning.jpg",
};

function getServicePhoto(slug: string, categorySlug: string): string {
  if (CATEGORY_IMAGES[categorySlug] && categorySlug !== "general-services") {
    return CATEGORY_IMAGES[categorySlug];
  }
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return SERVICE_PHOTOS[hash % SERVICE_PHOTOS.length];
}

export function ServiceCard({
  service,
  initialFavorited = false,
}: {
  service: ServiceCardItem;
  initialFavorited?: boolean;
}) {
  const [favorited, setFavorited] = useState(initialFavorited);
  const [imgError, setImgError] = useState(false);
  const coverImage =
    !imgError && service.gallery?.[0]
      ? service.gallery[0]
      : getServicePhoto(service.slug, service.category.slug);

  async function toggleFavorite(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceId: service.id }),
    });
    if (res.status === 401) {
      toast.error("Please sign in to save favorite services.");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setFavorited(data.favorited);
      toast.success(data.favorited ? "Saved to favorites" : "Removed from favorites");
    }
  }

  return (
    <Card className="group h-full py-0 gap-0 overflow-hidden rounded-xl sm:rounded-2xl border-border/80 bg-card shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-primary/35 flex flex-col">
      {/* Inset Rounded Image Container */}
      <div className="p-1.5 sm:p-2.5 pb-0 relative">
        <Link
          href={`/services/${service.slug}`}
          className="relative block aspect-[16/10] overflow-hidden rounded-lg sm:rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <img
            src={coverImage}
            alt={service.title}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10 pointer-events-none" />
        </Link>

        <div className="absolute left-2.5 top-2.5 sm:left-4 sm:top-4 flex flex-wrap items-center gap-1 pointer-events-none">
          <Badge
            variant="secondary"
            className="hidden sm:inline-flex bg-card/95 text-card-foreground shadow-xs border border-border/60 text-[10px] sm:text-[11px] font-medium"
          >
            {service.category.name}
          </Badge>
          <Badge
            className={
              service.deliveryType === "REMOTE"
                ? "bg-sky-900/90 text-sky-50 dark:bg-sky-950/90 dark:text-sky-200 border-0 gap-0.5 sm:gap-1 shadow-xs text-[10px] sm:text-[11px] font-semibold px-1.5 sm:px-2 py-0.5"
                : "bg-primary/95 text-primary-foreground border-0 gap-0.5 sm:gap-1 shadow-xs text-[10px] sm:text-[11px] font-semibold px-1.5 sm:px-2 py-0.5"
            }
          >
            {service.deliveryType === "REMOTE" ? (
              <>
                <Globe className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                REMOTE
              </>
            ) : (
              <>
                <MapPin className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                ONSITE
              </>
            )}
          </Badge>
          {service.instantBooking && (
            <Badge className="hidden md:inline-flex bg-amber-700/95 text-white border-0 gap-1 shadow-xs text-[11px] font-medium">
              <Zap className="h-3 w-3" />
              Instant
            </Badge>
          )}
        </div>

        <Button
          type="button"
          size="icon"
          variant="secondary"
          onClick={toggleFavorite}
          aria-label="Toggle favorite"
          className="absolute right-2.5 top-2.5 sm:right-4 sm:top-4 h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-card/90 text-foreground hover:bg-card hover:text-destructive shadow-xs transition-colors"
        >
          <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${favorited ? "fill-destructive text-destructive" : ""}`} />
        </Button>
      </div>

      {/* Content Section */}
      <CardContent className="px-2.5 pt-2 pb-2 sm:px-4 sm:pt-3.5 sm:pb-3 flex-1 flex flex-col gap-1.5 sm:gap-2">
        <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs">
          <div className="flex items-center gap-1 min-w-0">
            <Avatar className="h-4 w-4 sm:h-5 sm:w-5 border border-border/60 shrink-0">
              <AvatarImage src={service.provider.avatarUrl || "/images/avatar-50.jpg"} />
              <AvatarFallback className="text-[9px] sm:text-[10px] bg-secondary text-secondary-foreground font-semibold">
                {service.provider.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="truncate font-medium text-muted-foreground">
              {service.provider.businessName || service.provider.name}
            </span>
            {service.provider.isVerifiedProvider && (
              <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" />
            )}
          </div>
          {service.ratingCount > 0 && service.ratingAvg > 0 && (
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 font-medium text-foreground tabular-nums">
              <Star className="h-3 w-3 sm:h-3.5 sm:w-3.5 fill-amber-500 text-amber-500" />
              <span>{service.ratingAvg.toFixed(1)}</span>
              <span className="hidden sm:inline text-muted-foreground font-normal">({service.ratingCount})</span>
            </div>
          )}
        </div>

        <Link
          href={`/services/${service.slug}`}
          className="font-semibold text-xs sm:text-[15px] leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          {service.title}
        </Link>

        {service.city && (
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground mt-auto pt-0.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/80" />
            <span className="truncate">{service.city}</span>
          </div>
        )}
      </CardContent>

      {/* Seamless Footer */}
      <CardFooter className="px-2.5 pb-2.5 pt-1 sm:px-4 sm:pb-4 sm:pt-2 flex items-center justify-between gap-1.5 sm:gap-3 border-t border-border/50">
        <div className="flex flex-col min-w-0">
          <span className="hidden sm:block text-[11px] text-muted-foreground leading-none mb-0.5">
            {service.priceType === "STARTING_FROM" ? "Starting from" : "Fixed rate"}
          </span>
          <div className="flex items-baseline gap-0.5 sm:gap-1">
            <span className="text-sm sm:text-lg font-bold tracking-tight text-foreground tabular-nums">
              {formatCurrency(service.price)}
            </span>
            {service.priceType === "HOURLY" && (
              <span className="text-[10px] sm:text-xs text-muted-foreground">/hr</span>
            )}
          </div>
        </div>
        <Button size="sm" asChild className="rounded-lg sm:rounded-full h-8 sm:h-9 px-2.5 sm:px-4 text-xs gap-1 shadow-xs group/btn shrink-0">
          <Link href={`/services/${service.slug}`}>
            <span className="sm:hidden">Book</span>
            <span className="hidden sm:inline">Book Now</span>
            <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
