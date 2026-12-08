import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "@/lib/cx";
import glass from "./glass.module.css";

type Props = HTMLAttributes<HTMLElement> & {
  strength?: "soft" | "strong" | "panel";
  radius?: number;
  as?: "div" | "section" | "article" | "aside";
};

// A frosted-glass container: soft for small floating bits, strong for the auth
// card and dialogs, panel for the app screens (sidebar, cards).
export function GlassPanel({ strength = "soft", radius = 24, as: Tag = "div", className, style, ...rest }: Props) {
  const merged: CSSProperties = { borderRadius: radius, ...style };
  return <Tag className={cx(glass[strength], className)} style={merged} {...rest} />;
}
