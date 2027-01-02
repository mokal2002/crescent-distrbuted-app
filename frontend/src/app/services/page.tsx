import Link from "next/link";
import { Search, MapPin, SlidersHorizontal } from "lucide-react";
import {
  getSsrSelectedLocation,
  getSsrSessionUser,
  ssrApiGet,
  type SsrServiceCardItem,
} from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ServiceCard } from "@/components/service-card";
import { MobileFilterDrawer } from "@/components/services/mobile-filter-drawer";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { isValidIndianPinCode } from "@/lib/pincode";

export const dynamic = "force-dynamic";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [params, selectedLocation] = await Promise.all([
    searchParams,
    getSsrSelectedLocation(),
  ]);
  const q = params.q?.trim() || "";
  const category = params.category?.trim() || "";
  const location = params.location?.trim() || "";
  const pinCode = params.pinCode?.trim() || "";
  const validPin =
    pinCode && isValidIndianPinCode(pinCode)
      ? pinCode
      : !location && selectedLocation?.pinCode
        ? selectedLocation.pinCode
        : "";
  const rawDelivery = params.deliveryType?.trim().toUpperCase();
  const deliveryType =
    rawDelivery === "REMOTE" || rawDelivery === "ONSITE" ? rawDelivery : "";
  const hasLocationSelected = Boolean(validPin || location);
  const minPrice = params.minPrice ? Number(params.minPrice) : undefined;
  const maxPrice = params.maxPrice ? Number(params.maxPrice) : undefined;
  const sort = params.sort || "newest";
  const page = Math.max(1, Number(params.page || "1"));
  const limit = 12;

  const apiParams = new URLSearchParams();
  if (q) apiParams.set("q", q);
  if (category) apiParams.set("category", category);
  if (location) apiParams.set("location", location);
  if (validPin) apiParams.set("pinCode", validPin);
  if (deliveryType) apiParams.set("deliveryType", deliveryType);
  if (minPrice !== undefined && !Number.isNaN(minPrice)) apiParams.set("minPrice", String(minPrice));
  if (maxPrice !== undefined && !Number.isNaN(maxPrice)) apiParams.set("maxPrice", String(maxPrice));
  if (sort) apiParams.set("sort", sort);
  apiParams.set("page", String(page));
  apiParams.set("limit", String(limit));

  const [user, catRes, svcRes] = await Promise.all([
    getSsrSessionUser(),
    ssrApiGet<{
      categories: Array<{ id: string; name: string; slug: string }>;
    }>("/categories"),
    ssrApiGet<{
      services: SsrServiceCardItem[];
      pagination: { total: number; totalPages: number };
    }>(`/services?${apiParams.toString()}`),
  ]);

  const categories = [...(catRes.data?.categories ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const services = svcRes.data?.services ?? [];
  const total = svcRes.data?.pagination?.total ?? 0;
  const totalPages = Math.max(1, svcRes.data?.pagination?.totalPages ?? Math.ceil(total / limit));

  function buildFilterHref(overrides: Record<string, string | undefined>) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (category) sp.set("category", category);
    if (location) sp.set("location", location);
    if (validPin) sp.set("pinCode", validPin);
    if (deliveryType) sp.set("deliveryType", deliveryType);
    if (minPrice !== undefined && !Number.isNaN(minPrice)) sp.set("minPrice", String(minPrice));
    if (maxPrice !== undefined && !Number.isNaN(maxPrice)) sp.set("maxPrice", String(maxPrice));
    if (sort) sp.set("sort", sort);
    for (const [k, v] of Object.entries(overrides)) {
      if (!v) sp.delete(k);
      else sp.set(k, v);
    }
    const qs = sp.toString();
    return qs ? `/services?${qs}` : "/services";
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar user={user} />

      <main className="flex-1 public-container py-6 md:py-8 lg:py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Browse Services</h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono tabular-nums">
              {total} verified service{total === 1 ? "" : "s"} available
              {validPin ? ` · PIN ${validPin}` : ""}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Delivery mode quick filter"
              className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
            >
              <Link
                href={buildFilterHref({ deliveryType: undefined })}
                className={`min-h-[38px] px-4 rounded-full text-xs font-medium inline-flex items-center shrink-0 transition-colors ${
                  !deliveryType
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                All
              </Link>
              <Link
                href={buildFilterHref({ deliveryType: "REMOTE" })}
                className={`min-h-[38px] px-4 rounded-full text-xs font-medium inline-flex items-center shrink-0 transition-colors ${
                  deliveryType === "REMOTE"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                Remote
              </Link>
              <Link
                href={buildFilterHref({ deliveryType: "ONSITE" })}
                className={`min-h-[38px] px-4 rounded-full text-xs font-medium inline-flex items-center shrink-0 transition-colors ${
                  deliveryType === "ONSITE"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                Onsite
              </Link>
            </div>
            <MobileFilterDrawer
              categories={categories}
              initialValues={{
                q,
                location,
                pinCode,
                category,
                deliveryType,
                minPrice: params.minPrice || "",
                maxPrice: params.maxPrice || "",
                sort,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Filters Sidebar (Desktop) */}
          <aside className="hidden lg:block lg:col-span-3">
            <Card className="py-0 gap-0 rounded-xl border-border bg-card shadow-xs lg:sticky lg:top-24">
              <CardHeader className="flex-row items-center justify-between space-y-0 px-5 py-4">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <SlidersHorizontal className="h-4 w-4 text-primary" />
                  Filters
                </CardTitle>
                <Button variant="link" size="sm" asChild className="h-auto p-0 text-xs">
                  <Link href="/services">Reset</Link>
                </Button>
              </CardHeader>
              <Separator />
              <CardContent className="p-5">
                <form method="GET" action="/services" className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="f-q" className="text-xs text-muted-foreground">
                      Keyword
                    </Label>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="f-q"
                        name="q"
                        defaultValue={q}
                        placeholder="Search services..."
                        className="pl-8"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="f-loc" className="text-xs text-muted-foreground">
                      Location
                    </Label>
                    <div className="relative">
                      <MapPin className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="f-loc"
                        name="location"
                        defaultValue={location}
                        placeholder="City or region"
                        className="pl-8"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="f-pin" className="text-xs text-muted-foreground">
                      Indian PIN Code
                    </Label>
                    <Input
                      id="f-pin"
                      name="pinCode"
                      defaultValue={pinCode}
                      placeholder="e.g. 400001"
                      maxLength={6}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="f-cat" className="text-xs text-muted-foreground">
                      Category
                    </Label>
                    <select
                      id="f-cat"
                      name="category"
                      defaultValue={category}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                    <Label htmlFor="f-delivery" className="text-xs text-muted-foreground">
                      Delivery Type
                    </Label>
                    <select
                      id="f-delivery"
                      name="deliveryType"
                      defaultValue={deliveryType}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <option value="">All (Remote + Covered Onsite)</option>
                      <option value="REMOTE">Remote Only</option>
                      <option value="ONSITE">Onsite Only</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="f-min" className="text-xs text-muted-foreground">
                        Min Price
                      </Label>
                      <Input
                        id="f-min"
                        name="minPrice"
                        type="number"
                        defaultValue={params.minPrice}
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="f-max" className="text-xs text-muted-foreground">
                        Max Price
                      </Label>
                      <Input
                        id="f-max"
                        name="maxPrice"
                        type="number"
                        defaultValue={params.maxPrice}
                        placeholder="500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="f-sort" className="text-xs text-muted-foreground">
                      Sort By
                    </Label>
                    <select
                      id="f-sort"
                      name="sort"
                      defaultValue={sort}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <option value="newest">Newest First</option>
                      <option value="rating">Highest Rated</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </select>
                  </div>

                  <Button type="submit" className="w-full">
                    Apply Filters
                  </Button>
                </form>
              </CardContent>
            </Card>
          </aside>

          {/* Results Grid */}
          <div className="lg:col-span-9 space-y-6 min-w-0">
            {!hasLocationSelected && deliveryType !== "REMOTE" && (
              <Card className="border-amber-500/30 bg-amber-500/5 rounded-2xl">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm">
                    <MapPin className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-foreground">
                        Select a location or 6-digit Indian PIN code to browse Onsite services
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Remote services are available everywhere without a location. Onsite services appear once you enter your PIN code or city.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
            {services.length === 0 ? (
              <EmptyStateCard
                icon={<Search className="h-6 w-6" />}
                title={
                  deliveryType === "ONSITE" && !hasLocationSelected
                    ? "Select a location to browse Onsite services"
                    : "No services match your filters"
                }
                description={
                  deliveryType === "ONSITE" && !hasLocationSelected
                    ? "Enter a 6-digit Indian PIN code or city in the Filters sidebar to see available Onsite services."
                    : "Try clearing some filters or searching a different keyword."
                }
                action={
                  <Button variant="outline" asChild>
                    <Link href="/services">Clear Filters</Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 lg:gap-6">
                {services.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={{
                      ...service,
                      price: Number(service.price),
                    }}
                  />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                  const sp = new URLSearchParams();
                  if (q) sp.set("q", q);
                  if (category) sp.set("category", category);
                  if (location) sp.set("location", location);
                  if (validPin) sp.set("pinCode", validPin);
                  if (deliveryType) sp.set("deliveryType", deliveryType);
                  if (minPrice !== undefined && !Number.isNaN(minPrice)) sp.set("minPrice", String(minPrice));
                  if (maxPrice !== undefined && !Number.isNaN(maxPrice)) sp.set("maxPrice", String(maxPrice));
                  if (sort) sp.set("sort", sort);
                  sp.set("page", String(p));
                  return (
                    <Button
                      key={p}
                      variant={p === page ? "default" : "outline"}
                      size="sm"
                      asChild
                    >
                      <Link href={`/services?${sp.toString()}`}>{p}</Link>
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
