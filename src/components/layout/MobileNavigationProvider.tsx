"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type MobileNavigationContextValue = {
  open: boolean;
  openMenu: () => void;
  closeMenu: () => void;
};

const MobileNavigationContext = createContext<MobileNavigationContextValue | null>(null);

export function MobileNavigationProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const closeMenu = useCallback(() => setOpen(false), []);
  const openMenu = useCallback(() => setOpen(true), []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    const handleResize = () => {
      if (window.innerWidth >= 768) closeMenu();
    };

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    document.body.classList.add("mobile-drawer-open");
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      document.body.classList.remove("mobile-drawer-open");
    };
  }, [closeMenu, open]);

  return (
    <MobileNavigationContext.Provider value={{ open, openMenu, closeMenu }}>
      <div className={`mobile-navigation-shell${open ? " mobile-navigation-open" : ""}`}>
        {children}
        {open && (
          <button
            aria-label="Cerrar menú de navegación"
            className="mobile-navigation-overlay"
            onClick={closeMenu}
            tabIndex={-1}
            type="button"
          />
        )}
      </div>
    </MobileNavigationContext.Provider>
  );
}

export function useMobileNavigation() {
  const context = useContext(MobileNavigationContext);
  if (!context) {
    throw new Error("useMobileNavigation debe usarse dentro de MobileNavigationProvider.");
  }
  return context;
}
