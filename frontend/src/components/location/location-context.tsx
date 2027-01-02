"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  readLocationStorage,
  writeLocationCookieAndStorage,
  type SelectedLocation,
} from "@/lib/location-client";

const PROMPT_DISMISSED_SESSION_KEY = "crescent_location_prompt_dismissed";

interface LocationContextValue {
  location: SelectedLocation | null;
  hydrated: boolean;
  setLocation: (loc: SelectedLocation, options?: { refresh?: boolean }) => void;
  clearLocation: () => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  firstVisitOpen: boolean;
  setFirstVisitOpen: (open: boolean) => void;
  dismissFirstVisitPrompt: () => void;
  isPromptDismissedInSession: () => boolean;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [location, setLocationState] = useState<SelectedLocation | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [firstVisitOpen, setFirstVisitOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const stored = readLocationStorage();
      if (stored) {
        setLocationState(stored);
        // Ensure cookie is synced with localStorage for SSR
        writeLocationCookieAndStorage(stored);
      }
      setHydrated(true);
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

  function dismissFirstVisitPrompt() {
    setFirstVisitOpen(false);
    try {
      window.sessionStorage.setItem(PROMPT_DISMISSED_SESSION_KEY, "1");
    } catch {
      // ignore sessionStorage errors
    }
  }

  function isPromptDismissedInSession(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(PROMPT_DISMISSED_SESSION_KEY) === "1";
    } catch {
      return false;
    }
  }

  return (
    <LocationContext.Provider
      value={{
        location,
        hydrated,
        setLocation,
        clearLocation,
        pickerOpen,
        setPickerOpen,
        firstVisitOpen,
        setFirstVisitOpen,
        dismissFirstVisitPrompt,
        isPromptDismissedInSession,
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
