"use client";

import { useEffect, useState } from "react";
import {
  MapPin,
  Navigation,
  Map as MapIcon,
  PenSquare,
  Bookmark,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Pencil,
  Star,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { isValidIndianPinCode } from "@/lib/pincode";
import { formatCustomerAddress } from "@/lib/address";
import {
  AddressFormDialog,
  type SavedAddressItem,
} from "@/components/dashboard/saved-addresses-panel";
import { useLocationContext } from "./location-context";
import {
  InteractiveMapPicker,
  type ReverseGeocodedDraft,
} from "./interactive-map-picker";
import { toast } from "sonner";

type PickerTab = "saved" | "gps" | "map" | "manual";

interface ManualDraft {
  label: "Home" | "Work" | "Other";
  houseNumber: string;
  building: string;
  street: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  country: string;
  pinCode: string;
  saveToAccount: boolean;
}

const EMPTY_DRAFT: ManualDraft = {
  label: "Home",
  houseNumber: "",
  building: "",
  street: "",
  area: "",
  landmark: "",
  city: "",
  state: "",
  country: "India",
  pinCode: "",
  saveToAccount: true,
};

export function LocationPickerDialog({
  open,
  onOpenChange,
  isLoggedIn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLoggedIn: boolean;
}) {
  const { location, setLocation, clearLocation } = useLocationContext();
  const [tab, setTab] = useState<PickerTab>(isLoggedIn ? "saved" : "gps");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [editingSaved, setEditingSaved] = useState<SavedAddressItem | null>(null);
  const [addSavedOpen, setAddSavedOpen] = useState(false);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [draft, setDraft] = useState<ManualDraft>(EMPTY_DRAFT);
  const [pendingConfirmSource, setPendingConfirmSource] = useState<
    "gps" | "map" | "search" | "manual"
  >("manual");
  const [pinNeedsManualConfirm, setPinNeedsManualConfirm] = useState(false);
  const [submittingDraft, setSubmittingDraft] = useState(false);

  async function loadSavedAddresses() {
    if (!isLoggedIn) return;
    setLoadingSaved(true);
    try {
      const res = await fetch("/api/addresses");
      if (res.ok) {
        const data = await res.json();
        setSavedAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      }
    } finally {
      setLoadingSaved(false);
    }
  }

  useEffect(() => {
    if (!open || !isLoggedIn) return;
    const t = setTimeout(() => {
      void loadSavedAddresses();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isLoggedIn]);

  function applySavedAddress(addr: SavedAddressItem) {
    setLocation({
      pinCode: addr.pinCode,
      area: addr.street,
      city: addr.city,
      state: addr.state,
      label: addr.label || `${addr.city} - ${addr.pinCode}`,
      addressId: addr.id,
      source: "saved",
    });
    toast.success(`Location set to ${addr.label} (${addr.pinCode})`);
    onOpenChange(false);
  }

  async function handleSetDefaultSaved(addr: SavedAddressItem) {
    const res = await fetch(`/api/addresses/${addr.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      toast.success(`${addr.label} set as default address`);
      await loadSavedAddresses();
      applySavedAddress({ ...addr, isDefault: true });
    }
  }

  async function handleDeleteSaved(addr: SavedAddressItem) {
    const res = await fetch(`/api/addresses/${addr.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Address deleted");
      if (location?.addressId === addr.id) {
        clearLocation();
      }
      await loadSavedAddresses();
    }
  }

  function applyResolvedToDraft(
    resolved: ReverseGeocodedDraft,
    source: "gps" | "map" | "search"
  ) {
    setPendingConfirmSource(source);
    setPinNeedsManualConfirm(!resolved.pinCodeReliable || !resolved.pinCode);
    setDraft((prev) => ({
      ...prev,
      houseNumber: resolved.houseNumber || prev.houseNumber,
      street: resolved.street || resolved.area || prev.street,
      area: resolved.area || resolved.city || prev.area,
      city: resolved.city || prev.city,
      state: resolved.state || prev.state,
      country: resolved.country || "India",
      pinCode: resolved.pinCode || "",
    }));
    setTab("manual");
  }

  function handleDetectGps() {
    setGpsError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError(
        "Geolocation is not supported by this browser. Please select on the map or enter your address manually."
      );
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const res = await fetch(
            `/api/location/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
          );
          const data = await res.json();
          if (!res.ok || !data.location) {
            setGpsError(
              data.error ||
                "Detected your coordinates, but could not resolve your street address. Please enter your address and PIN code manually."
            );
            setPinNeedsManualConfirm(true);
            setPendingConfirmSource("gps");
            return;
          }
          const loc = data.location as ReverseGeocodedDraft;
          applyResolvedToDraft(loc, "gps");
          if (!loc.pinCodeReliable || !loc.pinCode) {
            toast.info("Location detected! Please enter or confirm your 6-digit PIN code.");
          } else {
            toast.success("Location detected! Review and confirm below.");
          }
        } catch {
          setGpsError(
            "Reverse geocoding failed. Please enter your address and PIN code manually."
          );
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Location permission was denied. You can choose your location on the map or enter it manually."
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            "Location detection timed out. Please try again, use the map, or enter manually."
          );
        } else {
          setGpsError(
            "Your GPS location is currently unavailable. Please use the map or enter your address manually."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function handleConfirmManualDraft(e: React.FormEvent) {
    e.preventDefault();
    const pin = draft.pinCode.trim();
    if (!isValidIndianPinCode(pin)) {
      toast.error("Please enter a valid 6-digit Indian PIN code (starting with 1-9).");
      return;
    }
    if (!draft.city.trim() || !draft.street.trim() || !draft.houseNumber.trim() || !draft.state.trim()) {
      toast.error("Please complete house/building number, street, city, and state.");
      return;
    }

    setSubmittingDraft(true);
    try {
      let savedId: string | undefined;
      if (isLoggedIn && draft.saveToAccount) {
        const res = await fetch("/api/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: draft.label,
            houseNumber: draft.houseNumber.trim(),
            building: draft.building.trim(),
            street: draft.street.trim(),
            landmark: draft.landmark.trim() || draft.area.trim(),
            city: draft.city.trim(),
            state: draft.state.trim(),
            country: draft.country.trim() || "India",
            pinCode: pin,
            isDefault: savedAddresses.length === 0,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Could not save address");
          return;
        }
        savedId = data.address?.id;
      }

      const areaText = draft.area.trim() || draft.street.trim();
      setLocation({
        pinCode: pin,
        area: areaText,
        city: draft.city.trim(),
        state: draft.state.trim(),
        label: draft.label || `${draft.city.trim()} - ${pin}`,
        ...(savedId ? { addressId: savedId } : {}),
        source: pendingConfirmSource,
      });
      toast.success(`Service location set to ${areaText}, ${draft.city.trim()} - ${pin}`);
      setPinNeedsManualConfirm(false);
      onOpenChange(false);
    } finally {
      setSubmittingDraft(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              Choose your service location
            </DialogTitle>
            <DialogDescription>
              Select a saved address, detect your GPS location, pick on the map, or enter your address manually.
            </DialogDescription>
          </DialogHeader>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-muted p-1">
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => setTab("saved")}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  tab === "saved" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Saved
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab("gps")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                tab === "gps" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              Current GPS
            </button>
            <button
              type="button"
              onClick={() => setTab("map")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                tab === "map" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Map & Search
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingConfirmSource("manual");
                setTab("manual");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                tab === "manual" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <PenSquare className="h-3.5 w-3.5" />
              Manual
            </button>
          </div>

          {/* Saved Addresses Tab */}
          {tab === "saved" && isLoggedIn && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Select a saved address for onsite services
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingSaved(null);
                    setAddSavedOpen(true);
                  }}
                >
                  + Add New Address
                </Button>
              </div>

              {loadingSaved ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground text-sm gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading saved addresses...
                </div>
              ) : savedAddresses.length === 0 ? (
                <div className="rounded-xl border border-dashed p-6 text-center space-y-2">
                  <p className="text-sm font-medium">No saved addresses yet</p>
                  <p className="text-xs text-muted-foreground">
                    Use GPS, pick on the map, or add an address manually.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {savedAddresses.map((addr) => {
                    const isSelected = location?.addressId === addr.id;
                    return (
                      <div
                        key={addr.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          isSelected ? "border-primary bg-primary/5" : "border-border/80"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => applySavedAddress(addr)}
                            className="text-left flex-1 space-y-1"
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="secondary">{addr.label}</Badge>
                              <span className="font-mono text-xs font-semibold">
                                {addr.pinCode}
                              </span>
                              {addr.isDefault && (
                                <Badge variant="outline" className="text-[10px] gap-1">
                                  <CheckCircle2 className="h-2.5 w-2.5 text-primary" /> Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {formatCustomerAddress(addr)}
                            </p>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            {!addr.isDefault && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                title="Set as default"
                                onClick={() => void handleSetDefaultSaved(addr)}
                                className="h-7 w-7"
                              >
                                <Star className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title="Edit address"
                              onClick={() => {
                                setEditingSaved(addr);
                                setAddSavedOpen(true);
                              }}
                              className="h-7 w-7"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title="Delete address"
                              onClick={() => void handleDeleteSaved(addr)}
                              className="h-7 w-7 text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* GPS Tab */}
          {tab === "gps" && (
            <div className="space-y-4 py-2">
              <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                    <Navigation className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">Detect your current location</p>
                    <p className="text-xs text-muted-foreground">
                      Your browser will ask for location permission. You can review and confirm the detected address and PIN code before applying it.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={gpsLoading}
                  className="w-full"
                >
                  {gpsLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Detecting your location...
                    </>
                  ) : (
                    <>
                      <Navigation className="mr-2 h-4 w-4" />
                      Use my current location
                    </>
                  )}
                </Button>
              </div>

              {gpsError && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{gpsError}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setTab("map")}
                    >
                      Choose on Map
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPendingConfirmSource("manual");
                        setTab("manual");
                      }}
                    >
                      Enter Manually
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Map & Search Tab */}
          {tab === "map" && (
            <InteractiveMapPicker
              onResolved={(resolved) => applyResolvedToDraft(resolved, "map")}
              onFallbackManual={() => {
                setPendingConfirmSource("manual");
                setTab("manual");
              }}
            />
          )}

          {/* Manual / Confirmation Tab */}
          {tab === "manual" && (
            <form onSubmit={handleConfirmManualDraft} className="space-y-3">
              {pinNeedsManualConfirm && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    We could not reliably determine your 6-digit Indian PIN code from the map/GPS. Please enter or confirm it below.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="loc-label">Label</Label>
                  <select
                    id="loc-label"
                    value={draft.label}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        label: e.target.value as "Home" | "Work" | "Other",
                      })
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="loc-pin">6-Digit Indian PIN Code *</Label>
                  <Input
                    id="loc-pin"
                    required
                    maxLength={6}
                    placeholder="e.g. 400071"
                    value={draft.pinCode}
                    onChange={(e) => setDraft({ ...draft, pinCode: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="loc-house">House / Building No. *</Label>
                  <Input
                    id="loc-house"
                    required
                    placeholder="e.g. 402, Sai Krupa"
                    value={draft.houseNumber}
                    onChange={(e) =>
                      setDraft({ ...draft, houseNumber: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="loc-street">Street / Locality *</Label>
                  <Input
                    id="loc-street"
                    required
                    placeholder="e.g. MG Road"
                    value={draft.street}
                    onChange={(e) => setDraft({ ...draft, street: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="loc-area">Area</Label>
                  <Input
                    id="loc-area"
                    placeholder="e.g. Chembur"
                    value={draft.area}
                    onChange={(e) => setDraft({ ...draft, area: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="loc-landmark">Landmark (optional)</Label>
                  <Input
                    id="loc-landmark"
                    placeholder="e.g. Near Metro Station"
                    value={draft.landmark}
                    onChange={(e) => setDraft({ ...draft, landmark: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="loc-city">City *</Label>
                  <Input
                    id="loc-city"
                    required
                    placeholder="e.g. Mumbai"
                    value={draft.city}
                    onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="loc-state">State *</Label>
                  <Input
                    id="loc-state"
                    required
                    placeholder="e.g. Maharashtra"
                    value={draft.state}
                    onChange={(e) => setDraft({ ...draft, state: e.target.value })}
                  />
                </div>
              </div>

              {isLoggedIn && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground pt-1 cursor-pointer">
                  <Checkbox
                    checked={draft.saveToAccount}
                    onCheckedChange={(checked) =>
                      setDraft({ ...draft, saveToAccount: Boolean(checked) })
                    }
                  />
                  Save this address to my account
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                {location && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      clearLocation();
                      onOpenChange(false);
                    }}
                  >
                    Clear Location
                  </Button>
                )}
                <Button type="submit" disabled={submittingDraft}>
                  {submittingDraft && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirm Location
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AddressFormDialog
        open={addSavedOpen}
        onOpenChange={setAddSavedOpen}
        initial={editingSaved}
        onSaved={(saved) => {
          void loadSavedAddresses();
          applySavedAddress(saved);
        }}
      />
    </>
  );
}
