"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function PasswordField() {
  const [visible, setVisible] = useState(false);
  const label = visible ? "Nascondi password" : "Mostra password";
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div className="relative">
        <input id="password" name="password" type={visible ? "text" : "password"} required autoComplete="current-password" className="!h-10 w-full !pr-11" />
        <button type="button" onClick={() => setVisible((v) => !v)} aria-label={label} aria-pressed={visible} title={label} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-fg">
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}
