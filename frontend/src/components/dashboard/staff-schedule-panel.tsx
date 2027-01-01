"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, CheckCircle2, MapPin, Globe, CalendarCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";

interface ScheduleBooking {
  id: string;
  bookingNumber: string;
  status: string;
  deliveryType?: "REMOTE" | "ONSITE";
  startDate: string;
  timeSlot: string | null;
  serviceAddress?: string | null;
  servicePinCode?: string | null;
  service?: { title: string };
  customer?: { name: string };
}

type DayHours = Array<{ start: string; end: string }>;

const DAYS: Array<{ key: string; label: string }> = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

export function StaffSchedulePanel() {
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ScheduleBooking[]>([]);
  const [workingHours, setWorkingHours] = useState<Record<string, DayHours> | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [bRes, meRes] = await Promise.all([
          fetch("/api/bookings?role=staff"),
          fetch("/api/staff/me"),
        ]);
        if (!active) return;
        if (bRes.ok) {
          const bData = await bRes.json();
          setBookings(Array.isArray(bData.bookings) ? bData.bookings : []);
        }
        if (meRes.ok) {
          const meData = await meRes.json();
          setWorkingHours(meData.member?.workingHours ?? null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    );
  }

  const todayStr = new Date().toISOString().split("T")[0];
  const todaysJobs = bookings.filter(
    (b) => b.startDate.startsWith(todayStr) && b.status !== "CANCELLED" && b.status !== "COMPLETED"
  );
  const upcomingJobs = bookings.filter(
    (b) => !b.startDate.startsWith(todayStr) && (b.status === "CONFIRMED" || b.status === "IN_PROGRESS" || b.status === "PENDING")
  );
  const completedJobs = bookings.filter((b) => b.status === "COMPLETED");

  const renderJobRow = (b: ScheduleBooking) => (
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
        <p className="font-semibold text-sm">{b.service?.title || "Assigned Service"}</p>
        <p className="text-xs text-muted-foreground">
          {b.customer?.name || "Customer"} · {formatDate(b.startDate)}
          {b.timeSlot ? ` · ${b.timeSlot}` : ""}
        </p>
        {b.deliveryType !== "REMOTE" && (b.serviceAddress || b.servicePinCode) && (
          <p className="text-xs text-muted-foreground">
            {b.serviceAddress ? `${b.serviceAddress}` : ""}
            {b.servicePinCode ? ` · PIN ${b.servicePinCode}` : ""}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Today's Jobs */}
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-primary" />
                Today&apos;s Jobs ({todaysJobs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {todaysJobs.length === 0 ? (
                <EmptyStateCard
                  icon={<CalendarCheck className="h-5 w-5" />}
                  title="No jobs scheduled for today"
                  description="Accepted assignments for today will appear here."
                />
              ) : (
                todaysJobs.map(renderJobRow)
              )}
            </CardContent>
          </Card>

          {/* Upcoming Assignments */}
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" />
                Upcoming Assignments ({upcomingJobs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {upcomingJobs.length === 0 ? (
                <EmptyStateCard
                  icon={<CalendarDays className="h-5 w-5" />}
                  title="No upcoming assignments"
                  description="Future scheduled jobs assigned to you will appear here."
                />
              ) : (
                upcomingJobs.map(renderJobRow)
              )}
            </CardContent>
          </Card>

          {/* Completed Jobs */}
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Completed Assignments ({completedJobs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {completedJobs.length === 0 ? (
                <p className="text-xs text-muted-foreground">No completed assignments yet.</p>
              ) : (
                completedJobs.slice(0, 10).map(renderJobRow)
              )}
            </CardContent>
          </Card>
        </div>

        {/* Weekly Availability */}
        <Card className="rounded-2xl border-border/80 shadow-xs h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Weekly Schedule
            </CardTitle>
            <CardDescription className="text-xs">
              Configured working hours with your provider
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {DAYS.map((day) => {
              const slots = workingHours?.[day.key] ?? [];
              return (
                <div
                  key={day.key}
                  className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-xs"
                >
                  <span className="font-medium">{day.label}</span>
                  {slots.length > 0 ? (
                    <span className="font-mono text-muted-foreground">
                      {slots.map((s) => `${s.start}–${s.end}`).join(", ")}
                    </span>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Off
                    </Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
