export type Theme = "light" | "dark";

// Same key as the vanilla app, so the saved choice carries over.
export const THEME_KEY = "tucan-theme";

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

// Runs in <head> before the first paint, so a dark theme never flashes light.
export const themeScript = `(function(){try{document.documentElement.setAttribute("data-theme",localStorage.getItem("${THEME_KEY}")==="dark"?"dark":"light")}catch(e){}})()`;
