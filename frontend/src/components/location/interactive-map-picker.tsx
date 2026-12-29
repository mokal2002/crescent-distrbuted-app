"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import "leaflet/dist/leaflet.css";

export interface ReverseGeocodedDraft {
  houseNumber: string;
  street: string;
  area: string;
  city: string;
  state: string;
  country: string;
  pinCode: string;
  pinCodeReliable: boolean;
  displayName: string;
}

export function InteractiveMapPicker({
  onResolved,
  onFallbackManual,
}: {
  onResolved: (draft: ReverseGeocodedDraft) => void;
  onFallbackManual: () => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lon: number }>({
    lat: 19.076,
    lon: 72.8777,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    Array<{
      displayName: string;
      houseNumber: string;
      street: string;
      area: string;
      city: string;
      state: string;
      country: string;
      pinCode: string | null;
      pinCodeReliable: boolean;
      lat: number;
      lon: number;
    }>
  >([]);
  const [resolving, setResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;
      const L = await import("leaflet");
      if (cancelled || !mapContainerRef.current) return;

      const tileUrl =
        process.env.NEXT_PUBLIC_MAP_TILE_URL ||
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
      const attribution =
        process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
        "&copy; OpenStreetMap contributors";

      const map = L.map(mapContainerRef.current, {
        center: [coords.lat, coords.lon],
        zoom: 12,
      });

      L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);

      const pinIcon = L.divIcon({
        className: "crescent-map-pin",
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:linear-gradient(135deg,#db2777,#7c3aed);border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);"></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([coords.lat, coords.lon], {
        draggable: true,
        icon: pinIcon,
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        setCoords({ lat: Number(pos.lat.toFixed(6)), lon: Number(pos.lng.toFixed(6)) });
      });

      map.on("click", (ev: import("leaflet").LeafletMouseEvent) => {
        const nextLat = Number(ev.latlng.lat.toFixed(6));
        const nextLon = Number(ev.latlng.lng.toFixed(6));
        marker.setLatLng([nextLat, nextLon]);
        setCoords({ lat: nextLat, lon: nextLon });
      });

      mapInstanceRef.current = map;
      markerRef.current = marker;
    }

    void initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/location/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Address search failed. You can enter your address manually.");
        setSearchResults([]);
        return;
      }
      setSearchResults(data.results || []);
      if (!data.results?.length) {
        setErrorMsg("No matching locations found. Try moving the map pin or entering manually.");
      }
    } catch {
      setErrorMsg("Address search unavailable. Please enter your address manually.");
    } finally {
      setSearching(false);
    }
  }

  function selectSearchResult(item: (typeof searchResults)[number]) {
    setCoords({ lat: item.lat, lon: item.lon });
    setSearchResults([]);
    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.setView([item.lat, item.lon], 15);
      markerRef.current.setLatLng([item.lat, item.lon]);
    }
    onResolved({
      houseNumber: item.houseNumber || "",
      street: item.street || item.area || "",
      area: item.area || "",
      city: item.city || "",
      state: item.state || "",
      country: item.country || "India",
      pinCode: item.pinCode || "",
      pinCodeReliable: item.pinCodeReliable,
      displayName: item.displayName,
    });
  }

  async function handleConfirmPin() {
    setResolving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/location/reverse?lat=${encodeURIComponent(coords.lat)}&lon=${encodeURIComponent(coords.lon)}`
      );
      const data = await res.json();
      if (!res.ok || !data.location) {
        setErrorMsg(
          data.error ||
            "Could not resolve address from this map pin. Please enter your address and PIN code manually."
        );
        return;
      }
      const loc = data.location;
      onResolved({
        houseNumber: loc.houseNumber || "",
        street: loc.street || loc.area || "",
        area: loc.area || "",
        city: loc.city || "",
        state: loc.state || "",
        country: loc.country || "India",
        pinCode: loc.pinCode || "",
        pinCodeReliable: Boolean(loc.pinCodeReliable),
        displayName: loc.displayName || "",
      });
    } catch {
      setErrorMsg(
        "Reverse geocoding failed. Please enter your address and PIN code manually."
      );
    } finally {
      setResolving(false);
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSearch} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search area, street, or landmark in India..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8"
          />
        </div>
        <Button type="submit" size="sm" disabled={searching || searchQuery.trim().length < 2}>
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
        </Button>
      </form>

      {searchResults.length > 0 && (
        <div className="max-h-36 overflow-y-auto rounded-lg border bg-card divide-y">
          {searchResults.map((item, idx) => (
            <button
              key={`${item.lat}-${item.lon}-${idx}`}
              type="button"
              onClick={() => selectSearchResult(item)}
              className="w-full px-3 py-2 text-left text-xs hover:bg-muted/60 transition-colors flex items-start gap-2"
            >
              <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
              <span className="line-clamp-2">{item.displayName}</span>
            </button>
          ))}
        </div>
      )}

      <div
        ref={mapContainerRef}
        data-testid="interactive-map-container"
        className="h-56 w-full rounded-xl border overflow-hidden bg-muted z-0"
      />

      <p className="text-[11px] text-muted-foreground">
        Click anywhere on the map or drag the marker to adjust your pin, then confirm below.
      </p>

      {errorMsg && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onFallbackManual}
            className="h-7 text-xs shrink-0"
          >
            Enter Manually
          </Button>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" onClick={handleConfirmPin} disabled={resolving} className="w-full sm:w-auto">
          {resolving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Confirm Pin Location
        </Button>
      </div>
    </div>
  );
}
