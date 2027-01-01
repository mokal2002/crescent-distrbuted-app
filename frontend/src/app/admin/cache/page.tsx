"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BellRing,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { StatCard } from "@/components/cards/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { toast } from "sonner";

interface IntegrationItem {
  key: string;
  name: string;
  configured: boolean;
  enabled: boolean;
  details: string;
}

interface OutboxItem {
  id: string;
  eventType: string;
  notificationType: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  lastError: string | null;
  createdAt: string;
}

export default function AdminSystemOperationsPage() {
  const router = useRouter();
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [healthStatus, setHealthStatus] = useState<string>("checking");
  const [sessions, setSessions] = useState<{
    activeCount: number;
    revokedCount: number;
    expiredCount: number;
  } | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [outboxCounts, setOutboxCounts] = useState<Record<string, number>>({});
  const [outboxItems, setOutboxItems] = useState<OutboxItem[]>([]);
  const [outboxFilter, setOutboxFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);
  const [confirmProcessOpen, setConfirmProcessOpen] = useState(false);

  async function loadAll(statusFilter = outboxFilter) {
    setLoading(true);
    try {
      const [meRes, healthRes, sessRes, plugRes, outboxRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/health").catch(() => null),
        fetch("/api/admin/system?kind=sessions"),
        fetch("/api/admin/system?kind=plugins"),
        fetch(`/api/admin/outbox${statusFilter ? `?status=${statusFilter}` : ""}`),
      ]);

      if (meRes.ok) {
        const me = await meRes.json();
        setIsSuperAdmin(me?.user?.role === "SUPER_ADMIN");
      }
      if (healthRes && healthRes.ok) {
        const h = await healthRes.json().catch(() => ({}));
        setHealthStatus(h?.status || (h?.ok ? "ok" : "healthy"));
      } else {
        setHealthStatus("degraded");
      }
      if (sessRes.ok) {
        setSessions(await sessRes.json());
      }
      if (plugRes.ok) {
        const p = await plugRes.json();
        setIntegrations(p.integrations || []);
      }
      if (outboxRes.ok) {
        const o = await outboxRes.json();
        setOutboxCounts(o.counts || {});
        setOutboxItems(o.items || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAll(outboxFilter);
    }, 0);
    return () => clearTimeout(t);
  }, [outboxFilter]);

  async function refreshView() {
    setBusyAction("refresh");
    try {
      router.refresh();
      await loadAll(outboxFilter);
      toast.success("System status and view refreshed");
    } finally {
      setBusyAction(null);
    }
  }

  async function runSessionCleanup() {
    setBusyAction("cleanup");
    try {
      const res = await fetch("/api/admin/system", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "cleanup-sessions", limit: 500 }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Cleaned up ${d.deleted ?? 0} expired/revoked sessions`);
        setConfirmCleanupOpen(false);
        await loadAll(outboxFilter);
      } else {
        toast.error(d.error || "Session cleanup failed");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function toggleIntegration(item: IntegrationItem) {
    if (!isSuperAdmin) return;
    setBusyAction(item.key);
    try {
      const res = await fetch("/api/admin/system", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "plugin", key: item.key, enabled: !item.enabled }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`${item.name} ${!item.enabled ? "enabled" : "disabled"}`);
        await loadAll(outboxFilter);
      } else {
        toast.error(d.error || "Failed to update integration");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function processOutbox() {
    setBusyAction("process-outbox");
    try {
      const res = await fetch("/api/admin/outbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process" }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        const processed = d?.result?.processed ?? d?.result?.sent ?? 0;
        toast.success(`Outbox batch processed (${processed} handled)`);
        setConfirmProcessOpen(false);
        await loadAll(outboxFilter);
      } else {
        toast.error(d.error || "Outbox processing failed");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function retryOutboxItem(id: string) {
    setBusyAction(`retry-${id}`);
    try {
      const res = await fetch("/api/admin/outbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry", id }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success("Outbox event queued for immediate retry");
        await loadAll(outboxFilter);
      } else {
        toast.error(d.error || "Retry failed");
      }
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="System Operations & Outbox"
        description="Monitor platform health, active sessions, configured integrations, and the NotificationOutbox queue."
        breadcrumbs={[{ label: "System Settings" }, { label: "System & Outbox" }]}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={refreshView}
            disabled={busyAction === "refresh"}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${busyAction === "refresh" ? "animate-spin" : ""}`} />
            Refresh Status
          </Button>
        }
      />

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="API Health"
          value={healthStatus === "ok" || healthStatus === "healthy" ? "Healthy" : healthStatus}
          icon={<Activity className="h-4 w-4" />}
          highlight={healthStatus === "ok" || healthStatus === "healthy"}
        />
        <StatCard
          label="Active Sessions"
          value={sessions?.activeCount ?? 0}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Outbox Pending / Retry"
          value={(outboxCounts.PENDING ?? 0) + (outboxCounts.RETRY ?? 0)}
          icon={<BellRing className="h-4 w-4" />}
        />
        <StatCard
          label="Outbox Dead Letters"
          value={outboxCounts.DEAD ?? 0}
          icon={<Database className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">Session Store & Cache Hygiene</CardTitle>
              <CardDescription className="text-xs">
                Active, revoked, and expired session counts in PostgreSQL.
              </CardDescription>
            </div>
            {isSuperAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmCleanupOpen(true)}
                disabled={busyAction === "cleanup"}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Cleanup Expired
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-muted/40 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">Active</p>
              <p className="text-lg font-bold mt-0.5 tabular-nums">{sessions?.activeCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">Revoked</p>
              <p className="text-lg font-bold mt-0.5 tabular-nums">{sessions?.revokedCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">Expired</p>
              <p className="text-lg font-bold mt-0.5 tabular-nums">{sessions?.expiredCount ?? 0}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardHeader>
            <CardTitle className="text-base">Configured Integrations</CardTitle>
            <CardDescription className="text-xs">
              Environment-backed payment, email, and SMS providers (secrets remain server-only).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {integrations.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{item.name}</p>
                    <Badge variant={item.configured ? "default" : "secondary"} className="text-[10px]">
                      {item.configured ? "Configured" : "Not Configured"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{item.details}</p>
                </div>
                <Switch
                  disabled={!isSuperAdmin || busyAction === item.key}
                  checked={item.enabled}
                  onCheckedChange={() => toggleIntegration(item)}
                  aria-label={`Toggle ${item.name}`}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">NotificationOutbox Queue</CardTitle>
            <CardDescription className="text-xs">
              Sent: {outboxCounts.SENT ?? 0} • Pending: {outboxCounts.PENDING ?? 0} • Retry:{" "}
              {outboxCounts.RETRY ?? 0} • Dead: {outboxCounts.DEAD ?? 0}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {["", "PENDING", "RETRY", "DEAD", "SENT"].map((st) => (
                <button
                  key={st || "ALL"}
                  type="button"
                  onClick={() => setOutboxFilter(st)}
                  className={`min-h-[32px] px-2.5 rounded-full text-xs font-medium transition-colors ${
                    outboxFilter === st
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {st || "All"}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              onClick={() => setConfirmProcessOpen(true)}
              disabled={busyAction === "process-outbox"}
            >
              <Play className="h-3.5 w-3.5 mr-1.5" />
              Process Batch
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading outbox events...</p>
          ) : outboxItems.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No outbox events match this filter.</p>
          ) : (
            <>
              {/* Mobile & tablet cards */}
              <div className="grid grid-cols-1 gap-3 lg:hidden">
                {outboxItems.map((item) => (
                  <div key={item.id} className="rounded-xl border border-border/80 p-3.5 space-y-2 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold font-mono truncate">{item.eventType}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.notificationType} • {item.attemptCount}/{item.maxAttempts} attempts
                        </p>
                      </div>
                      <Badge
                        variant={item.status === "DEAD" ? "destructive" : item.status === "SENT" ? "default" : "secondary"}
                        className="text-[10px] shrink-0"
                      >
                        {item.status}
                      </Badge>
                    </div>
                    {item.lastError && (
                      <p className="text-[11px] text-destructive line-clamp-2">{item.lastError}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-border/60">
                      <span className="text-[11px] text-muted-foreground">{formatDate(item.createdAt)}</span>
                      {(item.status === "DEAD" || item.status === "RETRY") && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={busyAction === `retry-${item.id}`}
                          onClick={() => retryOutboxItem(item.id)}
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden lg:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Event Type</TableHead>
                      <TableHead>Channel</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Attempts</TableHead>
                      <TableHead className="hidden xl:table-cell">Last Error</TableHead>
                      <TableHead className="hidden xl:table-cell">Created</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {outboxItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs font-medium break-all max-w-[180px]">{item.eventType}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{item.notificationType}</TableCell>
                        <TableCell>
                          <Badge
                            variant={item.status === "DEAD" ? "destructive" : item.status === "SENT" ? "default" : "secondary"}
                            className="text-[10px]"
                          >
                            {item.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {item.attemptCount}/{item.maxAttempts}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell text-xs text-destructive max-w-xs truncate">
                          {item.lastError || "—"}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell text-xs text-muted-foreground">{formatDate(item.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          {(item.status === "DEAD" || item.status === "RETRY") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              disabled={busyAction === `retry-${item.id}`}
                              onClick={() => retryOutboxItem(item.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                              Retry
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmCleanupOpen}
        onOpenChange={setConfirmCleanupOpen}
        title="Cleanup Expired & Old Revoked Sessions"
        description="Delete up to 500 expired sessions and sessions revoked more than 30 days ago from PostgreSQL?"
        confirmLabel="Run Cleanup"
        destructive={false}
        loading={busyAction === "cleanup"}
        onConfirm={runSessionCleanup}
      />

      <ConfirmDialog
        open={confirmProcessOpen}
        onOpenChange={setConfirmProcessOpen}
        title="Process NotificationOutbox Batch"
        description="Dispatch up to 25 pending/retry outbox notification events now?"
        confirmLabel="Process Batch"
        destructive={false}
        loading={busyAction === "process-outbox"}
        onConfirm={processOutbox}
      />
    </div>
  );
}
