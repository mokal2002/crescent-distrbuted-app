"use client";

import { useEffect, useState } from "react";
import { UserX } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

interface DeletionRow {
  id: string;
  reason: string | null;
  status: string;
  createdAt: string;
  user: { id: string; name: string; email: string; role: string };
}

export default function AdminDeletionRequestsPage() {
  const [requests, setRequests] = useState<DeletionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<{ id: string; status: "COMPLETED" | "REJECTED" } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/deletion-requests");
      if (res.ok) {
        const d = await res.json();
        setRequests(d.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  async function confirmDecision() {
    if (!target) return;
    const res = await fetch("/api/admin/deletion-requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Action failed");
      return;
    }
    toast.success("Deletion request updated");
    setTarget(null);
    load();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Account Deletion Requests"
        description="Safely review user account deletion requests while preserving financial ledger integrity."
        breadcrumbs={[{ label: "Users & Providers" }, { label: "Deletion Requests" }]}
      />

      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardContent className="p-5">
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading requests...</p>
          ) : requests.length === 0 ? (
            <EmptyStateCard
              icon={<UserX className="h-6 w-6" />}
              title="No account deletion requests"
              description="User-submitted account closure requests will appear here."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {requests.map((r) => (
                  <div key={r.id} className="rounded-xl border border-border/80 p-3.5 space-y-2.5 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{r.user.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {r.user.email} • {r.user.role}
                        </p>
                      </div>
                      <Badge variant="secondary" className="text-[10px] shrink-0">
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{r.reason || "No reason provided"}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <span className="text-[11px] text-muted-foreground">{formatDate(r.createdAt)}</span>
                      {r.status === "PENDING" && (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-8 text-xs"
                            onClick={() => setTarget({ id: r.id, status: "COMPLETED" })}
                          >
                            Deactivate
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => setTarget({ id: r.id, status: "REJECTED" })}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Requested</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-xs font-medium">
                          {r.user.name} ({r.user.email})
                        </TableCell>
                        <TableCell className="text-xs">{r.user.role}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{r.reason || "—"}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{r.status}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(r.createdAt)}</TableCell>
                        <TableCell className="text-right space-x-2">
                          {r.status === "PENDING" && (
                            <>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => setTarget({ id: r.id, status: "COMPLETED" })}
                              >
                                Deactivate Account
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setTarget({ id: r.id, status: "REJECTED" })}
                              >
                                Reject
                              </Button>
                            </>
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
        open={Boolean(target)}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target?.status === "COMPLETED" ? "Deactivate User Account" : "Reject Deletion Request"}
        description={
          target?.status === "COMPLETED"
            ? "Deactivates the user's account and blocks login while preserving historical financial/booking records."
            : "Reject this account deletion request?"
        }
        destructive={target?.status === "COMPLETED"}
        confirmLabel="Confirm"
        onConfirm={confirmDecision}
      />
    </div>
  );
}
