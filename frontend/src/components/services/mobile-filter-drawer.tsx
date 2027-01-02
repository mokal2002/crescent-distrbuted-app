"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function MobileFilterDrawer({
  categories,
  initialValues,
}: {
  categories: Array<{ id: string; name: string; slug: string }>;
  initialValues: {
    q: string;
    location: string;
    pinCode: string;
    category: string;
    deliveryType: string;
    minPrice: string;
    maxPrice: string;
    sort: string;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(initialValues.q);
  const [location, setLocation] = useState(initialValues.location);
  const [pinCode, setPinCode] = useState(initialValues.pinCode);
  const [category, setCategory] = useState(initialValues.category);
  const [deliveryType, setDeliveryType] = useState(initialValues.deliveryType);
  const [minPrice, setMinPrice] = useState(initialValues.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialValues.maxPrice);
  const [sort, setSort] = useState(initialValues.sort || "newest");

  const activeCount = [
    initialValues.q,
    initialValues.location,
    initialValues.pinCode,
    initialValues.category,
    initialValues.deliveryType,
    initialValues.minPrice,
    initialValues.maxPrice,
    initialValues.sort && initialValues.sort !== "newest" ? initialValues.sort : "",
  ].filter(Boolean).length;

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (location.trim()) sp.set("location", location.trim());
    if (pinCode.trim()) sp.set("pinCode", pinCode.trim());
    if (category) sp.set("category", category);
    if (deliveryType) sp.set("deliveryType", deliveryType);
    if (minPrice.trim()) sp.set("minPrice", minPrice.trim());
    if (maxPrice.trim()) sp.set("maxPrice", maxPrice.trim());
    if (sort && sort !== "newest") sp.set("sort", sort);
    setOpen(false);
    const qs = sp.toString();
    router.push(qs ? `/services?${qs}` : "/services");
  }

  function resetFilters() {
    setQ("");
    setLocation("");
    setPinCode("");
    setCategory("");
    setDeliveryType("");
    setMinPrice("");
    setMaxPrice("");
    setSort("newest");
    setOpen(false);
    router.push("/services");
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="mobile-filters-trigger"
          className="lg:hidden min-h-[40px] px-3.5 rounded-full gap-1.5 shrink-0"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
          <span>Filters</span>
          {activeCount > 0 && (
            <Badge variant="secondary" className="h-5 min-w-5 px-1.5 text-[10px] font-mono">
              {activeCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="lg:hidden max-h-[88vh] overflow-y-auto rounded-t-2xl px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="text-left pb-3 border-b border-border">
          <SheetTitle className="flex items-center gap-2 text-base">
            <SlidersHorizontal className="h-4 w-4 text-primary" />
            Filter Services
          </SheetTitle>
          <SheetDescription className="text-xs">
            Narrow results by keyword, category, PIN code, delivery mode, and price.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={applyFilters} className="space-y-4 pt-4">
          <div className="space-y-1.5">
            <Label htmlFor="mf-q" className="text-xs text-muted-foreground">
              Keyword
            </Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="mf-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search services..."
                className="pl-9 h-11"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mf-pin" className="text-xs text-muted-foreground">
                Indian PIN Code
              </Label>
              <Input
                id="mf-pin"
                inputMode="numeric"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="e.g. 400053"
                className="h-11 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mf-loc" className="text-xs text-muted-foreground">
                City / Region
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="mf-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City or region"
                  className="pl-9 h-11"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mf-cat" className="text-xs text-muted-foreground">
                Category
              </Label>
              <select
                id="mf-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mf-delivery" className="text-xs text-muted-foreground">
                Delivery Mode
              </Label>
              <select
                id="mf-delivery"
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value)}
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">All (Remote + Covered Onsite)</option>
                <option value="REMOTE">Remote Only</option>
                <option value="ONSITE">Onsite Only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mf-min" className="text-xs text-muted-foreground">
                Min Price (₹)
              </Label>
              <Input
                id="mf-min"
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="0"
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mf-max" className="text-xs text-muted-foreground">
                Max Price (₹)
              </Label>
              <Input
                id="mf-max"
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="5000"
                className="h-11"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mf-sort" className="text-xs text-muted-foreground">
              Sort By
            </Label>
            <select
              id="mf-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="newest">Newest</option>
              <option value="popular">Most Popular</option>
              <option value="rating">Highest Rated</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              className="min-h-[44px]"
            >
              Reset
            </Button>
            <Button type="submit" className="min-h-[44px] font-semibold">
              Apply Filters
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
