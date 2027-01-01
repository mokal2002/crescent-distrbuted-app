"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Briefcase,
  Calendar,
  DollarSign,
  Percent,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Wallet,
  RotateCcw,
  ArrowRight,
  UserPlus,
  Activity,
  KeyRound,
  Settings,
  Database,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatCard } from "@/components/cards/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";

interface OverviewData {
  metrics: {
    totalUsers: number;
    totalCustomers: number;
    totalProviders: number;
    activeProviders: number;
    pendingVerifications: number;
    totalServices: number;
    pendingServices: number;
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    pendingBookings: number;
    newRegistrations: number;
    pendingPayouts: number;
    pendingRefunds: number;
    grossRevenue: number;
    providerEarnings: number;
    platformCommissions: number;
  };
  users: {
    id: string;
    name: string;
    email: string;
    role: string;
    businessName: string | null;
    isVerifiedProvider: boolean;
    createdAt: string;
  }[];
  recentBookings: {
    id: string;
    bookingNumber: string;
    status: string;
    paymentStatus: string;
    totalPrice: string | number;
    createdAt: string;
    service: { title: string };
    customer: { name: string };
    provider: { name: string; businessName: string | null };
  }[];
  recentTransactions: {
    id: string;
    amount: string | number;
    status: string;
    method: string;
    createdAt: string;
    user: { name: string };
    booking: { bookingNumber: string };
  }[];
  pendingQueue: {
    services: { id: string; title: string; price: string | number; provider: { name: string; businessName: string | null } }[];
    verifications: { id: string; documentType: string; user: { name: string; businessName: string | null } }[];
    payouts: { id: string; amount: string | number; method: string; provider: { name: string; businessName: string | null } }[];
  };
  activitySeries: { date: string; bookings: number; revenue: number }[];
}

