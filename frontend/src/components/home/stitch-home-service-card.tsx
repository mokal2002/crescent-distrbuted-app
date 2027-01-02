"use client";

import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, Star } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { getStitchServicePhoto } from "@/lib/service-images";
import type { SsrServiceCardItem } from "@/lib/ssr-api";

export function StitchHomeServiceCard({
  service,
}: {
  service: SsrServiceCardItem;
}) {
  const [imgError, setImgError] = useState(false);
  const rawGallery = service.gallery?.[0];
  const isLegacyStock =
    !rawGallery ||
    rawGallery.startsWith("/images/service-thumb") ||
    rawGallery.startsWith("/images/services/");
  const coverImage =
    !imgError && rawGallery && !isLegacyStock
      ? rawGallery
      : getStitchServicePhoto({
          slug: service.slug,
          categorySlug: service.category.slug,
          deliveryType: service.deliveryType,
          title: service.title,
        });

  const isRemote = service.deliveryType === "REMOTE";
  const providerLabel = service.provider.businessName || service.provider.name;
  const hasRating = service.ratingCount > 0 && service.ratingAvg > 0;

  return (
    <Link
      href={`/services/${service.slug}`}
      className="group flex flex-col justify-between rounded-xl border border-border bg-card overflow-hidden transition-all duration-200 hover:border-primary hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring h-full"
    >
      <div className="overflow-hidden bg-muted">
        <img
          src={coverImage}
          alt={service.title}
          onError={() => setImgError(true)}
          className="w-full aspect-[16/10] md:h-40 lg:h-36 md:aspect-auto object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
        />
      </div>

      <div className="p-2.5 md:p-4 flex-1 flex flex-col justify-between gap-2 md:gap-3">
        <div className="flex flex-col gap-1.5">
          {/* Top row: delivery badge + (mobile: rating | tablet/desktop: price) */}
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={`inline-flex items-center px-1.5 md:px-2 py-0.5 rounded-sm text-[11px] font-semibold tracking-wider uppercase ${
                isRemote
                  ? "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {isRemote ? "REMOTE" : "ONSITE"}
            </span>

            {hasRating && (
              <span className="md:hidden inline-flex items-center gap-0.5 text-xs font-medium text-foreground tabular-nums">
                <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                {service.ratingAvg.toFixed(1)}
              </span>
            )}

            <span className="hidden md:inline font-mono text-sm font-semibold tabular-nums text-foreground">
              {formatCurrency(service.price)}
            </span>
          </div>

          <h3 className="text-sm md:text-base lg:text-sm font-semibold leading-snug text-foreground line-clamp-2 group-hover:text-primary transition-colors">
            {service.title}
          </h3>

          {/* Mobile provider line */}
          <p className="md:hidden text-xs text-muted-foreground inline-flex items-center gap-1 min-w-0">
            {service.provider.isVerifiedProvider && (
              <BadgeCheck className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{providerLabel}</span>
          </p>
        </div>

        {/* Mobile footer: price + Book */}
        <div className="flex md:hidden items-center justify-between pt-2 border-t border-border">
          <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
            {formatCurrency(service.price)}
          </span>
          <span className="text-xs font-semibold text-primary">Book</span>
        </div>

        {/* Tablet/Desktop footer: provider + rating */}
        <div className="hidden md:flex items-center justify-between gap-2 pt-2.5 border-t border-border text-xs text-muted-foreground">
          <span className="truncate">{providerLabel}</span>
          {hasRating && (
            <span className="inline-flex items-center gap-0.5 font-medium text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
              {service.ratingAvg.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
