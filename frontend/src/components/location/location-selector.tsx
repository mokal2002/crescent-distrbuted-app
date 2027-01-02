"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SavedAddressItem } from "@/components/dashboard/saved-addresses-panel";
import { useLocationContext } from "./location-context";
import { LocationPickerDialog } from "./location-picker-dialog";
import { FirstVisitPinModal } from "./first-visit-pin-modal";

export function LocationSelector({
  isLoggedIn,
  userRole,
}: {
  isLoggedIn: boolean;
  userRole?: string;
}) {
  const pathname = usePathname();
  const {
    location,
    hydrated,
    setLocation,
    pickerOpen,
    setPickerOpen,
    firstVisitOpen,
    setFirstVisitOpen,
    isPromptDismissedInSession,
  } = useLocationContext();
  const syncedUserRef = useRef(false);
  const autoPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isNonCustomerDashboardRole =
    userRole === "STAFF" || userRole === "ADMIN" || userRole === "SUPER_ADMIN";

  useEffect(() => {
    if (!isLoggedIn || userRole !== "CUSTOMER" || location || syncedUserRef.current) return;
    syncedUserRef.current = true;
    let active = true;
    fetch("/api/addresses")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || !Array.isArray(d.addresses) || d.addresses.length === 0) return;
        const list = d.addresses as SavedAddressItem[];
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setLocation({
            pinCode: def.pinCode,
            area: def.street,
            city: def.city,
            state: def.state,
            label: def.label || `${def.city} - ${def.pinCode}`,
            addressId: def.id,
            source: "saved",
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isLoggedIn, userRole, location, setLocation]);

  useEffect(() => {
    if (!hydrated || pathname !== "/") return;
    if (location || pickerOpen || isNonCustomerDashboardRole || isPromptDismissedInSession()) {
      return;
    }
    autoPromptTimerRef.current = setTimeout(() => {
      setFirstVisitOpen(true);
    }, 900);
    return () => {
      if (autoPromptTimerRef.current) {
        clearTimeout(autoPromptTimerRef.current);
      }
    };
  }, [
    hydrated,
    pathname,
    location,
    pickerOpen,
    isNonCustomerDashboardRole,
    isPromptDismissedInSession,
    setFirstVisitOpen,
  ]);

  const placeLabel = location
    ? [location.area, location.city].filter(Boolean).join(", ") || location.label
    : "";

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="location-selector-trigger"
        onClick={() => {
          if (autoPromptTimerRef.current) {
            clearTimeout(autoPromptTimerRef.current);
          }
          setFirstVisitOpen(false);
          setPickerOpen(true);
        }}
        className="h-10 rounded-full border-border bg-muted/50 hover:bg-muted gap-1 sm:gap-1.5 text-left px-1.5 min-[360px]:px-2.5 sm:px-3 max-w-[56px] min-[360px]:max-w-[92px] min-[390px]:max-w-[112px] sm:max-w-[140px] md:max-w-[110px] lg:max-w-[180px]"
      >
        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          {location ? (
            <>
              <span className="hidden sm:block text-[10px] text-muted-foreground leading-none">
                Service location
              </span>
              <span className="block truncate text-xs font-medium text-foreground">
                <span className="font-mono">{location.pinCode}</span>
                {placeLabel && !placeLabel.includes(location.pinCode)
                  ? ` — ${placeLabel}`
                  : ""}
              </span>
            </>
          ) : (
            <>
              <span className="hidden sm:block text-[10px] text-muted-foreground leading-none">
                Location
              </span>
              <span className="block truncate text-xs font-medium text-foreground">
                Enter PIN code
              </span>
              <span className="sr-only">Select your location</span>
            </>
          )}
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </Button>

      <FirstVisitPinModal
        open={firstVisitOpen}
        onOpenChange={setFirstVisitOpen}
        onOpenFullPicker={() => setPickerOpen(true)}
      />

      <LocationPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        isLoggedIn={isLoggedIn}
      />
    </>
  );
}