export default function SuperAdminOverviewPage() {
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<OverviewData | null>(null);
  const [recentLogs, setRecentLogs] = useState<
    Array<{ id: string; action: string; entity: string | null; createdAt: string; actor?: { name?: string | null } | null }>
  >([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [platformHealth, setPlatformHealth] = useState<{ status: string; activeSessions?: number; outboxPending?: number; outboxDead?: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      Promise.all([
        fetch(`/api/admin/overview?range=${range}`).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/admin/audit-logs?limit=4").then((r) => (r.ok ? r.json() : null)),
        fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)),
      ])
        .then(async ([ov, logs, me]) => {
          setData(ov);
          setRecentLogs((logs?.logs || []).slice(0, 4));
          const superAdmin = me?.user?.role === "SUPER_ADMIN";
          setIsSuperAdmin(superAdmin);
          if (superAdmin) {
            const [healthRes, sessRes, outboxRes] = await Promise.all([
              fetch("/api/health").then((r) => (r.ok ? r.json() : null)).catch(() => null),
              fetch("/api/admin/system?kind=sessions").then((r) => (r.ok ? r.json() : null)).catch(() => null),
              fetch("/api/admin/outbox").then((r) => (r.ok ? r.json() : null)).catch(() => null),
            ]);
            setPlatformHealth({
              status: healthRes?.status || (healthRes?.ok ? "ok" : "unknown"),
              activeSessions: sessRes?.activeCount,
              outboxPending: (outboxRes?.counts?.PENDING ?? 0) + (outboxRes?.counts?.RETRY ?? 0),
              outboxDead: outboxRes?.counts?.DEAD ?? 0,
            });
          }
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, [range]);

  const m = data?.metrics;
  const maxRevenue = Math.max(1, ...(data?.activitySeries.map((a) => a.revenue) || [1]));
  const maxBookings = Math.max(1, ...(data?.activitySeries.map((a) => a.bookings) || [1]));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Super Admin Overview"
        description="Real-time marketplace metrics, revenue, booking activity, and pending approval queues."
        breadcrumbs={[{ label: "Overview" }]}
        actions={
          <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-xl border border-border/80">
            {[
              { id: "7d", label: "7 Days" },
              { id: "30d", label: "30 Days" },
              { id: "90d", label: "90 Days" },
              { id: "all", label: "All Time" },
            ].map((opt) => (
              <Button
                key={opt.id}
                size="sm"
                variant={range === opt.id ? "default" : "ghost"}
                onClick={() => setRange(opt.id)}
                className="h-7 px-3 text-xs rounded-lg"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      {loading && !data ? (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          {isSuperAdmin && (
            <Card className="rounded-2xl border-primary/25 bg-primary/5 shadow-xs">
              <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default" className="text-[11px] font-semibold">
                      SUPER ADMIN
                    </Badge>
                    <Badge variant="outline" className="text-[11px] gap-1 bg-background/80">
                      <Activity className="h-3 w-3 text-emerald-600" />
                      API {platformHealth?.status === "ok" ? "Healthy" : platformHealth?.status || "Checked"}
                    </Badge>
                    {typeof platformHealth?.activeSessions === "number" && (
                      <Badge variant="outline" className="text-[11px] bg-background/80">
                        {platformHealth.activeSessions} Active Sessions
                      </Badge>
                    )}
                    {typeof platformHealth?.outboxPending === "number" && (
                      <Badge
                        variant={platformHealth.outboxDead ? "destructive" : "outline"}
                        className="text-[11px] bg-background/80"
                      >
                        Outbox: {platformHealth.outboxPending} pending / {platformHealth.outboxDead ?? 0} dead
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Exclusive Super Admin controls for RBAC permissions, 2FA resets, global commission rates, and system operations.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button size="sm" variant="outline" asChild className="h-8 text-xs">
                    <Link href="/admin/roles">
                      <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                      Roles & 2FA
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="h-8 text-xs">
                    <Link href="/admin/website-settings">
                      <Settings className="h-3.5 w-3.5 mr-1.5" />
                      Platform Settings
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="h-8 text-xs">
                    <Link href="/admin/cache">
                      <Database className="h-3.5 w-3.5 mr-1.5" />
                      System & Outbox
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Primary Financial & Marketplace KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
            <StatCard
              label="Gross Marketplace Sales"
              value={formatCurrency(m?.grossRevenue ?? 0)}
              icon={<DollarSign className="h-4 w-4" />}
              highlight
            />
            <StatCard
              label="Platform Commissions"
              value={formatCurrency(m?.platformCommissions ?? 0)}
              icon={<Percent className="h-4 w-4" />}
              highlight
            />
            <StatCard
              label="Provider Earnings"
              value={formatCurrency(m?.providerEarnings ?? 0)}
              icon={<Wallet className="h-4 w-4" />}
            />
            <StatCard
              label="Total Bookings"
              value={m?.totalBookings ?? 0}
              icon={<Calendar className="h-4 w-4" />}
            />
          </div>

          {/* Secondary Operational KPIs */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-4">
            <StatCard label="Customers" value={m?.totalCustomers ?? 0} icon={<Users className="h-4 w-4" />} />
            <StatCard
              label="Active Providers"
              value={`${m?.activeProviders ?? 0}/${m?.totalProviders ?? 0}`}
              icon={<Briefcase className="h-4 w-4" />}
            />
            <StatCard
              label="Completed"
              value={m?.completedBookings ?? 0}
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <StatCard
              label="Pending / Active"
              value={m?.pendingBookings ?? 0}
              icon={<Clock className="h-4 w-4" />}
            />
            <StatCard
              label="Cancelled"
              value={m?.cancelledBookings ?? 0}
              icon={<XCircle className="h-4 w-4" />}
            />
            <StatCard
              label="New Signups"
              value={m?.newRegistrations ?? 0}
              icon={<UserPlus className="h-4 w-4" />}
            />
          </div>

          {/* Action Queue Badges */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link href="/admin/services?status=PENDING">
              <Card className="py-0 rounded-2xl border-border/80 shadow-xs hover:border-primary/40 transition-colors">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Pending Services</p>
                    <p className="text-xl font-bold mt-0.5">{m?.pendingServices ?? 0}</p>
                  </div>
                  <Briefcase className="h-5 w-5 text-primary" />
                </CardContent>
              </Card>
            </Link>
            <Link href="/admin/verifications">
              <Card className="py-0 rounded-2xl border-border/80 shadow-xs hover:border-primary/40 transition-colors">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Pending Verifications</p>
                    <p className="text-xl font-bold mt-0.5">{m?.pendingVerifications ?? 0}</p>
                  </div>
                  <ShieldAlert className="h-5 w-5 text-primary" />
                </CardContent>
              </Card>
            </Link>
            <Link href="/admin/payouts">
              <Card className="py-0 rounded-2xl border-border/80 shadow-xs hover:border-primary/40 transition-colors">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Pending Payouts</p>
                    <p className="text-xl font-bold mt-0.5">{m?.pendingPayouts ?? 0}</p>
                  </div>
                  <Wallet className="h-5 w-5 text-primary" />
                </CardContent>
              </Card>
            </Link>
            <Link href="/admin/refunds">
              <Card className="py-0 rounded-2xl border-border/80 shadow-xs hover:border-primary/40 transition-colors">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Pending Refunds</p>
                    <p className="text-xl font-bold mt-0.5">{m?.pendingRefunds ?? 0}</p>
                  </div>
                  <RotateCcw className="h-5 w-5 text-primary" />
                </CardContent>
              </Card>
            </Link>
          </div>

          {/* Stitch A1 Operational Summary: Pending Verifications & Recent Platform Activity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                <CardTitle className="text-base font-semibold">Pending verifications</CardTitle>
                <Link href="/admin/verifications" className="text-xs font-medium text-primary hover:underline">
                  Manage all →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {(m?.pendingVerifications ?? 0) === 0 ? (
                  <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        No pending verification requests
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        CLEAR
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {m?.activeProviders ?? 0} active verified providers across the marketplace.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {m?.pendingVerifications} verification{m?.pendingVerifications === 1 ? "" : "s"} awaiting review
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Review provider documents and PIN coverage.
                      </p>
                    </div>
                    <Button size="sm" asChild>
                      <Link href="/admin/verifications">Review</Link>
                    </Button>
                  </div>
                )}
                <Button variant="outline" size="sm" asChild className="w-full">
                  <Link href="/admin/providers">View Verified Providers</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                <CardTitle className="text-base font-semibold">Recent platform activity</CardTitle>
                <Link href="/admin/transactions" className="text-xs font-medium text-primary hover:underline">
                  Finance queue →
                </Link>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {recentLogs.length === 0 ? (
                  <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">No recent audit events</span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        0 EVENTS
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Administrative actions, verifications, and refunds will appear here.
                    </p>
                  </div>
                ) : (
                  recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{log.action}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {log.actor?.name || "System"} · {log.entity || "Platform"}
                        </p>
                      </div>
                      <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                        {formatDate(log.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Real Database Activity Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Revenue Activity (Last 14 Active Days)</CardTitle>
              </CardHeader>
              <CardContent>
                {!data?.activitySeries.length ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">
                    No revenue activity in this date range.
                  </p>
                ) : (
                  <div className="flex items-end gap-2 h-40 pt-4">
                    {data.activitySeries.map((pt) => {
                      const pct = Math.max(8, Math.round((pt.revenue / maxRevenue) * 100));
                      return (
                        <div key={pt.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                          <div
                            title={`${pt.date}: ${formatCurrency(pt.revenue)}`}
                            className="w-full rounded-t-md bg-primary/85 hover:bg-primary transition-all"
                            style={{ height: `${pct}%` }}
                          />
                          <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                            {pt.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Booking Volume (Last 14 Active Days)</CardTitle>
              </CardHeader>
              <CardContent>
                {!data?.activitySeries.length ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">
                    No bookings in this date range.
                  </p>
                ) : (
                  <div className="flex items-end gap-2 h-40 pt-4">
                    {data.activitySeries.map((pt) => {
                      const pct = Math.max(8, Math.round((pt.bookings / maxBookings) * 100));
                      return (
                        <div key={pt.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                          <div
                            title={`${pt.date}: ${pt.bookings} bookings`}
                            className="w-full rounded-t-md bg-accent-foreground/80 hover:bg-accent-foreground transition-all"
                            style={{ height: `${pct}%` }}
                          />
                          <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                            {pt.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Bookings & Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Bookings</CardTitle>
                <Button variant="ghost" size="sm" asChild className="gap-1">
                  <Link href="/admin/bookings">
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Booking</TableHead>
                        <TableHead>Service</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(data?.recentBookings || []).map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-mono text-xs">{b.bookingNumber}</TableCell>
                          <TableCell className="text-xs max-w-[160px] truncate">
                            {b.service.title}
                          </TableCell>
                          <TableCell className="text-xs font-semibold">
                            {formatCurrency(b.totalPrice)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[10px]">
                              {b.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Transactions</CardTitle>
                <Button variant="ghost" size="sm" asChild className="gap-1">
                  <Link href="/admin/transactions">
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Booking</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(data?.recentTransactions || []).map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-xs">
                            {t.booking.bookingNumber}
                          </TableCell>
                          <TableCell className="text-xs">{t.user.name}</TableCell>
                          <TableCell className="text-xs font-semibold">
                            {formatCurrency(t.amount)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[10px]">
                              {t.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Registrations */}
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Recent Registrations</CardTitle>
              <Button variant="ghost" size="sm" asChild className="gap-1">
                <Link href="/admin/users">
                  Manage users <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Joined</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.users || []).slice(0, 6).map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="text-sm font-medium">
                          {u.businessName || u.name}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-[10px]">
                            {u.role}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(u.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
