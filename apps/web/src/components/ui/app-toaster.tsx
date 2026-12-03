"use client";

import { useEffect, useState } from "react";
import { Toaster } from "sonner";

/**
 * Global toast host. Follows the app's own `.dark` class (set by the theme
 * toggles), not just the OS preference, so toasts always match the page.
 */
export function AppToaster() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(root.classList.contains("dark") ? "dark" : "light");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <Toaster
      theme={theme}
      position="top-center"
      richColors
      closeButton
      duration={4500}
      toastOptions={{ style: { fontFamily: "var(--font-sans, inherit)" } }}
    />
  );
}
