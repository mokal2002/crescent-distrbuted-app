"use client";

import { useState } from "react";
import { MapPin, Plus, X, Loader2, ShieldCheck, Globe } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const PIN_RE = /^[1-9][0-9]{5}$/;

export function ServiceAreasPanel({
  initialPinCodes = [],
}: {
  initialPinCodes?: string[];
}) {
  const [pinCodes, setPinCodes] = useState<string[]>(initialPinCodes);
  const [newPin, setNewPin] = useState("");
  const [saving, setSaving] = useState(false);

  async function persistPins(nextPins: string[]) {
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ servicePinCodes: nextPins }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update service PIN codes");
        return false;
      }
      setPinCodes(Array.isArray(data.user?.servicePinCodes) ? data.user.servicePinCodes : nextPins);
      return true;
    } catch {
      toast.error("Network error while updating PIN codes");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newPin.trim();
    if (!PIN_RE.test(trimmed)) {
      toast.error("Enter a valid 6-digit Indian PIN code (e.g. 400053).");
      return;
    }
    if (pinCodes.includes(trimmed)) {
      toast.info(`PIN ${trimmed} is already in your coverage list.`);
      setNewPin("");
      return;
    }
    const next = [...pinCodes, trimmed].sort();
    const ok = await persistPins(next);
    if (ok) {
      setNewPin("");
      toast.success(`Added PIN code ${trimmed} to service coverage.`);
    }
  }

  async function handleRemovePin(pin: string) {
    const next = pinCodes.filter((p) => p !== pin);
    const ok = await persistPins(next);
    if (ok) {
      toast.success(`Removed PIN code ${pin}.`);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-4 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" />
                Service Areas &amp; PIN Coverage
              </CardTitle>
              <CardDescription className="mt-1">
                Manage 6-digit Indian PIN codes where your team accepts Onsite bookings.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="font-mono self-start sm:self-center">
              {pinCodes.length} PIN {pinCodes.length === 1 ? "code" : "codes"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border bg-muted/40 p-3 flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-foreground">Inherited Onsite Coverage</p>
                <p className="text-muted-foreground mt-0.5">
                  Onsite services with Inherit Provider PIN Codes enabled automatically use this list.
                </p>
              </div>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3 flex items-start gap-2.5">
              <Globe className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-foreground">Remote Services</p>
                <p className="text-muted-foreground mt-0.5">
                  Remote services remain discoverable everywhere regardless of PIN code selection.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleAddPin} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="provider-pin-input">Add 6-Digit Indian PIN Code</Label>
              <Input
                id="provider-pin-input"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="e.g. 400053"
                maxLength={6}
                inputMode="numeric"
                className="font-mono min-h-11"
              />
            </div>
            <Button type="submit" disabled={saving} className="min-h-11 gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add PIN Code
            </Button>
          </form>

          {pinCodes.length === 0 ? (
            <EmptyStateCard
              icon={<MapPin className="h-5 w-5" />}
              title="No service PIN codes configured"
              description="Add at least one 6-digit PIN code above so customers in your area can discover and book your Onsite services."
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {pinCodes.map((pin) => (
                <div
                  key={pin}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-sm font-mono font-medium"
                >
                  <span>{pin}</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleRemovePin(pin)}
                    aria-label={`Remove PIN ${pin}`}
                    className="ml-1 rounded-sm p-0.5 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
