import "server-only";
import { cookies } from "next/headers";
import type { Language } from "../lib/types.ts";
import { UI_LANGUAGE_COOKIE, UI_LANGUAGES } from "../lib/ui-text.ts";

/** The language the visitor chose for the chat's screen, the door, `/start`, `/agent` and `/view`; Polish until they choose. */
export async function screenLanguage(): Promise<Language> {
  const chosen = (await cookies()).get(UI_LANGUAGE_COOKIE)?.value;
  return UI_LANGUAGES.find((language) => language === chosen) ?? "pl";
}
