"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Globe, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocationContext } from "./location-context";

interface ServiceCheckState {
  pinCode: string;
  available: boolean;
  locality: string | null;
  city: string | null;
}

export function ServiceLocationBanner({
  serviceSlug,
  deliveryType,
  initialPinCode,
  effectivePinCodes,
}: {
  serviceSlug: string;
  deliveryType: "REMOTE" | "ONSITE";
  initialPinCode?: string;
  effectivePinCodes: string[];
}) {
  const { location, hydrated, setFirstVisitOpen } = useLocationContext();
  const activePin = hydrated ? location?.pinCode || "" : initialPinCode || "";
  const activeLocality = hydrated
    ? [location?.area, location?.city].filter(Boolean).join(", ") || null
    : null;

  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<ServiceCheckState | null>(() => {
    if (!initialPinCode || deliveryType === "REMOTE") return null;
    return {
      pinCode: initialPinCode,
      available: effectivePinCodes.includes(initialPinCode),
      locality: null,
      city: null,
    };
  });

  useEffect(() => {
    if (deliveryType === "REMOTE" || !activePin) {
      return;
    }

    let active = true;
    const t = setTimeout(() => {
      if (!active) return;
      setChecking(true);
      fetch(
        `/api/location/serviceability?pinCode=${encodeURIComponent(activePin)}&serviceSlug=${encodeURIComponent(serviceSlug)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d) return;
          setCheckResult({
            pinCode: d.pinCode,
            available: Boolean(d.service?.available),
            locality: d.locality || null,
            city: d.city || null,
          });
        })
        .catch(() => {})
        .finally(() => {
          if (active) setChecking(false);
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [activePin, deliveryType, serviceSlug]);

  if (deliveryType === "REMOTE") {
    return (
      <div
        data-testid="service-location-banner"
        className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Globe className="h-4 w-4 text-primary shrink-0" />
          <span className="font-medium text-foreground">
            Available Remotely — No physical address or PIN coverage required.
          </span>
        </div>
      </div>
    );
  }

  if (!activePin) {
    return (
      <div
        data-testid="service-location-banner"
        className="rounded-xl border border-border bg-muted/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPin className="h-4 w-4 text-primary shrink-0" />
          <span className="text-muted-foreground">
            Enter your PIN code to check onsite availability in your area.
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setFirstVisitOpen(true)}
          className="shrink-0 w-fit"
        >
          Check PIN Availability
        </Button>
      </div>
    );
  }

  const placeText =
    [checkResult?.locality, checkResult?.city].filter(Boolean).join(", ") || activeLocality;
  const available = checkResult ? checkResult.available : effectivePinCodes.includes(activePin);

  return (
    <div
      data-testid="service-location-banner"
      className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm ${
        available
          ? "border-emerald-500/30 bg-emerald-500/5"
          : "border-amber-500/30 bg-amber-500/5"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {checking ? (
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
        ) : available ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
        ) : (
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
        )}
        <div className="min-w-0">
          <p className="font-medium text-foreground">
            {available ? "Available in " : "Not available for onsite service in "}
            <span className="font-mono font-semibold">{activePin}</span>
            {placeText ? ` — ${placeText}` : ""}
          </p>
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setFirstVisitOpen(true)}
        className="shrink-0 w-fit"
      >
        Change Location
      </Button>
    </div>
  );
}
