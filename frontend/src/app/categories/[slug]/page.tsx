import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import {
  getSsrSelectedLocation,
  getSsrSessionUser,
  ssrApiGet,
  type SsrServiceCardItem,
} from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ServiceCard } from "@/components/service-card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { isValidIndianPinCode } from "@/lib/pincode";

export const dynamic = "force-dynamic";

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ slug }, sp, selectedLocation] = await Promise.all([
    params,
    searchParams,
    getSsrSelectedLocation(),
  ]);
  const pinCode = sp.pinCode?.trim() || "";
  const location = sp.location?.trim() || "";
  const validPin =
    pinCode && isValidIndianPinCode(pinCode)
      ? pinCode
      : !location && selectedLocation?.pinCode
        ? selectedLocation.pinCode
        : "";
  const rawDelivery = sp.deliveryType?.trim().toUpperCase();
  const deliveryType =
    rawDelivery === "REMOTE" || rawDelivery === "ONSITE" ? rawDelivery : "";
  const hasLocationSelected = Boolean(validPin || location);

  const apiParams = new URLSearchParams();
  if (validPin) apiParams.set("pinCode", validPin);
  if (location) apiParams.set("location", location);
  if (deliveryType) apiParams.set("deliveryType", deliveryType);
  const qs = apiParams.toString();

  const [user, catRes] = await Promise.all([
    getSsrSessionUser(),
    ssrApiGet<{
      category: {
        id: string;
        name: string;
        slug: string;
        description: string | null;
        services: SsrServiceCardItem[];
      };
    }>(`/public/categories/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`),
  ]);
  const category = catRes.data?.category ?? null;

  if (!category) notFound();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />
      <main className="flex-1 public-container py-8 md:py-10 space-y-6">
        <Link
          href="/categories"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All Categories
        </Link>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{category.name}</h1>
            <p className="text-muted-foreground mt-1">
              {category.description || `Explore ${category.services.length} services in ${category.name}`}
            </p>
          </div>
          <form method="GET" action={`/categories/${encodeURIComponent(slug)}`} className="flex flex-wrap items-center gap-2">
            <Input
              name="pinCode"
              defaultValue={pinCode}
              placeholder="6-digit PIN (e.g. 400001)"
              maxLength={6}
              className="w-48"
            />
            <select
              name="deliveryType"
              defaultValue={deliveryType}
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
            >
              <option value="">All Types</option>
              <option value="REMOTE">Remote</option>
              <option value="ONSITE">Onsite</option>
            </select>
            <Button type="submit" size="sm">Apply</Button>
          </form>
        </div>

        {!hasLocationSelected && deliveryType !== "REMOTE" && (
          <Card className="border-amber-500/30 bg-amber-500/5 rounded-2xl">
            <CardContent className="p-4 flex items-start gap-2.5 text-sm">
              <MapPin className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-foreground">
                  Select a PIN code to browse Onsite services in {category.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  Remote services are shown everywhere without a location. Enter a 6-digit Indian PIN code above to include Onsite services.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {category.services.length === 0 ? (
          <EmptyStateCard
            icon={<MapPin className="h-6 w-6" />}
            title="No matching services found"
            description={
              !hasLocationSelected
                ? "Enter a 6-digit Indian PIN code to see Onsite services in this category."
                : "Try another PIN code or switch to Remote services."
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {category.services.map((service) => (
              <ServiceCard
                key={service.id}
                service={{ ...service, price: Number(service.price) }}
              />
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
