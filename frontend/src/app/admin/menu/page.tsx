import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSsrSessionUser } from "@/lib/ssr-api";
import { MobileMenuView } from "@/components/mobile-menu/mobile-menu-view";

export const metadata: Metadata = {
  title: "Admin Menu",
};

export const dynamic = "force-dynamic";

export default async function AdminMenuPage() {
  const user = await getSsrSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  return (
    <Suspense fallback={<div className="px-4 py-8 text-sm text-muted-foreground">Loading menu...</div>}>
      <MobileMenuView user={user} context="admin" />
    </Suspense>
  );
}
