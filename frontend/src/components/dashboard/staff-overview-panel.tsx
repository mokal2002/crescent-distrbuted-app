"use client";

import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  Bell,
  Briefcase,
  CalendarDays,
  UserCheck,
  ArrowRight,
  MapPin,
  Globe,
  Award,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/cards/stat-card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";

interface StaffMeInfo {
  id: string;
  name: string;
  role: string | null;
  staffType: "REGULAR" | "FREELANCER";
  provider: { id: string; name: string; businessName: string | null; city: string | null };
  approvedSkills: { id: string; name: string }[];
}

interface StaffBookingSummary {
  id: string;
  bookingNumber: string;
  status: string;
  deliveryType?: "REMOTE" | "ONSITE";
  startDate: string;
  timeSlot: string | null;
  totalPrice: string | number;
  serviceAddress?: string | null;
  servicePinCode?: string | null;
  service?: { title: string };
  customer?: { name: string };
}

interface StaffOfferSummary {
  id: string;
  status: string;
  expiresAt: string;
  booking: {
    id: string;
    bookingNumber: string;
    deliveryType?: "REMOTE" | "ONSITE";
    startDate: string;
    timeSlot: string | null;
    servicePinCode?: string | null;
    service: { title: string };
    customer: { name: string };
  };
}

interface StaffNotification {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export function StaffOverviewPanel({
  userName,
  onNavigateTab,
}: {
  userName: string;
  onNavigateTab: (tab: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<StaffMeInfo | null>(null);
  const [bookings, setBookings] = useState<StaffBookingSummary[]>([]);
  const [offers, setOffers] = useState<StaffOfferSummary[]>([]);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);

  useEffect(() => {
    let active = true;
    async function loadStaffOverview() {
      setLoading(true);
      try {
        const [meRes, bRes, oRes, nRes] = await Promise.all([
          fetch("/api/staff/me"),
          fetch("/api/bookings?role=staff"),
          fetch("/api/staff/offers"),
          fetch("/api/notifications"),
        ]);
        if (!active) return;

        if (meRes.ok) {
          const meData = await meRes.json();
          setMember(meData.member ?? null);
        }
        if (bRes.ok) {
          const bData = await bRes.json();
          setBookings(Array.isArray(bData.bookings) ? bData.bookings : []);
        }
        if (oRes.ok) {
          const oData = await oRes.json();
          setOffers(Array.isArray(oData.offers) ? oData.offers : []);
        }
        if (nRes.ok) {
          const nData = await nRes.json();
          setNotifications(Array.isArray(nData.notifications) ? nData.notifications.slice(0, 4) : []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadStaffOverview();
    return () => {
      active = false;
    };
  }, []);

  const todayStr = new Date().toISOString().split("T")[0];
  const todayAssignments = bookings.filter(
    (b) => b.startDate.startsWith(todayStr) && b.status !== "CANCELLED" && b.status !== "COMPLETED"
  );
  const pendingOffers = offers.filter((o) => o.status === "PENDING");
  const upcomingJobs = bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "IN_PROGRESS" || b.status === "PENDING"
  );
  const completedJobs = bookings.filter((b) => b.status === "COMPLETED");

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
      {/* Staff Profile & Provider Affiliation */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight">{member?.name || userName}</h2>
              {member?.staffType && (
                <Badge variant="secondary" className="text-xs">
                  {member.staffType}
                </Badge>
              )}
              {member?.role && (
                <Badge variant="outline" className="text-xs">
                  {member.role}
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {member?.provider
                ? `Provider: ${member.provider.businessName || member.provider.name}`
                : "Assigned Staff Workspace"}
              {member?.approvedSkills?.length
                ? ` · ${member.approvedSkills.length} approved ${member.approvedSkills.length === 1 ? "skill" : "skills"}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onNavigateTab("bookings")} className="min-h-10 gap-1.5">
              Job Offers &amp; Assignments
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => onNavigateTab("schedule")} className="min-h-10">
              My Schedule
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Today's Assignments"
          value={todayAssignments.length}
          icon={<CalendarCheck className="h-4 w-4 text-primary" />}
        />
        <StatCard
          label="Pending Offers"
          value={pendingOffers.length}
          icon={<Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
        />
        <StatCard
          label="Upcoming Jobs"
          value={upcomingJobs.length}
          icon={<Briefcase className="h-4 w-4 text-primary" />}
        />
        <StatCard
          label="Completed Jobs"
          value={completedJobs.length}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
        />
      </div>

      {/* Pending Offers / Active Assignments + Notifications & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-2xl border-border/80 shadow-xs">
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">
                {pendingOffers.length > 0 ? "Pending Job Offers" : "Upcoming Assignments"}
              </CardTitle>
              <CardDescription className="text-xs">
                {pendingOffers.length > 0
                  ? "Respond promptly to new job offers from your provider"
                  : "Your authorized service appointments"}
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigateTab("bookings")} className="text-xs gap-1">
              Open All <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingOffers.length > 0 ? (
              pendingOffers.slice(0, 4).map((o) => (
                <div
                  key={o.id}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-muted-foreground">{o.booking.bookingNumber}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        PENDING OFFER
                      </Badge>
                      <Badge variant="outline" className="text-[10px] gap-1">
                        {o.booking.deliveryType === "REMOTE" ? (
                          <Globe className="h-2.5 w-2.5" />
                        ) : (
                          <MapPin className="h-2.5 w-2.5" />
                        )}
                        {o.booking.deliveryType || "ONSITE"}
                      </Badge>
                    </div>
                    <p className="font-semibold text-sm truncate">{o.booking.service.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.booking.customer.name} · {formatDate(o.booking.startDate)}
                      {o.booking.timeSlot ? ` · ${o.booking.timeSlot}` : ""}
                      {o.booking.servicePinCode ? ` · PIN ${o.booking.servicePinCode}` : ""}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => onNavigateTab("bookings")} className="min-h-10 shrink-0">
                    Respond
                  </Button>
                </div>
              ))
            ) : upcomingJobs.length === 0 ? (
              <EmptyStateCard
                icon={<UserCheck className="h-5 w-5" />}
                title="No active assignments yet"
                description="When your provider assigns you a job or dispatches an offer, it will appear here."
              />
            ) : (
              upcomingJobs.slice(0, 5).map((b) => (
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
                    <p className="font-semibold text-sm truncate">{b.service?.title || "Assigned Service"}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.customer?.name || "Customer"} · {formatDate(b.startDate)}
                      {b.timeSlot ? ` · ${b.timeSlot}` : ""}
                      {b.servicePinCode ? ` · PIN ${b.servicePinCode}` : ""}
                    </p>
                  </div>
                  <span className="font-bold text-sm tabular-nums shrink-0">{formatCurrency(b.totalPrice)}</span>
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
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("bookings")}>
                <Briefcase className="h-4 w-4 text-primary" /> Offers &amp; Jobs
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("schedule")}>
                <CalendarDays className="h-4 w-4 text-primary" /> My Schedule
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("notifications")}>
                <Bell className="h-4 w-4 text-primary" /> Notifications
              </Button>
              <Button variant="outline" size="sm" className="justify-start gap-2 min-h-10" onClick={() => onNavigateTab("profile")}>
                <Award className="h-4 w-4 text-primary" /> Skills &amp; Profile
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                Recent Notifications
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => onNavigateTab("notifications")} className="text-xs">
                All
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-xs text-muted-foreground">No recent assignment notifications.</p>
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
