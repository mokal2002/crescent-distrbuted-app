"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatLocationDisplay } from "@/lib/location-client";
import type { SavedAddressItem } from "@/components/dashboard/saved-addresses-panel";
import { useLocationContext } from "./location-context";
import { LocationPickerDialog } from "./location-picker-dialog";

export function LocationSelector({
  isLoggedIn,
}: {
  isLoggedIn: boolean;
}) {
  const { location, setLocation, pickerOpen, setPickerOpen } = useLocationContext();
  const syncedUserRef = useRef(false);

  useEffect(() => {
    if (!isLoggedIn || location || syncedUserRef.current) return;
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
  }, [isLoggedIn, location, setLocation]);

  const displayText = formatLocationDisplay(location);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="location-selector-trigger"
        onClick={() => setPickerOpen(true)}
        className="h-10 sm:h-9 rounded-full border-border/80 bg-background/80 hover:bg-muted/70 gap-1.5 text-left px-2 sm:px-3 max-w-[120px] min-[375px]:max-w-[160px] sm:max-w-[260px]"
      >
        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          <span className="hidden sm:block text-[10px] text-muted-foreground leading-none">
            {location ? "Delivering services to" : "Service location"}
          </span>
          <span className="block truncate text-xs font-medium text-foreground">
            {displayText}
          </span>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </Button>

      <LocationPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        isLoggedIn={isLoggedIn}
      />
    </>
  );
}
