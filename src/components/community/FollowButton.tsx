"use client";

import { UserCheck, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { followAction, unfollowAction } from "@/lib/community/actions";
import styles from "./community.module.css";

type Props = {
  userId: string;
  name: string;
  following: boolean;
  /** Called with the new state (also with the old one again if it failed). */
  onChange?: (following: boolean) => void;
  onError?: (message: string) => void;
  /** "icon": round button of the creator cards; "full": «Seguir» of the profile. */
  look?: "icon" | "full";
};

/** Follow / unfollow, updated at once and undone if the server says no. */
export function FollowButton({ userId, name, following, onChange, onError, look = "full" }: Props) {
  const [state, setState] = useState(following);
  const [pending, startTransition] = useTransition();

  // A new value from the server (after revalidation) wins.
  const [seen, setSeen] = useState(following);
  if (seen !== following) {
    setSeen(following);
    setState(following);
  }

  const toggle = () => {
    const next = !state;
    setState(next);
    onChange?.(next);
    startTransition(async () => {
      const result = await (next ? followAction(userId) : unfollowAction(userId));
      if (!result.ok) {
        setState(!next);
        onChange?.(!next);
        onError?.(result.error);
      }
    });
  };

  const label = state ? `Dejar de seguir a ${name}` : `Seguir a ${name}`;
  if (look === "icon") {
    return (
      <button type="button" className={styles.followIcon} aria-pressed={state} aria-label={label} title={label} onClick={toggle} disabled={pending}>
        {state ? <UserCheck size={15} /> : <UserPlus size={15} />}
      </button>
    );
  }
  return (
    <Button size="sm" variant={state ? "secondary" : "primary"} iconLeft={state ? <UserCheck size={15} /> : <UserPlus size={15} />} onClick={toggle} aria-pressed={state} aria-label={label} disabled={pending}>
      {state ? "Siguiendo" : "Seguir"}
    </Button>
  );
}
