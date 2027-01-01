"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

const ALL_PERMISSIONS = [
  "browse_services",
  "create_bookings",
  "post_offers",
  "write_reviews",
  "manage_own_profile",
  "manage_services",
  "manage_staff",
  "accept_bookings",
  "request_payouts",
  "reply_reviews",
  "view_assigned_bookings",
  "update_job_status",
  "manage_users",
  "manage_categories",
  "manage_bookings",
  "manage_finance",
  "manage_cms",
  "manage_marketing",
  "manage_settings",
  "view_audit_logs",
];

interface RoleItem {
  role: string;
  permissions: string[];
}

interface PrivilegedUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export default function AdminRolesPage() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [privilegedUsers, setPrivilegedUsers] = useState<PrivilegedUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<PrivilegedUser | null>(null);
  const [resetting, setResetting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [meRes, rolesRes, adminsRes, superAdminsRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/admin/roles"),
        fetch("/api/admin/users?role=ADMIN"),
        fetch("/api/admin/users?role=SUPER_ADMIN"),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setIsSuperAdmin(me?.user?.role === "SUPER_ADMIN");
        setCurrentUserId(me?.user?.id || null);
      }
      if (rolesRes.ok) {
        const d = await rolesRes.json();
        setRoles(d.roles || []);
      }
      const adminList: PrivilegedUser[] = [];
      if (superAdminsRes.ok) {
        const d = await superAdminsRes.json();
        adminList.push(...(d.users || []));
      }
      if (adminsRes.ok) {
        const d = await adminsRes.json();
        adminList.push(...(d.users || []));
      }
      setPrivilegedUsers(adminList);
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

  function togglePerm(roleName: string, perm: string) {
    if (!isSuperAdmin) return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r.role !== roleName) return r;
        const has = r.permissions.includes(perm);
        return {
          ...r,
          permissions: has ? r.permissions.filter((p) => p !== perm) : [...r.permissions, perm],
        };
      })
    );
  }

  async function saveRole(r: RoleItem) {
    if (!isSuperAdmin) return;
    setSavingRole(r.role);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(r),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Permissions saved for ${r.role}`);
      } else {
        toast.error(d.error || "Failed to save permissions");
      }
    } finally {
      setSavingRole(null);
    }
  }

  async function confirmReset2FA() {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}/reset-2fa`, {
        method: "POST",
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`2FA reset for ${resetTarget.email}. User must re-enroll TOTP.`);
        setResetTarget(null);
      } else {
        toast.error(d.error || "Failed to reset 2FA (recent 2FA step-up may be required)");
      }
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Admin & Role Management"
        description="Manage privileged Admin accounts, emergency 2FA resets, and role permission matrices."
        breadcrumbs={[{ label: "Users & Providers" }, { label: "Roles & Permissions" }]}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/users">
              <Users className="h-4 w-4 mr-1.5" />
              All Users
            </Link>
          </Button>
        }
      />

      {!loading && !isSuperAdmin && (
        <Card className="rounded-2xl border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-foreground">Read-Only RBAC View</p>
              <p className="text-muted-foreground">
                Editing role permissions and resetting administrator 2FA are restricted to SUPER_ADMIN accounts.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground py-8 text-center">Loading roles and administrators...</p>
      ) : (
        <>
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Privileged Accounts & 2FA Recovery</CardTitle>
                  <CardDescription className="text-xs">
                    Super Admins can reset TOTP two-factor authentication for locked-out Admin accounts.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="w-fit text-xs">
                  {privilegedUsers.length} privileged accounts
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {privilegedUsers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No privileged accounts found.</p>
              ) : (
                <>
                  {/* Mobile & tablet cards */}
                  <div className="grid grid-cols-1 gap-3 lg:hidden">
                    {privilegedUsers.map((u) => (
                      <div key={u.id} className="rounded-xl border border-border/80 p-3.5 space-y-2.5 bg-card">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{u.name}</p>
                            <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                          </div>
                          <Badge variant={u.role === "SUPER_ADMIN" ? "default" : "secondary"} className="text-[10px] shrink-0">
                            {u.role}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                          <span className="text-[11px] text-muted-foreground">
                            {u.isActive ? "Active" : "Suspended"} • {formatDate(u.createdAt)}
                          </span>
                          {isSuperAdmin && u.id !== currentUserId && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() => setResetTarget(u)}
                            >
                              <KeyRound className="h-3.5 w-3.5 mr-1" />
                              Reset 2FA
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
                          <TableHead>Administrator</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="hidden xl:table-cell">Joined</TableHead>
                          <TableHead className="text-right">Security Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {privilegedUsers.map((u) => (
                          <TableRow key={u.id}>
                            <TableCell className="font-medium text-sm max-w-[220px]">
                              <div className="truncate">
                                {u.name}
                                {u.id === currentUserId && (
                                  <Badge variant="outline" className="ml-2 text-[10px]">
                                    You
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground font-normal truncate">{u.email}</div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={u.role === "SUPER_ADMIN" ? "default" : "secondary"} className="text-[10px]">
                                {u.role}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={u.isActive ? "default" : "destructive"} className="text-[10px]">
                                {u.isActive ? "Active" : "Suspended"}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden xl:table-cell text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(u.createdAt)}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              {isSuperAdmin ? (
                                u.id === currentUserId ? (
                                  <Button size="sm" variant="ghost" asChild className="h-8 text-xs">
                                    <Link href="/admin/account-settings">
                                      <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                                      Manage Own 2FA
                                    </Link>
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs"
                                    onClick={() => setResetTarget(u)}
                                  >
                                    <KeyRound className="h-3.5 w-3.5 mr-1" />
                                    Reset 2FA
                                  </Button>
                                )
                              ) : (
                                <span className="text-xs text-muted-foreground">SUPER_ADMIN only</span>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {roles.map((r) => (
              <Card key={r.role} className="rounded-2xl border-border/80 shadow-xs">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{r.role}</CardTitle>
                    <Badge variant="secondary">{r.permissions.length} enabled</Badge>
                  </div>
                  {isSuperAdmin && (
                    <Button
                      size="sm"
                      disabled={savingRole === r.role}
                      onClick={() => saveRole(r)}
                    >
                      {savingRole === r.role ? "Saving..." : "Save"}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_PERMISSIONS.map((perm) => (
                    <label
                      key={perm}
                      className={`flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs ${
                        isSuperAdmin ? "cursor-pointer hover:bg-muted/40" : "opacity-80 cursor-not-allowed"
                      }`}
                    >
                      <span className="font-mono text-[11px] break-all leading-tight">{perm}</span>
                      <Switch
                        disabled={!isSuperAdmin}
                        checked={r.permissions.includes(perm)}
                        onCheckedChange={() => togglePerm(r.role, perm)}
                      />
                    </label>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && setResetTarget(null)}
        title="Reset Administrator 2FA"
        description={
          resetTarget
            ? `This will clear TOTP 2FA and revoke active sessions for ${resetTarget.email}. They will be required to re-enroll 2FA on next sign-in.`
            : ""
        }
        confirmLabel="Reset 2FA"
        destructive
        loading={resetting}
        onConfirm={confirmReset2FA}
      />
    </div>
  );
}
