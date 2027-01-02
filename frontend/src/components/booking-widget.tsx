"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Zap, Loader2, AlertCircle, MapPin, Plus, CheckCircle2, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { isValidIndianPinCode } from "@/lib/pincode";
import { formatCurrency } from "@/lib/format";
import { formatCustomerAddress } from "@/lib/address";
import {
  AddressFormDialog,
  type SavedAddressItem,
} from "@/components/dashboard/saved-addresses-panel";
import { useLocationContext } from "@/components/location/location-context";
import { toast } from "sonner";

const TIME_SLOTS = [
  "09:00 AM",
  "10:30 AM",
  "12:00 PM",
  "02:00 PM",
  "03:30 PM",
  "05:00 PM",
];

export function BookingWidget({
  serviceId,
  deliveryType = "ONSITE",
  price,
  priceType,
  instantBooking,
  durationMinutes,
  effectivePinCodes = [],
  isLoggedIn,
}: {
  serviceId: string;
  deliveryType?: "REMOTE" | "ONSITE";
  price: number;
  priceType: string;
  instantBooking: boolean;
  durationMinutes: number;
  effectivePinCodes?: string[];
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const { location: selectedLocation } = useLocationContext();
  const [date, setDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    return tomorrow.toISOString().split("T")[0];
  });
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [serviceAddress, setServiceAddress] = useState("");
  const [servicePinCode, setServicePinCode] = useState("");
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrHouse, setAddrHouse] = useState("");
  const [addrBuilding, setAddrBuilding] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrLandmark, setAddrLandmark] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [saveAddressForFuture, setSaveAddressForFuture] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [useManualAddress, setUseManualAddress] = useState(false);
  const [addAddressOpen, setAddAddressOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [bookedHours, setBookedHours] = useState(() => Math.max(1, Math.round(durationMinutes / 60)));
  const [loading, setLoading] = useState(false);
  const [availLoading, setAvailLoading] = useState(false);
  const [availRefreshKey, setAvailRefreshKey] = useState(0);
  const [isHoliday, setIsHoliday] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    bookingNumber: string;
    status: string;
    totalPrice: number | string;
    startDate: string;
    timeSlot: string | null;
    serviceAddress?: string | null;
    servicePinCode?: string | null;
  } | null>(null);
  const [slotStates, setSlotStates] = useState<
    {
      timeSlot: string;
      available: boolean;
      availableCapacity?: number;
      eligibleCapacity?: number;
      reason?: string;
    }[]
  >(() => TIME_SLOTS.map((s) => ({ timeSlot: s, available: true })));

  const effectiveDuration = priceType === "HOURLY" ? bookedHours * 60 : durationMinutes;
  const displayTotal = priceType === "HOURLY" ? price * bookedHours : price;

  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;
    fetch("/api/addresses")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || !Array.isArray(d.addresses)) return;
        const list = d.addresses as SavedAddressItem[];
        setSavedAddresses(list);
        if (list.length > 0) {
          const matchingSelected = selectedLocation?.addressId
            ? list.find((a) => a.id === selectedLocation.addressId)
            : undefined;
          const def = matchingSelected || list.find((a) => a.isDefault) || list[0];
          setSelectedAddressId(def.id);
          setServicePinCode(def.pinCode);
          setServiceAddress(formatCustomerAddress(def));
          setUseManualAddress(false);
        } else {
          setUseManualAddress(true);
          if (selectedLocation?.pinCode) {
            setServicePinCode(selectedLocation.pinCode);
            if (!serviceAddress) {
              setServiceAddress(
                [selectedLocation.area, selectedLocation.city, selectedLocation.state]
                  .filter(Boolean)
                  .join(", ")
              );
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isLoggedIn, selectedLocation?.addressId]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setAvailLoading(true);
      const sp = new URLSearchParams({
        date,
        durationMinutes: String(effectiveDuration),
      });
      fetch(`/api/services/${serviceId}/availability?${sp.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d) return;
          setIsHoliday(Boolean(d.isHoliday));
          if (Array.isArray(d.slots)) {
            setSlotStates(d.slots);
            const firstAvailable = d.slots.find((s: { available: boolean }) => s.available);
            const currentStillValid = d.slots.some(
              (s: { timeSlot: string; available: boolean }) => s.timeSlot === timeSlot && s.available
            );
            if (!currentStillValid && firstAvailable) {
              setTimeSlot(firstAvailable.timeSlot);
            }
          }
        })
        .finally(() => {
          if (active) setAvailLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [serviceId, date, effectiveDuration, availRefreshKey]);

  const isRemote = deliveryType === "REMOTE";
  const trimmedPin = servicePinCode.trim();
  const pinOutOfArea =
    !isRemote &&
    effectivePinCodes.length > 0 &&
    trimmedPin.length === 6 &&
    !effectivePinCodes.includes(trimmedPin);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoggedIn) {
      toast.error("Please sign in to book this service.");
      router.push("/login");
      return;
    }

    const enteringManualOnsite =
      !isRemote && (useManualAddress || savedAddresses.length === 0);

    let finalSavedAddressId =
      !isRemote && !useManualAddress && selectedAddressId ? selectedAddressId : undefined;
    let finalServiceAddress = serviceAddress.trim();
    const finalPinCode = servicePinCode.trim();

    if (enteringManualOnsite) {
      if (!isValidIndianPinCode(finalPinCode)) {
        toast.error("Please enter a valid 6-digit Indian PIN code.");
        return;
      }
      const composed = [
        addrHouse.trim(),
        addrBuilding.trim(),
        addrStreet.trim(),
        addrLandmark.trim(),
        addrCity.trim(),
        addrState.trim(),
      ]
        .filter(Boolean)
        .join(", ");
      if (composed) {
        finalServiceAddress = composed;
      }

      if (saveAddressForFuture) {
        if (!addrHouse.trim() || !addrStreet.trim() || !addrCity.trim() || !addrState.trim()) {
          toast.error(
            "Please complete House/Flat, Street/Area, City, and State to save this address."
          );
          return;
        }
        const duplicate = savedAddresses.find(
          (a) =>
            a.pinCode === finalPinCode &&
            a.houseNumber.trim().toLowerCase() === addrHouse.trim().toLowerCase() &&
            a.street.trim().toLowerCase() === addrStreet.trim().toLowerCase()
        );
        if (duplicate) {
          finalSavedAddressId = duplicate.id;
          finalServiceAddress = formatCustomerAddress(duplicate);
        } else {
          const saveRes = await fetch("/api/addresses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              label: addrLabel || "Home",
              houseNumber: addrHouse.trim(),
              building: addrBuilding.trim() || undefined,
              street: addrStreet.trim(),
              landmark: addrLandmark.trim() || undefined,
              city: addrCity.trim(),
              state: addrState.trim(),
              country: "India",
              pinCode: finalPinCode,
              isDefault: savedAddresses.length === 0,
            }),
          });
          const saveData = await saveRes.json().catch(() => ({}));
          if (!saveRes.ok || !saveData.address) {
            toast.error(saveData.error || "Could not save address");
            return;
          }
          const created = saveData.address as SavedAddressItem;
          setSavedAddresses((prev) => [created, ...prev]);
          setSelectedAddressId(created.id);
          setUseManualAddress(false);
          finalSavedAddressId = created.id;
          finalServiceAddress = formatCustomerAddress(created);
        }
      }
    }

    setLoading(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId,
          startDate: date,
          timeSlot,
          ...(priceType === "HOURLY" ? { bookedHours } : {}),
          ...(finalSavedAddressId ? { savedAddressId: finalSavedAddressId } : {}),
          ...(!isRemote
            ? {
                serviceAddress: finalServiceAddress || undefined,
                servicePinCode: finalPinCode || undefined,
              }
            : {}),
          notes,
          issueDescription: issueDescription.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setAvailRefreshKey((k) => k + 1);
        }
        toast.error(data.error || "Could not complete booking");
        return;
      }

      setAvailRefreshKey((k) => k + 1);
      toast.success(
        instantBooking
          ? `Booking ${data.booking.bookingNumber} created! Proceed to payment in your dashboard.`
          : `Booking request ${data.booking.bookingNumber} sent to provider.`
      );
      setConfirmedBooking({
        bookingNumber: data.booking.bookingNumber,
        status: data.booking.status || "PENDING",
        totalPrice: data.booking.totalPrice ?? displayTotal,
        startDate: date,
        timeSlot,
        serviceAddress: !isRemote ? serviceAddress.trim() || null : null,
        servicePinCode: !isRemote ? servicePinCode.trim() || null : null,
      });
      router.refresh();
    } catch {
      toast.error("Network error while creating booking");
    } finally {
      setLoading(false);
    }
  }

  if (confirmedBooking) {
    return (
      <Card className="sticky top-24 shadow-lg border-primary/25 rounded-2xl">
        <CardHeader className="pb-4 border-b">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Booking request sent</CardTitle>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">
                Ref: {confirmedBooking.bookingNumber}
              </p>
            </div>
          </div>
          <div className="pt-2 flex flex-wrap gap-1.5">
            <Badge variant="secondary" className="text-xs">
              {confirmedBooking.status}
            </Badge>
            <Badge variant="outline" className="text-xs gap-1">
              {deliveryType === "REMOTE" ? <Globe className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
              {deliveryType}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-5 space-y-4">
          <div className="rounded-xl border bg-muted/40 p-3.5 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Date &amp; Slot</span>
              <span className="font-medium text-right tabular-nums">
                {confirmedBooking.startDate}{confirmedBooking.timeSlot ? ` · ${confirmedBooking.timeSlot}` : ""}
              </span>
            </div>
            {confirmedBooking.serviceAddress && (
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground shrink-0">Address</span>
                <span className="font-medium text-right text-xs">
                  {confirmedBooking.serviceAddress}
                  {confirmedBooking.servicePinCode ? ` (${confirmedBooking.servicePinCode})` : ""}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-1 border-t border-border/60">
              <span className="text-muted-foreground">Total Payable</span>
              <span className="font-bold tabular-nums">{formatCurrency(confirmedBooking.totalPrice)}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">What happens next</p>
            <p>1. The provider reviews your request and confirms availability.</p>
            <p>2. After confirmation, the provider assigns an eligible technician.</p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button className="w-full min-h-11" onClick={() => router.push("/dashboard?tab=bookings")}>
              View My Bookings
            </Button>
            <Button variant="outline" className="w-full min-h-11" onClick={() => router.push("/services")}>
              Browse More Services
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="py-0 gap-0 sticky top-24 rounded-xl border border-border bg-card shadow-xs overflow-hidden">
      <CardHeader className="space-y-3 border-b border-border px-5 py-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-xs text-muted-foreground block mb-0.5">
              {priceType === "STARTING_FROM"
                ? "Starting from"
                : priceType === "HOURLY"
                  ? "Estimated total"
                  : "Base service fee"}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums tracking-tight text-foreground">
              {formatCurrency(displayTotal)}
            </span>
            {priceType === "HOURLY" && (
              <span className="text-xs text-muted-foreground">
                {" "}
                ({formatCurrency(price)}/hr × {bookedHours}h)
              </span>
            )}
          </div>
          {instantBooking && priceType !== "STARTING_FROM" && (
            <Badge variant="secondary" className="gap-1 rounded-sm font-medium">
              <Zap className="h-3 w-3 text-primary" /> Instant Book
            </Badge>
          )}
        </div>
        {priceType === "STARTING_FROM" && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Estimate only — final quote is confirmed by the provider before payment.
          </p>
        )}
        <CardTitle className="text-xs font-normal text-muted-foreground flex items-center justify-between pt-1 border-t border-border/60">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> Estimated duration
          </span>
          <span className="font-medium text-foreground tabular-nums">
            {priceType === "HOURLY" ? bookedHours * 60 : durationMinutes} mins
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="p-5">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="booking-date" className="flex items-center gap-1.5 text-sm font-medium">
              <Calendar className="h-3.5 w-3.5 text-primary" /> Select Date
            </Label>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((offset) => {
                const d = new Date();
                d.setDate(d.getDate() + offset);
                const iso = d.toISOString().split("T")[0];
                const dayName = d.toLocaleDateString("en-IN", { weekday: "short" });
                const dayNum = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
                const selected = date === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setDate(iso)}
                    className={`min-h-[52px] p-1.5 rounded-md border text-center flex flex-col items-center justify-center transition-colors ${
                      selected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/40 text-foreground border-border hover:bg-muted"
                    }`}
                  >
                    <span className={`text-[11px] ${selected ? "text-primary-foreground/90" : "text-muted-foreground"}`}>
                      {dayName}
                    </span>
                    <span className="text-xs font-semibold tabular-nums">{dayNum}</span>
                  </button>
                );
              })}
            </div>
            <Input
              id="booking-date"
              type="date"
              value={date}
              min={new Date().toISOString().split("T")[0]}
              onChange={(e) => setDate(e.target.value)}
              required
              className="h-10 rounded-md border-border bg-background"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Select Time Slot</Label>
              {availLoading && <span className="text-[11px] text-muted-foreground">Checking availability...</span>}
            </div>
            {isHoliday && (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Provider is on holiday on {date}. Please select another date.</span>
              </div>
            )}
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
              {slotStates.map((s) => (
                <button
                  key={s.timeSlot}
                  type="button"
                  disabled={!s.available}
                  title={s.reason || ""}
                  onClick={() => setTimeSlot(s.timeSlot)}
                  className={`min-h-11 rounded-md border px-3 py-2 text-xs font-medium transition-colors text-left tabular-nums ${
                    !s.available
                      ? "opacity-45 cursor-not-allowed bg-muted/50 border-border line-through"
                      : timeSlot === s.timeSlot
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-muted/40 border-border hover:bg-muted text-foreground"
                  }`}
                >
                  <div>{s.timeSlot}</div>
                  {s.available &&
                    typeof s.availableCapacity === "number" &&
                    s.availableCapacity > 0 && (
                      <div className={`text-[10px] font-normal ${timeSlot === s.timeSlot ? "text-primary-foreground/85" : "text-muted-foreground"}`}>
                        {s.availableCapacity === 1
                          ? "1 slot left"
                          : `${s.availableCapacity} slots left`}
                      </div>
                    )}
                  {!s.available && s.reason && (
                    <div className="text-[10px] no-underline truncate text-muted-foreground">{s.reason}</div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {priceType === "HOURLY" && (
            <div className="space-y-1.5">
              <Label htmlFor="booked-hours">Billable Hours</Label>
              <select
                id="booked-hours"
                value={bookedHours}
                onChange={(e) => setBookedHours(Number(e.target.value))}
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-1 text-sm"
              >
                {[1, 2, 3, 4, 5, 6, 8].map((h) => (
                  <option key={h} value={h}>
                    {h} {h === 1 ? "hour" : "hours"} ({formatCurrency(price * h)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isRemote ? (
            <div className="flex items-start gap-2.5 rounded-md border border-sky-200 dark:border-sky-900 bg-sky-100/70 dark:bg-sky-950/60 p-3 text-xs text-sky-950 dark:text-sky-200">
              <Globe className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Remote Session</p>
                <p className="opacity-85">
                  No physical address or PIN code required for remote sessions.
                </p>
              </div>
            </div>
          ) : (
            <>
              {isLoggedIn && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> Saved Service Address
                </Label>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAddAddressOpen(true)}
                    className="h-7 px-2 text-xs gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add New
                  </Button>
                </div>
              </div>
              {savedAddresses.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {savedAddresses.map((addr) => {
                    const selected = !useManualAddress && selectedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setUseManualAddress(false);
                          setSelectedAddressId(addr.id);
                          setServicePinCode(addr.pinCode);
                          setServiceAddress(formatCustomerAddress(addr));
                        }}
                        className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border/70 hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span>{addr.label}</span>
                            {addr.isDefault && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 gap-0.5">
                                <CheckCircle2 className="h-2.5 w-2.5 text-primary" /> Default
                              </Badge>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            PIN {addr.pinCode}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                          {formatCustomerAddress(addr)}
                        </p>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setUseManualAddress(true);
                      setSelectedAddressId("");
                      setServicePinCode("");
                      setServiceAddress("");
                    }}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      useManualAddress
                        ? "border-primary bg-primary/10 font-medium"
                        : "border-border/70 text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    + Enter a one-time address instead
                  </button>
                </div>
              )}
            </div>
          )}

          {(!isLoggedIn || useManualAddress || savedAddresses.length === 0) && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="booking-pin">
                    Service PIN Code {effectivePinCodes.length > 0 ? "*" : "(Optional)"}
                  </Label>
                  <Input
                    id="booking-pin"
                    inputMode="numeric"
                    className="font-mono"
                    placeholder="6-digit Indian PIN"
                    maxLength={6}
                    required={effectivePinCodes.length > 0}
                    value={servicePinCode}
                    onChange={(e) => setServicePinCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-addr-label">Address Label</Label>
                  <select
                    id="booking-addr-label"
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-1 text-sm"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-house">House / Flat No.</Label>
                  <Input
                    id="booking-house"
                    placeholder="e.g. B-402"
                    value={addrHouse}
                    onChange={(e) => setAddrHouse(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-building">Building / Society</Label>
                  <Input
                    id="booking-building"
                    placeholder="Optional"
                    value={addrBuilding}
                    onChange={(e) => setAddrBuilding(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="booking-street">Street / Area / Locality</Label>
                  <Input
                    id="booking-street"
                    placeholder="e.g. Link Road, Andheri West"
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-landmark">Landmark</Label>
                  <Input
                    id="booking-landmark"
                    placeholder="Near..."
                    value={addrLandmark}
                    onChange={(e) => setAddrLandmark(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-city">City</Label>
                  <Input
                    id="booking-city"
                    placeholder="e.g. Mumbai"
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="booking-state">State</Label>
                  <Input
                    id="booking-state"
                    placeholder="e.g. Maharashtra"
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                  />
                </div>
              </div>
              {isLoggedIn && (
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                  <Checkbox
                    id="booking-save-address"
                    checked={saveAddressForFuture}
                    onCheckedChange={(v) => setSaveAddressForFuture(Boolean(v))}
                  />
                  <span>Save this address for future bookings</span>
                </label>
              )}
            </div>
          )}

          {effectivePinCodes.length > 0 && (
            <div className="rounded-lg border border-border/70 bg-muted/40 p-2.5 text-xs space-y-1">
              <p className="text-muted-foreground">
                Supported PIN codes:{" "}
                <span className="font-medium text-foreground">{effectivePinCodes.join(", ")}</span>
              </p>
                {pinOutOfArea && (
                <p className="font-medium text-destructive">
                  Unavailable in PIN {trimmedPin}. Please choose a supported PIN code.
                </p>
              )}
            </div>
          )}
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="booking-issue">Describe Your Technical Issue</Label>
            <Textarea
              id="booking-issue"
              rows={3}
              maxLength={2000}
              placeholder="Describe the problem, affected device/equipment, error messages, or symptoms..."
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Shared only with your provider and assigned technician. Do not include passwords, OTPs, or sensitive credentials.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booking-notes">Notes for Provider (Optional)</Label>
            <Textarea
              id="booking-notes"
              rows={2}
              placeholder="Any access instructions or scheduling preferences..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={loading || pinOutOfArea} className="w-full h-11">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...
              </>
            ) : instantBooking ? (
              "Book Instantly"
            ) : (
              "Request Booking"
            )}
          </Button>
        </form>
      </CardContent>
      <AddressFormDialog
        open={addAddressOpen}
        onOpenChange={setAddAddressOpen}
        onSaved={(addr) => {
          setSavedAddresses((prev) => {
            const cleared = addr.isDefault
              ? prev.map((a) => ({ ...a, isDefault: false }))
              : prev;
            return [addr, ...cleared.filter((a) => a.id !== addr.id)];
          });
          setUseManualAddress(false);
          setSelectedAddressId(addr.id);
          setServicePinCode(addr.pinCode);
          setServiceAddress(formatCustomerAddress(addr));
        }}
      />
    </Card>
  );
}
