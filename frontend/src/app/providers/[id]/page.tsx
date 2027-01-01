import { notFound } from "next/navigation";
import { CheckCircle2, MapPin, Calendar } from "lucide-react";
import {
  getSsrSelectedLocation,
  getSsrSessionUser,
  ssrApiGet,
  type SsrServiceCardItem,
} from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ServiceCard } from "@/components/service-card";
import { MessageProviderButton } from "@/components/message-provider-button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { isValidIndianPinCode } from "@/lib/pincode";

export const dynamic = "force-dynamic";

export default async function ProviderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id }, sp, selectedLocation] = await Promise.all([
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

  const [user, provRes] = await Promise.all([
    getSsrSessionUser(),
    ssrApiGet<{
      provider: {
        id: string;
        name: string;
        businessName: string | null;
        bio: string | null;
        avatarUrl: string | null;
        city: string | null;
        country: string | null;
        isVerifiedProvider: boolean;
        createdAt: string;
        services: SsrServiceCardItem[];
      };
    }>(`/public/providers/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`),
  ]);
  const provider = provRes.data?.provider ?? null;

  if (!provider) notFound();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />
      <main className="flex-1 public-container py-8 md:py-10 space-y-8">
        <Card>
          <CardContent className="p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center gap-6">
            <Avatar className="h-20 w-20">
              <AvatarImage src={provider.avatarUrl || undefined} />
              <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold">
                {provider.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-bold">
                  {provider.businessName || provider.name}
                </h1>
                {provider.isVerifiedProvider && (
                  <Badge className="bg-[#0A67F2] text-white gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified Provider
                  </Badge>
                )}
                <MessageProviderButton providerId={provider.id} />
              </div>
              <p className="text-muted-foreground max-w-2xl">
                {provider.bio || "Experienced service professional on Crescent."}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                {provider.city && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {provider.city}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Member since {formatDate(provider.createdAt)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Services by {provider.businessName || provider.name}</h2>
            <form method="GET" action={`/providers/${encodeURIComponent(id)}`} className="flex flex-wrap items-center gap-2">
              <Input
                name="pinCode"
                defaultValue={pinCode}
                placeholder="6-digit PIN (e.g. 400001)"
                maxLength={6}
                className="w-48"
              />
              <Button type="submit" size="sm">Check PIN</Button>
            </form>
          </div>
          {!hasLocationSelected && (
            <Card className="border-amber-500/30 bg-amber-500/5 rounded-2xl">
              <CardContent className="p-4 flex items-start gap-2.5 text-sm">
                <MapPin className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-muted-foreground">
                  Remote services are shown everywhere. Enter a 6-digit PIN code above to see this provider&apos;s Onsite services in your area.
                </p>
              </CardContent>
            </Card>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {provider.services.map((service) => (
              <ServiceCard
                key={service.id}
                service={{ ...service, price: Number(service.price) }}
              />
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
