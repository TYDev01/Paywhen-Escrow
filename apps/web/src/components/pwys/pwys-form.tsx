import * as React from "react";
import { cn } from "@/lib/utils";

/** Dark-theme text input matching the .pwys landing styling. */
export const PwysInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn("pwys-input", className)} {...props} />
));
PwysInput.displayName = "PwysInput";

/** Labelled field with description + error, same API as the editorial Field. */
export function PwysField({
  label,
  htmlFor,
  description,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  description?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pwys-field">
      <label htmlFor={htmlFor} className="pwys-label">
        {label}
      </label>
      {children}
      {description && (
        <p id={`${htmlFor}-description`} className="pwys-field-desc">
          {description}
        </p>
      )}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="pwys-field-error">
          {error}
        </p>
      )}
    </div>
  );
}
