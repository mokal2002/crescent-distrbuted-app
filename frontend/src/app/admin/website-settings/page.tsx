"use client";

import { useEffect, useState } from "react";
import { Globe, Percent, RotateCcw, ShieldAlert } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface SettingsFormState {
  siteName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  heroTitle: string;
  heroSubtitle: string;
  commissionRate: number;
}

const DEFAULT_SETTINGS: SettingsFormState = {
  siteName: "Crescent",
  tagline: "Trusted local service professionals at your doorstep",
  supportEmail: "support@crescent.local",
  supportPhone: "",
  heroTitle: "",
  heroSubtitle: "",
  commissionRate: 15,
};

function extractText(val: unknown): string {
  if (typeof val === "string") return val;
  if (val && typeof val === "object" && "text" in val) {
    return String((val as { text?: unknown }).text ?? "");
  }
  return "";
}

function extractRate(val: unknown): number {
  const raw =
    val && typeof val === "object" && "rate" in val
      ? Number((val as { rate?: unknown }).rate)
      : Number(val);
  return Number.isFinite(raw) ? raw : 15;
}

export default function AdminWebsiteSettingsPage() {
  const [form, setForm] = useState<SettingsFormState>(DEFAULT_SETTINGS);
  const [initialForm, setInitialForm] = useState<SettingsFormState>(DEFAULT_SETTINGS);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmCommissionOpen, setConfirmCommissionOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/settings").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([me, d]) => {
        setIsSuperAdmin(me?.user?.role === "SUPER_ADMIN");
        if (d?.settings) {
          const s = d.settings;
          const loaded: SettingsFormState = {
            siteName: s.websiteSettings?.siteName || "Crescent",
            tagline: s.websiteSettings?.tagline || DEFAULT_SETTINGS.tagline,
            supportEmail: s.websiteSettings?.supportEmail || "support@crescent.local",
            supportPhone: s.websiteSettings?.supportPhone || "",
            heroTitle: extractText(s.heroTitle),
            heroSubtitle: extractText(s.heroSubtitle),
            commissionRate: extractRate(s.commissionRate),
          };
          setForm(loaded);
          setInitialForm(loaded);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function persistSettings() {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        heroTitle: { text: form.heroTitle },
        heroSubtitle: { text: form.heroSubtitle },
        websiteSettings: {
          siteName: form.siteName,
          tagline: form.tagline,
          supportEmail: form.supportEmail,
          supportPhone: form.supportPhone,
        },
      };
      if (isSuperAdmin) {
        payload.commissionRate = { rate: form.commissionRate };
      }

      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setInitialForm(form);
        setConfirmCommissionOpen(false);
        toast.success("Website settings updated");
      } else {
        toast.error(d.error || "Failed to update settings");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSuperAdmin && Math.abs(form.commissionRate - initialForm.commissionRate) > 0.0001) {
      setConfirmCommissionOpen(true);
      return;
    }
    void persistSettings();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Website Settings"
        description="Configure global platform commission, brand copy, hero messaging, and support contacts."
        breadcrumbs={[{ label: "System Settings" }, { label: "Website Settings" }]}
      />

      {loading ? (
        <p className="text-sm text-muted-foreground py-8 text-center">Loading platform settings...</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Commission & Currency</CardTitle>
                  </div>
                  <Badge variant={isSuperAdmin ? "default" : "secondary"} className="text-[10px]">
                    {isSuperAdmin ? "SUPER_ADMIN" : "Read-Only Commission"}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  Marketplace commission applied to completed service payments (INR / Asia/Kolkata).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!isSuperAdmin && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex items-start gap-2.5 text-xs">
                    <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-muted-foreground">
                      Only SUPER_ADMIN accounts can modify the global platform commission rate.
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="commissionRate">Platform Commission Rate (%)</Label>
                  <div className="flex items-center gap-3">
                    <Input
                      id="commissionRate"
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      disabled={!isSuperAdmin}
                      value={Number.isFinite(form.commissionRate) ? form.commissionRate : 0}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setForm({ ...form, commissionRate: Number.isFinite(next) ? next : 0 });
                      }}
                      className="max-w-[180px] font-mono"
                    />
                    <Badge variant="outline" className="font-mono text-xs">
                      {(Number.isFinite(form.commissionRate) ? form.commissionRate : 0).toFixed(1)}%
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/60 text-xs">
                  <div className="rounded-xl bg-muted/40 p-3">
                    <p className="text-muted-foreground">Settlement Currency</p>
                    <p className="font-semibold mt-0.5">INR (₹)</p>
                  </div>
                  <div className="rounded-xl bg-muted/40 p-3">
                    <p className="text-muted-foreground">Platform Timezone</p>
                    <p className="font-semibold mt-0.5">Asia/Kolkata (IST)</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">Brand & Support Identity</CardTitle>
                </div>
                <CardDescription className="text-xs">
                  Public site title, support contact channels, and homepage hero copy.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="siteName">Site Name</Label>
                    <Input
                      id="siteName"
                      value={form.siteName}
                      onChange={(e) => setForm({ ...form, siteName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="supportEmail">Support Email</Label>
                    <Input
                      id="supportEmail"
                      value={form.supportEmail}
                      onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="supportPhone">Support Phone</Label>
                    <Input
                      id="supportPhone"
                      value={form.supportPhone}
                      onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tagline">Tagline</Label>
                    <Input
                      id="tagline"
                      value={form.tagline}
                      onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="heroTitle">Homepage Hero Title</Label>
                  <Input
                    id="heroTitle"
                    value={form.heroTitle}
                    onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="heroSubtitle">Homepage Hero Subtitle</Label>
                  <Input
                    id="heroSubtitle"
                    value={form.heroSubtitle}
                    onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setForm(initialForm)}
              disabled={saving}
            >
              <RotateCcw className="h-4 w-4 mr-1.5" />
              Reset Changes
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Website Settings"}
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmCommissionOpen}
        onOpenChange={setConfirmCommissionOpen}
        title="Confirm Commission Rate Change"
        description={`Change global platform commission rate from ${initialForm.commissionRate.toFixed(1)}% to ${form.commissionRate.toFixed(1)}%?`}
        confirmLabel="Update Commission"
        destructive={false}
        loading={saving}
        onConfirm={persistSettings}
      />
    </div>
  );
}
