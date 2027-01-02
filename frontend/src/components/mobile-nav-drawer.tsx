"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  Briefcase,
  Calendar,
  CalendarCheck,
  Clock,
  FileText,
  Heart,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BrandLogo } from "@/components/brand-logo";
import { toast } from "sonner";
import type { NavUser } from "./navbar";

interface DrawerLink {
  label: string;
  href: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string, tab: string | null) => boolean;
}

const PUBLIC_DISCOVERY_LINKS: DrawerLink[] = [
  {
    label: "Home",
    href: "/",
    keywords: "home landing start",
    icon: Home,
    match: (p) => p === "/",
  },
  {
    label: "Categories",
    href: "/categories",
    keywords: "categories browse it electrical",
    icon: LayoutGrid,
    match: (p) => p.startsWith("/categories"),
  },
  {
    label: "Services",
    href: "/services",
    keywords: "services search remote onsite",
    icon: Search,
    match: (p) => p.startsWith("/services"),
  },
  {
    label: "Verified Providers",
    href: "/providers",
    keywords: "providers professionals companies",
    icon: Store,
    match: (p) => p.startsWith("/providers"),
  },
  {
    label: "Service Offers",
    href: "/offers",
    keywords: "offers quotes custom",
    icon: Sparkles,
    match: (p) => p.startsWith("/offers"),
  },
];

const PUBLIC_INFO_LINKS: DrawerLink[] = [
  {
    label: "About Us",
    href: "/about",
    keywords: "about company crescent",
    icon: Info,
    match: (p) => p === "/about",
  },
  {
    label: "Help & FAQ",
    href: "/faq",
    keywords: "faq help support questions",
    icon: HelpCircle,
    match: (p) => p === "/faq",
  },
  {
    label: "Contact Support",
    href: "/contact",
    keywords: "contact support email",
    icon: Mail,
    match: (p) => p === "/contact",
  },
  {
    label: "Terms & Conditions",
    href: "/terms",
    keywords: "terms legal conditions",
    icon: FileText,
    match: (p) => p === "/terms",
  },
  {
    label: "Privacy Policy",
    href: "/privacy",
    keywords: "privacy policy data",
    icon: Shield,
    match: (p) => p === "/privacy",
  },
];

function getRoleLinks(user: NavUser | null): DrawerLink[] {
  if (!user) return [];

  if (user.role === "CUSTOMER") {
    return [
      {
        label: "My Bookings",
        href: "/dashboard?tab=bookings",
        keywords: "bookings orders appointments",
        icon: CalendarCheck,
        match: (p, t) => p.startsWith("/dashboard") && (!t || t === "bookings"),
      },
      {
        label: "Messages",
        href: "/dashboard?tab=messages",
        keywords: "messages chat inbox",
        icon: MessageSquare,
        match: (p, t) => p.startsWith("/dashboard") && t === "messages",
      },
      {
        label: "Notifications",
        href: "/dashboard?tab=notifications",
        keywords: "notifications alerts updates",
        icon: Bell,
        match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
      },
      {
        label: "Favorites",
        href: "/dashboard?tab=favorites",
        keywords: "favorites saved services",
        icon: Heart,
        match: (p, t) => p.startsWith("/dashboard") && t === "favorites",
      },
      {
        label: "Profile & Saved Addresses",
        href: "/dashboard?tab=profile",
        keywords: "profile settings saved addresses account",
        icon: Settings,
        match: (p, t) => p.startsWith("/dashboard") && t === "profile",
      },
    ];
  }

  if (user.role === "PROVIDER") {
    return [
      {
        label: "Provider Overview",
        href: "/dashboard?tab=overview",
        keywords: "overview dashboard kpi",
        icon: LayoutDashboard,
        match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
      },
      {
        label: "Bookings",
        href: "/dashboard?tab=bookings",
        keywords: "bookings jobs requests confirm",
        icon: CalendarCheck,
        match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
      },
      {
        label: "My Services",
        href: "/dashboard?tab=services",
        keywords: "services listings remote onsite",
        icon: Briefcase,
        match: (p, t) => p.startsWith("/dashboard") && t === "services",
      },
      {
        label: "Staff Management",
        href: "/dashboard?tab=staff",
        keywords: "staff technicians freelancers skills",
        icon: Users,
        match: (p, t) => p.startsWith("/dashboard") && t === "staff",
      },
      {
        label: "Scheduling Calendar",
        href: "/dashboard?tab=calendar",
        keywords: "calendar schedule",
        icon: Calendar,
        match: (p, t) => p.startsWith("/dashboard") && t === "calendar",
      },
      {
        label: "Availability & Hours",
        href: "/dashboard?tab=availability",
        keywords: "availability hours holidays",
        icon: Clock,
        match: (p, t) => p.startsWith("/dashboard") && t === "availability",
      },
      {
        label: "Service Areas (PINs)",
        href: "/dashboard?tab=service-areas",
        keywords: "service areas pin codes coverage",
        icon: MapPin,
        match: (p, t) => p.startsWith("/dashboard") && t === "service-areas",
      },
      {
        label: "Wallet & Payouts",
        href: "/dashboard?tab=wallet",
        keywords: "wallet payouts earnings bank",
        icon: Wallet,
        match: (p, t) => p.startsWith("/dashboard") && t === "wallet",
      },
      {
        label: "Messages",
        href: "/dashboard?tab=messages",
        keywords: "messages chat customers",
        icon: MessageSquare,
        match: (p, t) => p.startsWith("/dashboard") && t === "messages",
      },
      {
        label: "Notifications",
        href: "/dashboard?tab=notifications",
        keywords: "notifications alerts",
        icon: Bell,
        match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
      },
      {
        label: "Profile & Settings",
        href: "/dashboard?tab=profile",
        keywords: "profile settings account",
        icon: Settings,
        match: (p, t) => p.startsWith("/dashboard") && t === "profile",
      },
    ];
  }

  if (user.role === "STAFF") {
    return [
      {
        label: "Staff Overview",
        href: "/dashboard?tab=overview",
        keywords: "overview dashboard",
        icon: LayoutDashboard,
        match: (p, t) => p.startsWith("/dashboard") && (!t || t === "overview"),
      },
      {
        label: "Assigned Jobs & Offers",
        href: "/dashboard?tab=bookings",
        keywords: "jobs bookings offers accept reject",
        icon: CalendarCheck,
        match: (p, t) => p.startsWith("/dashboard") && t === "bookings",
      },
      {
        label: "My Schedule",
        href: "/dashboard?tab=schedule",
        keywords: "schedule hours leave",
        icon: Clock,
        match: (p, t) => p.startsWith("/dashboard") && t === "schedule",
      },
      {
        label: "Notifications",
        href: "/dashboard?tab=notifications",
        keywords: "notifications alerts",
        icon: Bell,
        match: (p, t) => p.startsWith("/dashboard") && t === "notifications",
      },
      {
        label: "Messages",
        href: "/dashboard?tab=messages",
        keywords: "messages chat",
        icon: MessageSquare,
        match: (p, t) => p.startsWith("/dashboard") && t === "messages",
      },
      {
        label: "Profile & Skills",
        href: "/dashboard?tab=profile",
        keywords: "profile skills settings",
        icon: Settings,
        match: (p, t) => p.startsWith("/dashboard") && t === "profile",
      },
    ];
  }

  return [
    {
      label: user.role === "SUPER_ADMIN" ? "Super Admin Console" : "Admin Console",
      href: "/admin",
      keywords: "admin super admin console panel",
      icon: ShieldCheck,
      match: (p) => p.startsWith("/admin"),
    },
    {
      label: "Profile & Settings",
      href: "/dashboard?tab=profile",
      keywords: "profile settings account",
      icon: Settings,
      match: (p, t) => p.startsWith("/dashboard") && t === "profile",
    },
  ];
}

