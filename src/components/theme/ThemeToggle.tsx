"use client";

import { Moon, Sun } from "lucide-react";
import { useCallback, useLayoutEffect, useState } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { readTheme, THEME_KEY, type Theme } from "@/lib/theme";

const CHANGE_EVENT = "tucan-theme-change";

const currentTheme = (): Theme => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Current theme and a toggle; every user of the hook stays in sync. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>("light");

  // The inline script already set the attribute; this syncs React state and
  // restores the attribute after the dev-mode Strict Mode remount clears it.
  useLayoutEffect(() => {
    const saved = readTheme();
    applyTheme(saved);
    setTheme(saved); // eslint-disable-line react-hooks/set-state-in-effect
    const sync = () => setTheme(currentTheme());
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // The theme just won't persist.
    }
    setTheme(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { theme, toggle };
}

export function ThemeToggle({ className, size = 36, variant = "plain" }: { className?: string; size?: number; variant?: "glass" | "plain" }) {
  const { theme, toggle } = useTheme();

  return (
    <IconButton
      label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      className={className}
      size={size}
      variant={variant}
      onClick={toggle}
    >
      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </IconButton>
  );
}
