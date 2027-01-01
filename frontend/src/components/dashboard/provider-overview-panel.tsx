"use client";

import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  Briefcase,
  Users,
  MapPin,
  Globe,
  ArrowRight,
  Bell,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { StatCard } from "@/components/cards/stat-card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";

interface OverviewBooking {
  id: string;
  bookingNumber: string;
  status: string;
  deliveryType?: "REMOTE" | "ONSITE";
  startDate: string;
  timeSlot: string | null;
  totalPrice: string | number;
  servicePinCode?: string | null;
  service?: { title: string };
  customer?: { name: string };
  staff?: { name: string } | null;
}

interface OverviewNotification {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

interface EntitlementSummary {
  planName: string | null;
  isVerifiedProvider: boolean;
  usedServices: number;
  maxServices: number | null;
}

export function ProviderOverviewPanel({
  user,
  onNavigateTab,
}: {
  user: {
    id: string;
    name: string;
    businessName: string | null;
    servicePinCodes?: string[];
  };
  onNavigateTab: (tab: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<OverviewBooking[]>([]);
  const [publishedCount, setPublishedCount] = useState(0);
  const [staffCount, setStaffCount] = useState(0);
  const [notifications, setNotifications] = useState<OverviewNotification[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);

  useEffect(() => {
    let active = true;
    async function loadOverview() {
      setLoading(true);
      try {
        const [bRes, sRes, stRes, eRes, nRes] = await Promise.all([
          fetch("/api/bookings?role=provider"),
          fetch(`/api/services?providerId=${encodeURIComponent(user.id)}&limit=1`),
          fetch("/api/staff"),
          fetch("/api/provider/entitlements"),
          fetch("/api/notifications"),
        ]);

        if (!active) return;

        if (bRes.ok) {
          const bData = await bRes.json();
          setBookings(Array.isArray(bData.bookings) ? bData.bookings : []);
        }
        if (sRes.ok) {
          const sData = await sRes.json();
          setPublishedCount(sData.pagination?.total ?? (Array.isArray(sData.services) ? sData.services.length : 0));
        }
        if (stRes.ok) {
          const stData = await stRes.json();
          const list = Array.isArray(stData.staff) ? stData.staff : [];
          setStaffCount(list.filter((m: { isActive?: boolean }) => m.isActive !== false).length);
        }
        if (eRes.ok) {
          const eData = await eRes.json();
          setEntitlements(eData.entitlements ?? null);
        }
        if (nRes.ok) {
          const nData = await nRes.json();
          setNotifications(Array.isArray(nData.notifications) ? nData.notifications.slice(0, 4) : []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadOverview();
    return () => {
      active = false;
    };
  }, [user.id]);

  const pendingCount = bookings.filter((b) => b.status === "PENDING").length;
  const activeCount = bookings.filter((b) => b.status === "CONFIRMED" || b.status === "IN_PROGRESS").length;
  const completedCount = bookings.filter((b) => b.status === "COMPLETED").length;
  const upcomingBookings = bookings
    .filter((b) => b.status === "PENDING" || b.status === "CONFIRMED" || b.status === "IN_PROGRESS")
    .slice(0, 5);
  const pinCount = user.servicePinCodes?.length ?? 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Provider Identity & Entitlement Summary */}
      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight">
                {user.businessName || user.name}
              </h2>
              {entitlements?.isVerifiedProvider ? (
                <Badge variant="secondary" className="gap-1 text-xs">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Verified Provider
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs">
                  Verification Pending
                </Badge>
              )}
              {entitlements?.planName && (
                <Badge variant="outline" className="text-xs">
                  {entitlements.planName}
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {publishedCount} published {publishedCount === 1 ? "service" : "services"}
              {entitlements?.maxServices ? ` (limit ${entitlements.usedServices}/${entitlements.maxServices})` : ""}
              {" · "}
              {staffCount} active staff
              {" · "}
              <span className="font-mono">{pinCount}</span> PIN {pinCount === 1 ? "code" : "codes"} covered
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onNavigateTab("bookings")} className="min-h-10 gap-1.5">
              Review Bookings
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => onNavigateTab("services")} className="min-h-10">
              Manage Services
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Pending Requests"
          value={pendingCount}
          icon={<Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
        />
        <StatCard
          label="Confirmed & Ongoing"
          value={activeCount}
          icon={<CalendarCheck className="h-4 w-4 text-primary" />}
        />
        <StatCard
          label="Completed"
          value={completedCount}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
        />
        <StatCard
          label="Active Staff"
          value={staffCount}
          icon={<Users className="h-4 w-4 text-primary" />}
        />
      </div>

      {/* Upcoming Schedule + Recent Activity & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-2xl border-border/80 shadow-xs">
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Upcoming Schedule</CardTitle>
              <CardDescription className="text-xs">
                Pending confirmations and active assignments
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigateTab("bookings")} className="text-xs gap-1">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingBookings.length === 0 ? (
              <EmptyStateCard
                icon={<CalendarCheck className="h-5 w-5" />}
                title="No upcoming bookings yet"
                description="New customer booking requests will appear here for confirmation and staff assignment."
              />
            ) : (
              upcomingBookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-border/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-muted-foreground">{b.bookingNumber}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        {b.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] gap-1">
                        {b.deliveryType === "REMOTE" ? (
                          <Globe className="h-2.5 w-2.5" />
                        ) : (
                          <MapPin className="h-2.5 w-2.5" />
                        )}
                        {b.deliveryType || "ONSITE"}
                      </Badge>
                    </div>
                    <p className="font-semibold text-sm truncate">{b.service?.title || "Service Booking"}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.customer?.name || "Customer"} · {formatDate(b.startDate)}
                      {b.timeSlot ? ` · ${b.timeSlot}` : ""}
                      {b.servicePinCode ? ` · PIN ${b.servicePinCode}` : ""}
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <span className="font-bold text-sm tabular-nums">{formatCurrency(b.totalPrice)}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {b.staff?.name ? `Staff: ${b.staff.name}` : "Unassigned"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("services")}>
                <Briefcase className="h-4 w-4 text-primary" /> Services &amp; Skills
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("staff")}>
                <Users className="h-4 w-4 text-primary" /> Staff &amp; Offers
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("availability")}>
                <Clock className="h-4 w-4 text-primary" /> Hours &amp; Travel
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("service-areas")}>
                <MapPin className="h-4 w-4 text-primary" /> Service Areas ({pinCount})
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("wallet")}>
                <Wallet className="h-4 w-4 text-primary" /> Wallet &amp; Payouts
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                Recent Activity
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => onNavigateTab("notifications")} className="text-xs">
                All
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-xs text-muted-foreground">No recent notifications.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="rounded-lg border border-border/60 p-2.5 text-xs space-y-0.5">
                    <p className="font-medium text-foreground">{n.title}</p>
                    <p className="text-muted-foreground line-clamp-2">{n.body}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
