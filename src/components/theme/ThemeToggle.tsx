"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { readTheme, THEME_KEY, type Theme } from "@/lib/theme";

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

export function ThemeToggle({ className, size = 36, variant = "plain" }: { className?: string; size?: number; variant?: "glass" | "plain" }) {
  const [theme, setTheme] = useState<Theme>("light");

  // The inline script already set the attribute; this syncs React state and
  // restores the attribute after the dev-mode Strict Mode remount clears it.
  useLayoutEffect(() => {
    const saved = readTheme();
    applyTheme(saved);
    setTheme(saved); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // The theme just won't persist.
    }
  }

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
