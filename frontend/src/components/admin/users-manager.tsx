"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ShieldCheck } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import { toast } from "sonner";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  businessName: string | null;
  city: string | null;
  isVerifiedProvider: boolean;
  isActive: boolean;
  walletBalance: string | number;
  createdAt: string;
  _count: { services: number; customerBookings: number; providerBookings: number };
}

export function UsersManager({
  roleFilter,
  title,
  description,
}: {
  roleFilter?: "CUSTOMER" | "PROVIDER";
  title: string;
  description: string;
}) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [role, setRole] = useState(roleFilter || "");
  const [verifiedFilter, setVerifiedFilter] = useState<"ALL" | "VERIFIED" | "PENDING">("ALL");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetting2fa, setResetting2fa] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setIsSuperAdmin(d?.user?.role === "SUPER_ADMIN");
        setCurrentUserId(d?.user?.id || null);
      })
      .catch(() => {});
  }, []);

  async function load() {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (q.trim()) sp.set("q", q.trim());
      if (role) sp.set("role", role);
      const res = await fetch(`/api/admin/users?${sp.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setUsers(d.users || []);
        setTotalPages(d.totalPages || 1);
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
  }, [page, role]);

  async function updateUser(userId: string, payload: Record<string, unknown>, msg: string) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...payload }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Update failed");
      return;
    }
    toast.success(msg);
    load();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: "Users & Providers" }, { label: title }]}
      />

      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                load();
              }}
              className="flex-1 flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name, email, or business..."
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>

            {!roleFilter ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "All", value: "" },
                  { label: "Customer", value: "CUSTOMER" },
                  { label: "Provider", value: "PROVIDER" },
                  { label: "Staff", value: "STAFF" },
                  ...(isSuperAdmin
                    ? [
                        { label: "Admin", value: "ADMIN" },
                        { label: "Super Admin", value: "SUPER_ADMIN" },
                      ]
                    : []),
                ].map((opt) => (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    onClick={() => {
                      setRole(opt.value);
                      setPage(1);
                    }}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-medium transition-colors ${
                      role === opt.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "All", value: "ALL" as const },
                  { label: "Pending", value: "PENDING" as const },
                  { label: "Verified", value: "VERIFIED" as const },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVerifiedFilter(opt.value)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-medium transition-colors ${
                      verifiedFilter === opt.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading users...</p>
          ) : (() => {
            const visibleUsers =
              roleFilter === "PROVIDER" && verifiedFilter !== "ALL"
                ? users.filter((u) =>
                    verifiedFilter === "VERIFIED" ? u.isVerifiedProvider : !u.isVerifiedProvider
                  )
                : users;

            if (visibleUsers.length === 0) {
              return (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No matching records found.
                </p>
              );
            }

            return (
              <>
                {/* Mobile Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
                  {visibleUsers.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-xl border border-border bg-card p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {u.businessName || u.name}
                            {u.isVerifiedProvider && (
                              <ShieldCheck className="inline ml-1 h-3.5 w-3.5 text-primary" />
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                        </div>
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {u.role}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {u.role === "PROVIDER"
                            ? `${u._count.services} svcs · ${u._count.providerBookings} jobs`
                            : `${u._count.customerBookings} bookings`}
                        </span>
                        <Badge variant={u.isActive ? "default" : "destructive"} className="text-[10px]">
                          {u.isActive ? "Active" : "Suspended"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/60">
                        {u.role === "PROVIDER" && (
                          <>
                            <Button size="sm" variant="secondary" asChild className="h-8 text-xs">
                              <Link href={`/admin/providers/${u.id}`}>Overview</Link>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() =>
                                updateUser(
                                  u.id,
                                  { isVerifiedProvider: !u.isVerifiedProvider },
                                  u.isVerifiedProvider ? "Provider unverified" : "Provider verified"
                                )
                              }
                            >
                              {u.isVerifiedProvider ? "Unverify" : "Verify"}
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs ml-auto"
                          onClick={() =>
                            updateUser(
                              u.id,
                              { isActive: !u.isActive },
                              u.isActive ? "User suspended" : "User activated"
                            )
                          }
                        >
                          {u.isActive ? "Suspend" : "Activate"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Activity</TableHead>
                        <TableHead>Wallet</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Joined</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleUsers.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium text-sm">
                            {u.businessName || u.name}
                            {u.isVerifiedProvider && (
                              <ShieldCheck className="inline ml-1.5 h-4 w-4 text-primary" />
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[10px]">
                              {u.role}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {u.role === "PROVIDER"
                              ? `${u._count.services} svcs • ${u._count.providerBookings} jobs`
                              : `${u._count.customerBookings} bookings`}
                          </TableCell>
                          <TableCell className="text-xs font-semibold font-mono tabular-nums">
                            {formatCurrency(u.walletBalance)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={u.isActive ? "default" : "destructive"} className="text-[10px]">
                              {u.isActive ? "Active" : "Suspended"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDate(u.createdAt)}
                          </TableCell>
                          <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                            {!roleFilter && isSuperAdmin && (
                              <select
                                aria-label={`Role for ${u.email}`}
                                value={u.role}
                                onChange={(e) =>
                                  updateUser(
                                    u.id,
                                    { role: e.target.value },
                                    `Role updated to ${e.target.value}`
                                  )
                                }
                                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                              >
                                <option value="CUSTOMER">CUSTOMER</option>
                                <option value="PROVIDER">PROVIDER</option>
                                <option value="STAFF">STAFF</option>
                                <option value="ADMIN">ADMIN</option>
                                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                              </select>
                            )}
                            {u.role === "PROVIDER" && (
                              <>
                                <Button size="sm" variant="secondary" asChild>
                                  <Link href={`/admin/providers/${u.id}`}>Overview</Link>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    updateUser(
                                      u.id,
                                      { isVerifiedProvider: !u.isVerifiedProvider },
                                      u.isVerifiedProvider ? "Provider unverified" : "Provider verified"
                                    )
                                  }
                                >
                                  {u.isVerifiedProvider ? "Unverify" : "Verify"}
                                </Button>
                              </>
                            )}
                            {isSuperAdmin && (u.role === "ADMIN" || u.role === "SUPER_ADMIN") && u.id !== currentUserId && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setResetTarget(u)}
                              >
                                Reset 2FA
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                updateUser(
                                  u.id,
                                  { isActive: !u.isActive },
                                  u.isActive ? "User suspended" : "User activated"
                                )
                              }
                            >
                              {u.isActive ? "Suspend" : "Activate"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            );
          })()}

          {totalPages > 1 && (
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && setResetTarget(null)}
        title="Reset Administrator 2FA"
        description={
          resetTarget
            ? `Clear TOTP 2FA and revoke active sessions for ${resetTarget.email}?`
            : ""
        }
        confirmLabel="Reset 2FA"
        destructive
        loading={resetting2fa}
        onConfirm={async () => {
          if (!resetTarget) return;
          setResetting2fa(true);
          try {
            const res = await fetch(`/api/admin/users/${resetTarget.id}/reset-2fa`, {
              method: "POST",
            });
            const d = await res.json().catch(() => ({}));
            if (res.ok) {
              toast.success(`2FA reset for ${resetTarget.email}`);
              setResetTarget(null);
            } else {
              toast.error(d.error || "Failed to reset 2FA");
            }
          } finally {
            setResetting2fa(false);
          }
        }}
      />
    </div>
  );
}
