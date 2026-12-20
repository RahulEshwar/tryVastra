// Browser storage only remembers where the user left off (their saree, their choices).
// Everything works without it: it can be unavailable, for example in a private window.

const key = (name: string) => `tryvastra.${name}`;

export function loadSetting(name: string): string | null {
  try {
    return localStorage.getItem(key(name));
  } catch {
    return null;
  }
}

/** Save a value, or remove it when null. */
export function saveSetting(name: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key(name), value);
    else localStorage.removeItem(key(name));
  } catch {
    // storage unavailable
  }
}
