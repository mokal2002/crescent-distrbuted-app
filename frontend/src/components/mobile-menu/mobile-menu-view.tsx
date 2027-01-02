"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  LogIn,
  LogOut,
  Search,
  Settings,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";
import { toast } from "sonner";
import type { NavUser } from "@/components/navbar";
import {
  getMenuSectionsForRole,
  getRoleDisplayLabel,
} from "./role-menu-config";

export function MobileMenuView({
  user,
  context = "app",
}: {
  user: NavUser | null;
  context?: "app" | "admin";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab");
  const [query, setQuery] = useState("");
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const sections = useMemo(() => getMenuSectionsForRole(user), [user]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections;
    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.description && item.description.toLowerCase().includes(q)) ||
            item.keywords.toLowerCase().includes(q)
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [sections, query]);

  const fallbackHref =
    context === "admin"
      ? "/admin"
      : user
      ? user.role === "ADMIN" || user.role === "SUPER_ADMIN"
        ? "/admin"
        : "/dashboard"
      : "/";

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  }

  async function handleConfirmLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setLogoutOpen(false);
      toast.success("Signed out successfully");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const profileHref =
    user?.role === "ADMIN" || user?.role === "SUPER_ADMIN"
      ? "/admin/account-settings"
      : "/dashboard?tab=profile";

  return (
    <div
      data-testid="mobile-menu-page"
      className="motion-page-enter w-full max-w-2xl mx-auto px-4 pt-4 pb-24 md:py-8 space-y-5"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleBack}
            aria-label="Go back"
            className="h-10 w-10 rounded-full shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
              Menu
            </h1>
            <p className="text-xs text-muted-foreground truncate">
              {user ? `${getRoleDisplayLabel(user.role)} navigation` : "Browse Crescent"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggle />
        </div>
      </div>

      {/* Profile Header */}
      {user ? (
        <section
          aria-label="Account profile"
          className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"
        >
          <div className="flex items-center gap-3.5">
            <Avatar className="h-12 w-12 shrink-0 border border-border/60">
              <AvatarImage src={user.avatarUrl || undefined} alt={user.name} />
              <AvatarFallback className="bg-primary text-primary-foreground text-sm font-bold">
                {user.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold text-foreground truncate">
                  {user.name}
                </p>
                <Badge
                  variant="secondary"
                  data-testid="menu-role-badge"
                  className="text-[10px] font-semibold uppercase tracking-wide shrink-0"
                >
                  {getRoleDisplayLabel(user.role)}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5">
                {user.email}
              </p>
            </div>
          </div>

          <div className="mt-3.5 pt-3 border-t border-border/60 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="min-h-[42px] rounded-xl justify-center gap-2 text-xs font-medium"
            >
              <Link href={profileHref}>
                <UserCheck className="h-4 w-4 text-primary" />
                Profile
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="min-h-[42px] rounded-xl justify-center gap-2 text-xs font-medium"
            >
              <Link href="/dashboard?tab=profile">
                <Settings className="h-4 w-4 text-primary" />
                Account Settings
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Guest account actions"
          className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-3"
        >
          <div>
            <p className="text-base font-bold text-foreground">
              Welcome to Crescent
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sign in to manage bookings, messages, and saved addresses.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" asChild className="min-h-[44px] rounded-xl">
              <Link href="/login">
                <LogIn className="h-4 w-4 mr-1.5" />
                Login
              </Link>
            </Button>
            <Button asChild className="min-h-[44px] rounded-xl">
              <Link href="/register">
                <UserPlus className="h-4 w-4 mr-1.5" />
                Sign Up
              </Link>
            </Button>
          </div>
        </section>
      )}

      {/* Search Input */}
      <div className="relative">
        <Search
          className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search menu pages..."
          aria-label="Search menu pages"
          data-testid="mobile-menu-search"
          className="h-11 pl-10 pr-10 rounded-xl bg-card border-border/80 text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Grouped Menu Sections */}
      <div className="space-y-5">
        {filteredSections.map((section) => (
          <section key={section.id} aria-labelledby={`menu-section-${section.id}`}>
            <h2
              id={`menu-section-${section.id}`}
              className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {section.title}
            </h2>
            <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/60 overflow-hidden shadow-xs">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname, activeTab);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3.5 px-3.5 py-3 min-h-[54px] transition-colors active:scale-[0.99] motion-reduce:active:scale-100 ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary/70 text-primary"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm leading-snug truncate ${
                          active ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {item.label}
                      </p>
                      {item.description && (
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>
                    {active ? (
                      <Badge
                        variant="secondary"
                        className="text-[10px] font-semibold shrink-0"
                      >
                        Current
                      </Badge>
                    ) : (
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        {filteredSections.length === 0 && (
          <div className="rounded-2xl border border-border/80 bg-card px-4 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              No pages match &ldquo;{query}&rdquo;
            </p>
            <p className="text-xs text-muted-foreground">
              Try searching for bookings, profile, services, or notifications.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuery("")}
              className="mt-2 rounded-xl"
            >
              Clear Search
            </Button>
          </div>
        )}
      </div>

      {/* Logout Action with Confirmation */}
      {user && (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => setLogoutOpen(true)}
            data-testid="mobile-menu-logout"
            className="w-full min-h-[48px] rounded-2xl justify-center gap-2 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive font-semibold"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      )}

      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Sign out of Crescent?</DialogTitle>
            <DialogDescription>
              You will be signed out of your {getRoleDisplayLabel(user?.role ?? "CUSTOMER").toLowerCase()} session on this device.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLogoutOpen(false)}
              disabled={signingOut}
              className="min-h-[44px] rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmLogout}
              disabled={signingOut}
              data-testid="confirm-logout-button"
              className="min-h-[44px] rounded-xl"
            >
              {signingOut ? "Signing out..." : "Confirm Sign Out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
