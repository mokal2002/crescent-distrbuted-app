"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  readLocationStorage,
  writeLocationCookieAndStorage,
  type SelectedLocation,
} from "@/lib/location-client";

interface LocationContextValue {
  location: SelectedLocation | null;
  setLocation: (loc: SelectedLocation, options?: { refresh?: boolean }) => void;
  clearLocation: () => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [location, setLocationState] = useState<SelectedLocation | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const stored = readLocationStorage();
      if (stored) {
        setLocationState(stored);
        // Ensure cookie is synced with localStorage for SSR
        writeLocationCookieAndStorage(stored);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  function setLocation(loc: SelectedLocation, options?: { refresh?: boolean }) {
    setLocationState(loc);
    writeLocationCookieAndStorage(loc);
    if (options?.refresh !== false) {
      router.refresh();
    }
  }

  function clearLocation() {
    setLocationState(null);
    writeLocationCookieAndStorage(null);
    router.refresh();
  }

  return (
    <LocationContext.Provider
      value={{
        location,
        setLocation,
        clearLocation,
        pickerOpen,
        setPickerOpen,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationContext(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error("useLocationContext must be used inside LocationProvider");
  }
  return ctx;
}
