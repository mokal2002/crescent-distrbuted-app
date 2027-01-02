import Link from "next/link";
import {
  Search,
  ArrowRight,
  BadgeCheck,
  Laptop,
  Wrench,
  Sparkles,
} from "lucide-react";
import {
  getSsrSelectedLocation,
  getSsrSessionUser,
  ssrApiGet,
  type SsrServiceCardItem,
} from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { Footer } from "@/components/footer";
import { CategoryCarousel } from "@/components/category-carousel";
import { StitchHomeServiceCard } from "@/components/home/stitch-home-service-card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Button } from "@/components/ui/button";
import { isValidIndianPinCode } from "@/lib/pincode";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | undefined>>;
} = {}) {
  const [sp, selectedLocation] = await Promise.all([
    searchParams ? searchParams : Promise.resolve({} as Record<string, string | undefined>),
    getSsrSelectedLocation(),
  ]);
  const pinCode = sp.pinCode?.trim() || "";
  const validPin =
    pinCode && isValidIndianPinCode(pinCode)
      ? pinCode
      : !sp.location?.trim() && selectedLocation?.pinCode
        ? selectedLocation.pinCode
        : "";
  const location = sp.location?.trim() || "";
  const rawDelivery = sp.deliveryType?.trim().toUpperCase();
  const deliveryType =
    rawDelivery === "REMOTE" || rawDelivery === "ONSITE" ? rawDelivery : "";

  const homeParams = new URLSearchParams();
  if (validPin) homeParams.set("pinCode", validPin);
  if (location) homeParams.set("location", location);
  if (deliveryType) homeParams.set("deliveryType", deliveryType);
  const homeQs = homeParams.toString();

  const [user, homeRes, remoteCountRes, onsiteCountRes, recentRes, providersRes] =
    await Promise.all([
      getSsrSessionUser(),
      ssrApiGet<{
        categories: Array<{
          id: string;
          name: string;
          slug: string;
          _count: { services: number };
        }>;
        services: SsrServiceCardItem[];
        heroTitle: string;
        heroSubtitle: string;
      }>(`/public/home${homeQs ? `?${homeQs}` : ""}`),
      ssrApiGet<{ pagination?: { total?: number } }>("/services?limit=1&deliveryType=REMOTE"),
      ssrApiGet<{ pagination?: { total?: number } }>(
        `/services?limit=1&deliveryType=ONSITE${validPin ? `&pinCode=${encodeURIComponent(validPin)}` : location ? `&location=${encodeURIComponent(location)}` : ""}`
      ),
      ssrApiGet<{ services?: SsrServiceCardItem[] }>(
        `/services?limit=4&sort=newest${homeQs ? `&${homeQs}` : ""}`
      ),
      ssrApiGet<{
        providers?: Array<{ id: string; isVerifiedProvider: boolean }>;
      }>("/public/providers"),
    ]);

  const categories = homeRes.data?.categories ?? [];
  const featuredServices = (homeRes.data?.services ?? []).slice(0, 4);
  const recentServices = (recentRes.data?.services ?? homeRes.data?.services ?? []).slice(0, 4);
  const categoryServiceTotal = categories.reduce((sum, c) => sum + c._count.services, 0);
  const remoteTotal = remoteCountRes.data?.pagination?.total ?? 0;
  const rawOnsiteTotal = onsiteCountRes.data?.pagination?.total ?? 0;
  const totalServices =
    categoryServiceTotal > 0
      ? categoryServiceTotal
      : remoteTotal + rawOnsiteTotal || featuredServices.length;
  const onsiteTotal =
    rawOnsiteTotal > 0
      ? rawOnsiteTotal
      : Math.max(0, totalServices - remoteTotal);
  const verifiedProvidersCount =
    providersRes.data?.providers?.filter((p) => p.isVerifiedProvider).length ?? 0;

  const featuredHeading = validPin
    ? `Featured in ${validPin}`
    : location
      ? `Featured in ${location}`
      : "Featured services";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar user={user} totalServices={totalServices} />

      <main className="flex-1 public-container pt-6 pb-8 lg:py-8 flex flex-col gap-8">
        {/* MOBILE HERO (01-home.html) */}
        <section className="flex flex-col gap-4 md:hidden">
          <div className="flex flex-col gap-2">
            <h1 className="text-[26px] font-bold tracking-tight leading-[1.15] text-foreground text-balance">
              Reliable tech &amp; electrical care in your area
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed text-pretty">
              Book verified specialists for remote IT help or scheduled onsite visits at transparent ₹ prices.
            </p>
          </div>

          <form action="/services" method="GET" className="relative flex items-center w-full">
            <label htmlFor="mobile-home-search" className="sr-only">
              Search services
            </label>
            <Search
              className="h-5 w-5 text-muted-foreground absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="mobile-home-search"
              type="search"
              name="q"
              placeholder="Search laptop repair, Wi-Fi, UPS..."
              className="w-full min-h-[48px] pl-11 pr-3 py-2 rounded-md bg-card text-foreground placeholder:text-muted-foreground border border-border focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </form>
        </section>

        {/* TABLET HERO (01-home-tablet.html) */}
        <section className="hidden md:grid lg:hidden md:grid-cols-12 gap-6 items-center bg-card border border-border rounded-xl p-6">
          <div className="md:col-span-7 flex flex-col gap-3">
            <span className="inline-flex items-center self-start gap-1.5 px-2.5 py-1 rounded-sm bg-accent text-accent-foreground text-xs font-medium">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              PIN-Verified Local Care
            </span>
            <h1 className="text-3xl font-bold tracking-tight leading-[1.15] text-foreground">
              Trusted IT &amp; electrical care, remote or at your door.
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Transparent ₹ pricing across {verifiedProvidersCount} verified{" "}
              {verifiedProvidersCount === 1 ? "provider" : "providers"}—with provider-assigned technicians.
            </p>
          </div>

          <div className="md:col-span-5 flex flex-col gap-3">
            <form action="/services" method="GET" className="flex flex-col gap-2">
              <label htmlFor="tablet-home-search" className="sr-only">
                Search services
              </label>
              <div className="relative">
                <Search
                  className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="tablet-home-search"
                  type="search"
                  name="q"
                  placeholder="Search laptop, Wi-Fi, UPS..."
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-md bg-muted/50 text-foreground placeholder:text-muted-foreground border border-border focus:border-primary focus:ring-1 focus:ring-primary text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] px-4 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition-opacity text-sm font-medium"
              >
                Search {totalServices} Services
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/services?deliveryType=REMOTE"
                className="min-h-[44px] px-3 rounded-md bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200 flex items-center justify-center gap-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Remote ({remoteTotal})</span>
              </Link>
              <Link
                href="/services?deliveryType=ONSITE"
                className="min-h-[44px] px-3 rounded-md bg-secondary text-secondary-foreground flex items-center justify-center gap-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Onsite ({onsiteTotal})</span>
              </Link>
            </div>
          </div>
        </section>

        {/* TABLET SCALE STRIP (01-home-tablet.html) */}
        <section className="hidden md:grid lg:hidden grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {totalServices}
            </span>
            <span className="text-xs text-muted-foreground">Published Services</span>
          </div>
          <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {verifiedProvidersCount}
            </span>
            <span className="text-xs text-muted-foreground">Verified Providers</span>
          </div>
          <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {remoteTotal} / {onsiteTotal}
            </span>
            <span className="text-xs text-muted-foreground">Remote &amp; Onsite</span>
          </div>
        </section>

        {/* DESKTOP HERO SPLIT (01-home-desktop.html) */}
        <section className="hidden lg:grid lg:grid-cols-12 gap-8 items-center bg-card border border-border rounded-xl p-8">
          <div className="col-span-7 flex flex-col gap-4">
            <span className="inline-flex items-center self-start gap-1.5 px-2.5 py-1 rounded-sm bg-accent text-accent-foreground text-xs font-medium">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Trusted Local Services
            </span>
            <h1 className="text-4xl xl:text-[42px] font-bold tracking-tight leading-[1.12] text-foreground">
              Trusted IT &amp; electrical care, remote or at your door.
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-2xl">
              Book transparent ₹ INR services from {verifiedProvidersCount} verified local{" "}
              {verifiedProvidersCount === 1 ? "provider" : "providers"}—with provider-managed
              technician assignment and zero guesswork.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <Link
                href="/services"
                className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition-opacity text-sm font-medium"
              >
                Explore {totalServices} Services
              </Link>
              <Link
                href="/categories"
                className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-md bg-muted/50 text-foreground border border-border hover:bg-muted transition-colors text-sm font-medium"
              >
                Browse Categories
              </Link>
            </div>
          </div>

          <div className="col-span-5 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {totalServices}
              </span>
              <span className="text-xs text-muted-foreground">Published Services</span>
            </div>
            <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {remoteTotal} / {onsiteTotal}
              </span>
              <span className="text-xs text-muted-foreground">Remote &amp; Onsite Services</span>
            </div>
            <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {verifiedProvidersCount}
              </span>
              <span className="text-xs text-muted-foreground">Verified Providers</span>
            </div>
            <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {categories.length}
              </span>
              <span className="text-xs text-muted-foreground">Service Categories</span>
            </div>
          </div>
        </section>

        {/* PRIMARY / CORE SERVICE CATEGORIES */}
        {categories.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg md:text-2xl font-bold tracking-tight text-foreground">
                <span className="md:hidden">Primary categories</span>
                <span className="hidden md:inline">Core service categories</span>
              </h2>
              <Link
                href="/categories"
                className="inline-flex items-center gap-1 min-h-[44px] text-xs md:text-sm font-medium text-primary hover:underline shrink-0"
              >
                <span>View collections</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <CategoryCarousel categories={categories} />
          </section>
        )}

        {/* FEATURED SERVICES */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg md:text-2xl font-bold tracking-tight text-foreground">
              {featuredHeading}
            </h2>
            <Link
              href="/services"
              className="inline-flex items-center gap-1 min-h-[44px] text-xs md:text-sm font-medium text-primary hover:underline shrink-0"
            >
              <span className="md:hidden">Browse all</span>
              <span className="hidden md:inline">Browse all services</span>
              <ArrowRight className="h-4 w-4 hidden md:inline" aria-hidden="true" />
            </Link>
          </div>

          {featuredServices.length === 0 ? (
            <EmptyStateCard
              icon={<Sparkles className="h-6 w-6" />}
              title="No services published yet"
              description="Check back soon as verified local professionals join Crescent."
            />
          ) : (
            <>
              {/* Mobile 2-card horizontal swipe carousel */}
              <div
                className="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                role="region"
                aria-label="Featured services carousel"
              >
                {featuredServices.map((service) => (
                  <div
                    key={service.id}
                    className="w-[calc(50%-6px)] shrink-0 snap-start"
                  >
                    <StitchHomeServiceCard service={service} />
                  </div>
                ))}
              </div>

              {featuredServices.length > 2 && (
                <div className="flex md:hidden items-center justify-center gap-1.5" aria-hidden="true">
                  <span className="w-4 h-1.5 rounded-full bg-primary" />
                  <span className="w-1.5 h-1.5 rounded-full bg-border" />
                </div>
              )}

              {/* Tablet 2-col / Desktop 4-col grid */}
              <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
                {featuredServices.map((service) => (
                  <StitchHomeServiceCard key={service.id} service={service} />
                ))}
              </div>
            </>
          )}
        </section>

        {/* POPULAR & RECENTLY ADDED */}
        {recentServices.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg md:text-2xl font-bold tracking-tight text-foreground">
                Popular &amp; recently added
              </h2>
              <Link
                href="/services"
                className="inline-flex items-center gap-1 min-h-[44px] text-xs md:text-sm font-medium text-primary hover:underline shrink-0"
              >
                <span>See all</span>
                <ArrowRight className="h-4 w-4 hidden md:inline" aria-hidden="true" />
              </Link>
            </div>

            {/* Mobile 2-card horizontal swipe carousel */}
            <div
              className="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="region"
              aria-label="Popular and recently added services carousel"
            >
              {recentServices.map((service) => (
                <div
                  key={service.id}
                  className="w-[calc(50%-6px)] shrink-0 snap-start"
                >
                  <StitchHomeServiceCard service={service} />
                </div>
              ))}
            </div>

            {recentServices.length > 2 && (
              <div className="flex md:hidden items-center justify-center gap-1.5" aria-hidden="true">
                <span className="w-4 h-1.5 rounded-full bg-primary" />
                <span className="w-1.5 h-1.5 rounded-full bg-border" />
              </div>
            )}

            {/* Tablet 2-col / Desktop 4-col grid */}
            <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {recentServices.map((service) => (
                <StitchHomeServiceCard key={service.id} service={service} />
              ))}
            </div>
          </section>
        )}

        {/* MOBILE TRUST & MARKETPLACE SCALE STRIP (01-home.html) */}
        <section className="md:hidden p-4 rounded-xl bg-muted/50 border border-border grid grid-cols-3 gap-3 text-center">
          <div className="flex flex-col items-center gap-1">
            <span className="font-mono text-sm font-semibold tabular-nums text-primary">
              {totalServices}
            </span>
            <span className="text-[11px] font-medium text-foreground leading-tight">
              Published Services
            </span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="font-mono text-sm font-semibold tabular-nums text-primary">
              {verifiedProvidersCount}
            </span>
            <span className="text-[11px] font-medium text-foreground leading-tight">
              Verified Providers
            </span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="font-mono text-sm font-semibold tabular-nums text-primary">
              {remoteTotal} / {onsiteTotal}
            </span>
            <span className="text-[11px] font-medium text-foreground leading-tight">
              Remote &amp; Onsite
            </span>
          </div>
        </section>

        {/* STITCH-ALIGNED PROVIDER & CUSTOM REQUEST STRIP */}
        <section className="rounded-xl border border-border bg-card p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-sm bg-secondary text-secondary-foreground text-xs font-medium">
              For Customers &amp; Providers
            </span>
            <h2 className="text-lg md:text-xl font-bold text-foreground">
              Have a custom job or want to offer your services?
            </h2>
            <p className="text-xs md:text-sm text-muted-foreground">
              Post a request to get quotes from verified providers, or join Crescent as a provider.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <Button variant="outline" asChild className="h-10 rounded-md">
              <Link href="/offers">Post a Request</Link>
            </Button>
            <Button asChild className="h-10 rounded-md">
              <Link href="/register?role=PROVIDER">Become a Provider</Link>
            </Button>
          </div>
        </section>
      </main>

      <div className="pb-16 md:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
