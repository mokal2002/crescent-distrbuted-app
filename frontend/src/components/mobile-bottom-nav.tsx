"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bell,
  Briefcase,
  CalendarCheck,
  Clock,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  Menu,
  Search,
  Users,
} from "lucide-react";
import type { NavUser } from "./navbar";

interface BottomNavTab {
  key: string;
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  match?: (pathname: string, tab: string | null) => boolean;
  isMenu?: boolean;
}

function getRoleTabs(user: NavUser | null): BottomNavTab[] {
  if (!user) {
    return [
      { key: "home", label: "Home", href: "/", icon: Home, match: (p) => p === "/" },
      {
        key: "categories",
        label: "Categories",
        href: "/categories",
        icon: LayoutGrid,
        match: (p) => p.startsWith("/categories"),
      },
      {
        key: "search",
        label: "Search",
        href: "/services",
        icon: Search,
        match: (p) => p.startsWith("/services"),
      },
      {
        key: "login",
        label: "Login",
        href: "/login",
        icon: LogIn,
        match: (p) => p === "/login" || p === "/register",
      },
      { key: "menu", label: "Menu", icon: Menu, isMenu: true },
    ];
  }

  if (user.role === "PROVIDER") {
    return [
      {
        key: "overview",
        label: "Overview",
        href: "/dashboard?tab=overview",
        icon: LayoutDashboard,
        match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
      },
      {
        key: "bookings",
        label: "Bookings",
        href: "/dashboard?tab=bookings",
        icon: CalendarCheck,
        match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
      },
      {
        key: "services",
        label: "Services",
        href: "/dashboard?tab=services",
        icon: Briefcase,
        match: (p, t) => p.startsWith("/dashboard") && t === "services",
      },
      {
        key: "staff",
        label: "Staff",
        href: "/dashboard?tab=staff",
        icon: Users,
        match: (p, t) => p.startsWith("/dashboard") && t === "staff",
      },
      { key: "menu", label: "Menu", icon: Menu, isMenu: true },
    ];
  }

  if (user.role === "STAFF") {
    return [
      {
        key: "overview",
        label: "Overview",
        href: "/dashboard?tab=overview",
        icon: LayoutDashboard,
        match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
      },
      {
        key: "jobs",
        label: "Jobs",
        href: "/dashboard?tab=bookings",
        icon: CalendarCheck,
        match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
      },
      {
        key: "schedule",
        label: "Schedule",
        href: "/dashboard?tab=schedule",
        icon: Clock,
        match: (p, t) => p.startsWith("/dashboard") && t === "schedule",
      },
      {
        key: "alerts",
        label: "Alerts",
        href: "/dashboard?tab=notifications",
        icon: Bell,
        match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
      },
      { key: "menu", label: "Menu", icon: Menu, isMenu: true },
    ];
  }

  // CUSTOMER (or ADMIN/SUPER_ADMIN browsing public pages)
  return [
    { key: "home", label: "Home", href: "/", icon: Home, match: (p) => p === "/" },
    {
      key: "search",
      label: "Search",
      href: "/services",
      icon: Search,
      match: (p) => p.startsWith("/services") || p.startsWith("/categories"),
    },
    {
      key: "bookings",
      label: "Bookings",
      href: "/dashboard?tab=bookings",
      icon: CalendarCheck,
      match: (p, t) => p.startsWith("/dashboard") && (!t || t === "bookings"),
    },
    {
      key: "alerts",
      label: "Alerts",
      href: "/dashboard?tab=notifications",
      icon: Bell,
      match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
    },
    { key: "menu", label: "Menu", icon: Menu, isMenu: true },
  ];
}

export function MobileBottomNav({
  user = null,
  onOpenMenu,
}: {
  user?: NavUser | null;
  onOpenMenu?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab");
  const tabs = getRoleTabs(user);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]">
        {tabs.map((item) => {
          const Icon = item.icon;
          if (item.isMenu) {
            return (
              <button
                key={item.key}
                type="button"
                onClick={onOpenMenu}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          }

          const active = item.match ? item.match(pathname, activeTab) : false;
          return (
            <Link
              key={item.key}
              href={item.href || "/"}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                active
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
