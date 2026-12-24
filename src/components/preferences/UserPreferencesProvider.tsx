"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type ColorTheme = "light" | "dark" | "system";
export type TableDensity = "comfortable" | "compact";

type UserPreferences = {
  theme: ColorTheme;
  density: TableDensity;
  sidebarCollapsed: boolean;
  setTheme: (theme: ColorTheme) => void;
  setDensity: (density: TableDensity) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
};

const UserPreferencesContext = createContext<UserPreferences | null>(null);
const preferenceEvent = "fstack-preferences-change";

function isColorTheme(value: string | null): value is ColorTheme {
  return value === "light" || value === "dark" || value === "system";
}

function isTableDensity(value: string | null): value is TableDensity {
  return value === "comfortable" || value === "compact";
}

function subscribePreferences(callback: () => void) {
  window.addEventListener(preferenceEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(preferenceEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): ColorTheme {
  const value = localStorage.getItem("fstack-theme");
  return isColorTheme(value) ? value : "system";
}

function getDensitySnapshot(): TableDensity {
  const value = localStorage.getItem("fstack-table-density");
  return isTableDensity(value) ? value : "comfortable";
}

function getSidebarSnapshot() {
  return localStorage.getItem("fstack-sidebar-collapsed") === "true";
}

function getServerThemeSnapshot(): ColorTheme {
  return "system";
}

function getServerDensitySnapshot(): TableDensity {
  return "comfortable";
}

function getServerSidebarSnapshot() {
  return false;
}

function setPreference(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(preferenceEvent));
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribePreferences,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const density = useSyncExternalStore(
    subscribePreferences,
    getDensitySnapshot,
    getServerDensitySnapshot,
  );
  const sidebarCollapsed = useSyncExternalStore(
    subscribePreferences,
    getSidebarSnapshot,
    getServerSidebarSnapshot,
  );

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      root.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && mediaQuery.matches),
      );
    };

    applyTheme();
    if (theme !== "system") return;

    mediaQuery.addEventListener("change", applyTheme);
    return () => mediaQuery.removeEventListener("change", applyTheme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("compact-tables", density === "compact");
    root.classList.toggle("sidebar-collapsed", sidebarCollapsed);
  }, [density, sidebarCollapsed]);

  const preferences: UserPreferences = {
    theme,
    density,
    sidebarCollapsed,
    setTheme: (value) => setPreference("fstack-theme", value),
    setDensity: (value) => setPreference("fstack-table-density", value),
    setSidebarCollapsed: (value) =>
      setPreference("fstack-sidebar-collapsed", String(value)),
  };

  return (
    <UserPreferencesContext.Provider value={preferences}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const preferences = useContext(UserPreferencesContext);
  if (!preferences) {
    throw new Error("useUserPreferences debe usarse dentro de UserPreferencesProvider.");
  }
  return preferences;
}
