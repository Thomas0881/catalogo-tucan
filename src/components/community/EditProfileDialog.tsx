"use client";

import { AtSign, Globe, MapPin, PenLine, User } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/TextField";
import { updateProfileAction } from "@/lib/community/actions";
import { cleanUsername, LIMITS, websiteLabel, type ProfileInput } from "@/lib/community/profile";
import styles from "./community.module.css";

type Props = {
  open: boolean;
  onClose: () => void;
  profile: ProfileInput;
  /** After saving, with the (maybe new) username. */
  onSaved: (username: string) => void;
};

/** «Editar perfil»: public fields and privacy (correo visible, perfil público). */
export function EditProfileDialog({ open, onClose, profile, onSaved }: Props) {
  const [form, setForm] = useState<ProfileInput>(profile);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  // Each opening starts from the saved profile.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm({ ...profile, website: profile.website ? websiteLabel(profile.website) : "" });
      setError("");
    }
  }

  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const save = () =>
    startSaving(async () => {
      setError("");
      const result = await updateProfileAction(form);
      if (!result.ok) return setError(result.error);
      onSaved(result.value);
    });

  return (
    <Dialog open={open} onClose={onClose} title="Editar perfil" icon={<PenLine size={24} />} confirmLabel="Guardar cambios" loading={saving} onConfirm={save}>
      <div className={styles.form}>
        {error && <Alert tone="error">{error}</Alert>}
        <div className={styles.formRow}>
          <TextField label="Nombre" icon={<User size={16} />} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={LIMITS.name} required autoFocus />
          <TextField
            label="Usuario"
            icon={<AtSign size={16} />}
            value={form.username}
            onChange={(e) => set("username", cleanUsername(e.target.value))}
            hint={`Tu enlace: /u/${form.username || "usuario"}`}
            minLength={3}
            maxLength={30}
            required
          />
        </div>
        <TextField label="A qué te dedicas" placeholder="Diseñadora editorial, Marketing farmacia…" value={form.headline} onChange={(e) => set("headline", e.target.value)} maxLength={LIMITS.headline} />
        <div className={styles.formRow}>
          <TextField label="Ubicación" icon={<MapPin size={16} />} placeholder="Lima, Perú" value={form.location} onChange={(e) => set("location", e.target.value)} maxLength={LIMITS.location} />
          <TextField label="Sitio web" icon={<Globe size={16} />} placeholder="tusitio.com" inputMode="url" value={form.website} onChange={(e) => set("website", e.target.value)} maxLength={LIMITS.website} />
        </div>
        <label className={styles.textarea}>
          Bio
          <textarea value={form.bio} onChange={(e) => set("bio", e.target.value)} maxLength={LIMITS.bio} placeholder="Cuéntale a la comunidad qué publicas." />
          <span className={styles.hint}>
            {form.bio.length}/{LIMITS.bio}
          </span>
        </label>
        <Checkbox label="Perfil público: aparezco en Comunidad y cualquiera con sesión puede ver mi perfil" checked={form.isPublic} onChange={(e) => set("isPublic", e.target.checked)} />
        <Checkbox label="Mostrar mi correo en mi perfil (y permitir que me busquen por él)" checked={form.showEmail} onChange={(e) => set("showEmail", e.target.checked)} />
      </div>
    </Dialog>
  );
}
