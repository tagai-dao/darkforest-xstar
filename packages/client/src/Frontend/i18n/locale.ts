import english from "./en.json";

export type Language = "zh-CN" | "en";
const storageKey = "dfp.language";
const resumeKey = "dfp.resumeAfterLanguageChange";
const dictionary: Record<string, string> = english;

function savedLanguage(): Language {
  try {
    return typeof window !== "undefined" &&
      window.localStorage.getItem(storageKey) === "en"
      ? "en"
      : "zh-CN";
  } catch {
    return "zh-CN";
  }
}

// The language is set before the application modules initialize, including
// the documentation and its search index.
export const language = savedLanguage();

export function t(message: string, ...values: unknown[]): string {
  const text = language === "en" ? (dictionary[message] ?? message) : message;
  return values.length
    ? text.replace(/\{(\d+)\}/g, (token, index) =>
        Number(index) < values.length ? String(values[Number(index)]) : token,
      )
    : text;
}

export function changeLanguage(next: Language, resumeGame: boolean) {
  if (next === language) return true;
  try {
    window.localStorage.setItem(storageKey, next);
  } catch {
    return false;
  }
  if (resumeGame) reloadGame();
  else window.location.reload();
  return true;
}

/** Reload the page and go straight back into the current game. */
export function reloadGame() {
  try {
    window.sessionStorage.setItem(resumeKey, window.location.pathname);
  } catch {
    // Reloading still works without session storage.
  }
  window.location.reload();
}

export function shouldResumeGame(): boolean {
  try {
    const resume =
      window.sessionStorage.getItem(resumeKey) === window.location.pathname;
    if (resume) window.sessionStorage.removeItem(resumeKey);
    return resume;
  } catch {
    return false;
  }
}
