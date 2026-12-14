export type Theme = "light" | "dark";
export const accents = ["orange", "cobalt", "jade", "violet", "rose", "playstation", "switch", "xbox", "pink"] as const;
export type Accent = (typeof accents)[number];
export const darkQuery = "(prefers-color-scheme: dark)";

export function savedTheme(): Theme | undefined {
  try {
    const value = localStorage.getItem("brief-theme");
    if (value === "light" || value === "dark") return value;
  } catch {
    /* Storage is optional. */
  }
}
export function storedTheme(): Theme {
  return savedTheme() ?? (window.matchMedia?.(darkQuery).matches ? "dark" : "light");
}
export function storedAccent(): Accent {
  try {
    const value = localStorage.getItem("brief-accent");
    if (accents.includes(value as Accent)) return value as Accent;
  } catch {
    /* Storage is optional. */
  }
  return "orange";
}

export function savePreference(key: "brief-accent" | "brief-theme", value: Accent | Theme) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Keep the local choice for this tab. */
  }
}
