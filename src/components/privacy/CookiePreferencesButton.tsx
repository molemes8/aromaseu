"use client";

export const OPEN_COOKIE_PREFERENCES_EVENT = "aroma-seu:open-cookie-preferences";

export function CookiePreferencesButton() {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
        }
      }}
      className="text-left text-sm text-cafe transition-colors hover:text-oliva-profundo underline-offset-4 hover:underline"
    >
      Preferências de cookies
    </button>
  );
}
