"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { PasswordStrength } from "./PasswordStrength";
import { TextField, type TextFieldProps } from "./TextField";
import styles from "./PasswordField.module.css";

type Props = Omit<TextFieldProps, "type" | "endAdornment" | "footer"> & {
  /** Show the 4-bar strength meter under the field (sign-up, new password). */
  showStrength?: boolean;
};

export function PasswordField({ showStrength, icon = <Lock size={16} />, onChange, minLength = 8, ...rest }: Props) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");

  return (
    <TextField
      {...rest}
      icon={icon}
      minLength={minLength}
      type={visible ? "text" : "password"}
      onChange={(event) => {
        setValue(event.target.value);
        onChange?.(event);
      }}
      endAdornment={
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      }
      footer={showStrength ? <PasswordStrength value={value} minLength={Number(minLength)} /> : undefined}
    />
  );
}
