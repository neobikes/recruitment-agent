import "server-only";
import { cookies } from "next/headers";
import type { Language } from "../lib/types.ts";
import { UI_LANGUAGE_COOKIE, UI_LANGUAGES } from "../lib/ui-text.ts";

const known = (chosen: unknown): Language | undefined => UI_LANGUAGES.find((language) => language === chosen);

/**
 * The language the visitor chose for the chat's screen, the door, `/start`, `/agent`, `/view` and `/docs`; until they
 * choose, the one the address asks for, and else Polish.
 */
export async function screenLanguage(asked?: unknown): Promise<Language> {
  return known((await cookies()).get(UI_LANGUAGE_COOKIE)?.value) ?? known(asked) ?? "pl";
}
