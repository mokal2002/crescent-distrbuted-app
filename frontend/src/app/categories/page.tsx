import Link from "next/link";
import { Laptop, Wrench } from "lucide-react";
import { getSsrSessionUser, ssrApiGet } from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { Footer } from "@/components/footer";
import { CategoryCard } from "@/components/cards/category-card";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const [user, catRes, remoteRes] = await Promise.all([
    getSsrSessionUser(),
    ssrApiGet<{
      categories: Array<{
        id: string;
        name: string;
        slug: string;
        description: string | null;
        _count?: { services: number };
      }>;
    }>("/categories"),
    ssrApiGet<{ pagination?: { total?: number } }>("/services?limit=1&deliveryType=REMOTE"),
  ]);
  const categories = catRes.data?.categories ?? [];
  const totalServices = categories.reduce((sum, c) => sum + (c._count?.services ?? 0), 0);
  const remoteTotal = remoteRes.data?.pagination?.total ?? 0;
  const onsiteTotal = Math.max(0, totalServices - remoteTotal);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar user={user} totalServices={totalServices} />
      <main className="flex-1 public-container py-6 md:py-8 lg:py-10 space-y-6 md:space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Service categories</h1>
            <p className="text-sm text-muted-foreground font-mono tabular-nums">
              {totalServices} published services ({remoteTotal} Remote · {onsiteTotal} Onsite)
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 shrink-0">
            <Link
              href="/services"
              className="min-h-[40px] px-4 rounded-full bg-primary text-primary-foreground text-xs font-medium inline-flex items-center shrink-0"
            >
              All ({totalServices})
            </Link>
            <Link
              href="/services?deliveryType=REMOTE"
              className="min-h-[40px] px-4 rounded-full bg-card border border-border text-muted-foreground hover:text-foreground text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
            >
              <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
              Remote ({remoteTotal})
            </Link>
            <Link
              href="/services?deliveryType=ONSITE"
              className="min-h-[40px] px-4 rounded-full bg-card border border-border text-muted-foreground hover:text-foreground text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              Onsite ({onsiteTotal})
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          {categories.map((cat) => (
            <CategoryCard
              key={cat.id}
              name={cat.name}
              slug={cat.slug}
              description={cat.description}
              serviceCount={cat._count?.services ?? 0}
            />
          ))}
        </div>
      </main>
      <div className="pb-16 md:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
