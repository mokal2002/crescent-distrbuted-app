import type { Metadata } from "next";
import { Suspense } from "react";
import { getSsrSessionUser } from "@/lib/ssr-api";
import { Navbar } from "@/components/navbar";
import { MobileMenuView } from "@/components/mobile-menu/mobile-menu-view";

export const metadata: Metadata = {
  title: "Menu",
};

export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const user = await getSsrSessionUser();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />
      <main className="flex-1 bg-background">
        <Suspense fallback={<div className="px-4 py-8 text-sm text-muted-foreground">Loading menu...</div>}>
          <MobileMenuView user={user} context="app" />
        </Suspense>
      </main>
    </div>
  );
}
