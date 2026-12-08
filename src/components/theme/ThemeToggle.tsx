"use client";

import { useLayoutEffect, useState } from "react";
import { readTheme, THEME_KEY, type Theme } from "@/lib/theme";

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

export function ThemeToggle({ className }: { className?: string }) {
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
    <button
      type="button"
      className={className}
      onClick={toggle}
      aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
    >
      {theme === "dark" ? "☀" : "☾"}
    </button>
  );
}
