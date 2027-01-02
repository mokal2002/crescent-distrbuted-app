"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isValidIndianPinCode } from "@/lib/pincode";
import { useLocationContext } from "./location-context";
import { toast } from "sonner";

interface ServiceabilityResponse {
  pinCode: string;
  valid: boolean;
  onsiteAvailable: boolean;
  onsiteServiceCount: number;
  remoteServiceCount: number;
  locality: string | null;
  city: string | null;
  state: string | null;
  message: string;
}

export function FirstVisitPinModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { location, setLocation, clearLocation, dismissFirstVisitPrompt } =
    useLocationContext();
  const [pinInput, setPinInput] = useState(location?.pinCode || "");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [verifiedResult, setVerifiedResult] = useState<ServiceabilityResponse | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setPinInput(location?.pinCode || "");
      setError(null);
      setVerifiedResult(null);
    }, 0);
    return () => clearTimeout(t);
  }, [open, location?.pinCode]);

  if (!open) return null;

  async function handleCheckPin(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = pinInput.trim();
    setError(null);
    setVerifiedResult(null);

    if (!isValidIndianPinCode(cleaned)) {
      setError("Please enter a valid 6-digit Indian PIN code (starting with 1-9).");
      return;
    }

    setChecking(true);
    try {
      const res = await fetch(
        `/api/location/serviceability?pinCode=${encodeURIComponent(cleaned)}`
      );
      const data = (await res.json().catch(() => ({}))) as ServiceabilityResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not verify PIN code serviceability.");
        return;
      }

      if (data.onsiteAvailable) {
        const placeParts = [data.locality, data.city].filter(Boolean);
        setLocation({
          pinCode: data.pinCode,
          area: data.locality || undefined,
          city: data.city || undefined,
          state: data.state || undefined,
          label: placeParts.length > 0 ? placeParts.join(", ") : data.pinCode,
          source: "manual",
        });
        toast.success(
          `Service location set to ${data.pinCode}${data.locality ? ` — ${data.locality}` : ""}`
        );
        onOpenChange(false);
        return;
      }

      setVerifiedResult(data);
    } catch {
      setError("Unable to verify PIN code right now. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  function continueWithRemoteOnly() {
    if (!verifiedResult) return;
    const placeParts = [verifiedResult.locality, verifiedResult.city].filter(Boolean);
    setLocation({
      pinCode: verifiedResult.pinCode,
      area: verifiedResult.locality || undefined,
      city: verifiedResult.city || undefined,
      state: verifiedResult.state || undefined,
      label:
        placeParts.length > 0
          ? placeParts.join(", ")
          : verifiedResult.pinCode,
      source: "manual",
    });
    toast.info(
      `PIN ${verifiedResult.pinCode} saved — Remote services are available.`
    );
    onOpenChange(false);
  }

  const currentPlace = location
    ? [location.area, location.city].filter(Boolean).join(", ") || location.label
    : "";

  return (
    <div
      role="region"
      aria-label="Choose your service location"
      data-testid="pin-location-modal"
      className="fixed z-40 inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-border bg-card text-card-foreground shadow-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 animate-in fade-in-0 slide-in-from-bottom-4"
    >
      <button
        type="button"
        aria-label="Close location prompt"
        onClick={dismissFirstVisitPrompt}
        className="absolute right-3.5 top-3.5 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/60"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MapPin className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold tracking-tight">
            Choose your service location
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Enter your PIN code to discover services available in your area.
          </p>
        </div>
      </div>

      {location && (
        <div className="mt-3 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0 truncate">
            <span className="text-muted-foreground">Current: </span>
            <span className="font-mono font-semibold text-foreground">{location.pinCode}</span>
            {currentPlace && !currentPlace.includes(location.pinCode)
              ? ` — ${currentPlace}`
              : ""}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearLocation();
              setPinInput("");
              setVerifiedResult(null);
            }}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
          >
            Clear
          </Button>
        </div>
      )}

      <form onSubmit={handleCheckPin} className="space-y-3 pt-4">
        <div className="space-y-1.5">
          <Input
            aria-label="6-digit PIN code"
            data-testid="first-visit-pin-input"
            inputMode="numeric"
            maxLength={6}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (error) setError(null);
              if (verifiedResult) setVerifiedResult(null);
            }}
            placeholder="e.g. 400053"
            className="h-12 text-base sm:text-lg font-mono tracking-widest text-center"
          />
          {error && (
            <p className="text-xs text-destructive flex items-center gap-1.5" role="alert">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>

        {verifiedResult && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-foreground">
                  Onsite services not available in {verifiedResult.pinCode}
                </p>
                <p className="text-muted-foreground">
                  {verifiedResult.remoteServiceCount} Remote services are still available
                  regardless of PIN code.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={continueWithRemoteOnly}
              className="w-full min-h-[40px]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Continue with Remote Services
            </Button>
          </div>
        )}

        <Button
          type="submit"
          disabled={checking}
          className="w-full min-h-[44px] text-sm font-semibold"
        >
          {checking ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Checking availability...
            </>
          ) : (
            "Check Availability"
          )}
        </Button>

        <div className="flex justify-end pt-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={dismissFirstVisitPrompt}
            className="text-xs text-muted-foreground min-h-[36px]"
          >
            Not Now
          </Button>
        </div>
      </form>
    </div>
  );
}