export function MobileNavDrawer({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: NavUser | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab");
  const [menuQuery, setMenuQuery] = useState("");

  const roleLinks = useMemo(() => getRoleLinks(user), [user]);

  const filterList = (list: DrawerLink[]) => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  };

  const filteredRole = filterList(roleLinks);
  const filteredDiscovery = filterList(PUBLIC_DISCOVERY_LINKS);
  const filteredInfo = filterList(PUBLIC_INFO_LINKS);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onOpenChange(false);
    toast.success("Signed out successfully");
    router.push("/");
    router.refresh();
  }

  const renderGroup = (title: string, items: DrawerLink[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        {items.map((item) => {
          const active = item.match(pathname, activeTab);
          const Icon = item.icon;
          return (
            <Link
              key={item.href + item.label}
              href={item.href}
              onClick={() => onOpenChange(false)}
              className={`min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[88vw] max-w-80 p-0 flex flex-col"
        aria-label="Mobile navigation menu"
      >
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="text-left">
              <BrandLogo />
            </SheetTitle>
            {user && (
              <Badge variant="secondary" className="text-[10px] font-semibold">
                {user.role.replace("_", " ")}
              </Badge>
            )}
          </div>

          {user && (
            <div className="rounded-xl bg-muted/50 px-3 py-2 text-xs">
              <p className="font-semibold truncate text-foreground">{user.name}</p>
              <p className="text-muted-foreground truncate">{user.email}</p>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search menu..."
              aria-label="Search navigation menu"
              data-testid="mobile-drawer-search"
              className="pl-9 h-10 rounded-xl bg-muted/40"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {renderGroup("Account & Workspace", filteredRole)}
          {renderGroup("Explore", filteredDiscovery)}
          {renderGroup("Information", filteredInfo)}

          {filteredRole.length === 0 &&
            filteredDiscovery.length === 0 &&
            filteredInfo.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-8">
                No menu items match &ldquo;{menuQuery}&rdquo;.
              </p>
            )}
        </div>

        <div className="p-3 border-t border-border pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {user ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleLogout}
              className="w-full min-h-[44px] justify-center gap-2 text-destructive border-destructive/30 hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" asChild onClick={() => onOpenChange(false)} className="min-h-[44px]">
                <Link href="/login">
                  <LogIn className="h-4 w-4 mr-1.5" />
                  Login
                </Link>
              </Button>
              <Button asChild onClick={() => onOpenChange(false)} className="min-h-[44px]">
                <Link href="/register">
                  <UserPlus className="h-4 w-4 mr-1.5" />
                  Sign Up
                </Link>
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
