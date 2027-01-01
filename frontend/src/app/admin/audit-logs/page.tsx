"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Shield, UserX } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  status: string;
  createdAt: string;
  admin: { name: string; email: string };
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/audit-logs?page=${page}`)
        .then((r) => (r.ok ? r.json() : { logs: [], totalPages: 1 }))
        .then((d) => {
          setLogs(d.logs || []);
          setTotalPages(d.totalPages || 1);
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, [page]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Admin Audit Logs"
        description="Immutable trail of privileged Super Admin actions, approvals, and financial updates."
        breadcrumbs={[{ label: "Overview", href: "/admin" }, { label: "Audit Logs" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/admin/account-settings">
                <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                2FA & Sessions
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/admin/deletion-requests">
                <UserX className="h-3.5 w-3.5 mr-1.5" />
                Deletion Requests
              </Link>
            </Button>
          </div>
        }
      />

      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardContent className="p-6">
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading audit trail...</p>
          ) : logs.length === 0 ? (
            <EmptyStateCard
              icon={<Shield className="h-6 w-6" />}
              title="No audit events recorded yet"
              description="Privileged admin mutations will appear here automatically."
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 lg:hidden">
                {logs.map((l) => (
                  <div key={l.id} className="rounded-xl border border-border/80 p-3.5 space-y-2 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold truncate">{l.action}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {l.admin.name} • {l.entityType}
                          {l.entityId ? ` (${l.entityId.slice(0, 8)}...)` : ""}
                        </p>
                      </div>
                      <Badge variant={l.status === "SUCCESS" ? "secondary" : "destructive"} className="text-[10px] shrink-0">
                        {l.status}
                      </Badge>
                    </div>
                    {l.reason && <p className="text-xs text-muted-foreground">{l.reason}</p>}
                    <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                      {formatDate(l.createdAt, true)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="hidden lg:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Admin</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead className="hidden 2xl:table-cell">Entity</TableHead>
                      <TableHead className="hidden 2xl:table-cell">Reason / Notes</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(l.createdAt, true)}
                        </TableCell>
                        <TableCell className="text-xs font-medium">{l.admin.name}</TableCell>
                        <TableCell className="font-mono text-xs break-all max-w-[200px]">{l.action}</TableCell>
                        <TableCell className="hidden 2xl:table-cell text-xs">
                          {l.entityType} {l.entityId ? `(${l.entityId.slice(0, 8)}...)` : ""}
                        </TableCell>
                        <TableCell className="hidden 2xl:table-cell text-xs text-muted-foreground max-w-[180px] truncate">
                          {l.reason || "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={l.status === "SUCCESS" ? "secondary" : "destructive"}>
                            {l.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {totalPages > 1 && (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
