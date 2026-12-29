import { styleKey } from "./style.ts";
import type { Language, Localized, Profile, Style, UiTexts } from "./types.ts";

// Pure: the chat, a client component, imports it. A text that names the candidate or speaks of the recruitment stands
// in `candidate/texts.ts`.

/** The languages of the screen, in the order of its switch. */
export const UI_LANGUAGES: readonly Language[] = ["pl", "en"];

/** Holds the language the visitor chose for the screen; the browser writes it. */
export const UI_LANGUAGE_COOKIE = "agent2_ui";

export const uiText: UiTexts = {
  missing_heading: { pl: "Czego nie wiem", en: "What I don't know" },
  sources_heading: { pl: "Źródła, dosłowne cytaty", en: "Sources, verbatim quotes in Polish" },
  quote: { pl: "Cytat", en: "Quote" },
  back_to_answer: { pl: "Wróć do odpowiedzi", en: "Back to the answer" },
  no_information: { pl: "Nie mam informacji na ten temat.", en: "I have no information about that." },
  unconfirmed: {
    pl: "Tej części nie umiem potwierdzić w tekście, który mam.",
    en: "I can't confirm this part in the text I have.",
  },
  data_link: { pl: "Dane i prawo sprzeciwu", en: "Data and the right to object (in Polish)" },
  data_short: { pl: "Dane", en: "Data" },
  send: { pl: "Wyślij", en: "Send" },
  field_label: { pl: "Pytanie do asystenta AI", en: "Question to the AI assistant" },
  concise: { pl: "Zwięźle: krótsze odpowiedzi", en: "Concise: shorter answers" },
  concise_on: { pl: "Zwięźle: włączone, odpowiedzi będą krótsze", en: "Concise: on, answers will be shorter" },
  concise_off: { pl: "Zwięźle: wyłączone", en: "Concise: off" },
  mind_name: { pl: "Na uwadze", en: "Mind" },
  mind: { pl: "Na uwadze: Twoja notatka dla asystenta", en: "Mind: your note to the assistant" },
  mind_heading: { pl: "Co mam mieć na uwadze?", en: "Mind · What should I keep in mind?" },
  mind_placeholder: { pl: "np. jestem CTO, mów technicznie", en: "e.g. I'm a CTO, be technical" },
  mind_repeat: {
    always: { pl: "always (przed każdą odpowiedzią)", en: "always (before every answer)" },
    once: { pl: "once (tylko przed następną)", en: "once (before the next answer only)" },
  },
  mind_effect: {
    pl: "Zmienia język, nacisk i szczegółowość. Faktów nie zmienia.",
    en: "It changes language, focus and depth. Not the facts.",
  },
  mind_full: { pl: "To już 300 znaków, więcej się nie zmieści.", en: "That is 300 characters, no more will fit." },
  mind_turn_on: { pl: "Włącz", en: "Turn on" },
  mind_change: { pl: "Zmień", en: "Change" },
  mind_turn_off: { pl: "Wyłącz", en: "Turn off" },
  restyle: { pl: "Pokaż ostatnią odpowiedź w tym stylu", en: "Show the last answer in this style" },
  restyling: { pl: "Przepisuję odpowiedź…", en: "Rewriting the answer…" },
  style_names: {
    plain: { pl: "Zwykły", en: "Standard" },
    concise: { pl: "Zwięźle", en: "Concise" },
    friendly: { pl: "Friendly", en: "Friendly" },
    both: { pl: "Zwięźle + friendly", en: "Concise + friendly" },
  },
  same_facts: { pl: "Te same fakty, inna forma.", en: "The same facts in another form." },
  same_words: { pl: "W tym stylu ta odpowiedź brzmi tak samo.", en: "In this style the answer reads the same." },
  listen: { pl: "Posłuchaj, głos AI", en: "Listen, AI voice" },
  pause_reading: { pl: "Wstrzymaj", en: "Pause" },
  resume_reading: { pl: "Słuchaj dalej", en: "Resume" },
  stop_reading: { pl: "Zakończ czytanie", en: "Stop reading" },
  preparing_voice: { pl: "Przygotowuję głos…", en: "Getting the voice ready…" },
  no_voice: {
    pl: { pl: "Ta przeglądarka nie ma polskiego głosu.", en: "This browser has no Polish voice." },
    en: { pl: "Ta przeglądarka nie ma angielskiego głosu.", en: "This browser has no English voice." },
  },
  reading_failed: {
    pl: "Nie udało się odczytać na głos. Spróbuj ponownie.",
    en: "Couldn't read it aloud. Try again.",
  },
  rate: { up: { pl: "Dobra odpowiedź", en: "Good answer" }, down: { pl: "Zła odpowiedź", en: "Bad answer" } },
  saved: { pl: "Zapisane", en: "Saved" },
  not_saved: { pl: "Nie zapisało się. Spróbuj ponownie.", en: "Not saved. Try again." },
  add_comment: { pl: "Dopisz, co było nie tak", en: "Add what was wrong" },
  comment_label: { pl: "Co było nie tak? (opcjonalnie)", en: "What was wrong? (optional)" },
  comment_full: { pl: "To już 500 znaków, więcej się nie zmieści.", en: "That is 500 characters, no more will fit." },
  dictate: { pl: "Dyktuj", en: "Dictate" },
  cancel: { pl: "Anuluj", en: "Cancel" },
  done: { pl: "Gotowe", en: "Done" },
  engine: { pl: "Silnik", en: "Engine" },
  engine_notices: {
    microsoft: {
      pl: "Głos idzie do Microsoftu, także do USA. Nagrania nie przechowuje.",
      en: "Your voice goes to Microsoft, including in the USA. It does not keep the recording.",
    },
    elevenlabs: {
      pl: "Głos idzie do ElevenLabs, także do USA. Może przechowywać nagranie.",
      en: "Your voice goes to ElevenLabs, including in the USA. It may keep the recording.",
    },
  },
  allow_microphone: {
    pl: "Zezwól na mikrofon w przeglądarce.",
    en: "Allow the microphone in your browser.",
  },
  ten_seconds_left: { pl: "Zostało 10 s.", en: "10 s left." },
  transcribing: { pl: "Zamieniam na tekst…", en: "Turning it into text…" },
  check_text: { pl: "Sprawdź tekst i wyślij.", en: "Check the text and send it." },
  other_engine: { pl: "Zamień drugim silnikiem: {engine}", en: "Use the other engine: {engine}" },
  dictation_faults: {
    microphone_blocked: {
      pl: "Przeglądarka blokuje mikrofon. Odblokuj go przy adresie strony albo napisz.",
      en: "Your browser blocks the microphone. Unblock it by the address bar, or type.",
    },
    no_microphone: { pl: "Nie widzę mikrofonu.", en: "I can't find a microphone." },
    nothing_heard: { pl: "Nic nie słychać na nagraniu.", en: "Nothing can be heard in the recording." },
    engine_failed: { pl: "{engine} teraz nie odpowiada.", en: "{engine} is not answering now." },
    recording_too_long: {
      pl: "Nagranie jest dłuższe niż 2 minuty.",
      en: "The recording is longer than 2 minutes.",
    },
    not_a_recording: {
      pl: "Przeglądarka nie odczytała nagrania.",
      en: "Your browser could not read the recording.",
    },
  },
  view: {
    conversations: { pl: "rozmowy", en: "conversations" },
    questions: { pl: "pytania", en: "questions" },
    questions_of: { pl: "pytań", en: "questions" },
    cost: { pl: "Koszt rozmów z tej listy", en: "Cost of the conversations listed" },
    cost_note: { pl: "opłata za model, z ponowionymi próbami", en: "model fees, including retries" },
    answer_cost: { pl: "koszt", en: "cost" },
    ratings: { pl: "oceny", en: "ratings" },
    rating: { pl: "Ocena", en: "Rating" },
    thumbs: { up: { pl: "kciuk w górę", en: "thumbs up" }, down: { pl: "kciuk w dół", en: "thumbs down" } },
    counted_thumbs: { up: { pl: "w górę", en: "up" }, down: { pl: "w dół", en: "down" } },
    channels: {
      web: { pl: "czat", en: "chat" },
      api: { pl: "program (API)", en: "program (API)" },
      mcp: { pl: "program (MCP)", en: "program (MCP)" },
      a2a: { pl: "program (A2A)", en: "program (A2A)" },
    },
    empty: {
      pl: "Nie ma jeszcze żadnej rozmowy. Pojawi się tu po pierwszej odpowiedzi, z czatu albo z programu.",
      en: "There is no conversation yet. One appears here after its first answer, from the chat or from a program.",
    },
    cut: { pl: "To najnowsze rozmowy; starszych tu nie ma.", en: "These are the newest conversations; older ones are not here." },
    gone: {
      pl: "Nie ma takiej rozmowy. Rozmowy znikają po 30 dniach.",
      en: "There is no such conversation. Conversations disappear after 30 days.",
    },
    heading: { pl: "Rozmowa z", en: "Conversation of" },
    back: { pl: "Wszystkie rozmowy", en: "All conversations" },
    newer: { pl: "nowsza", en: "newer" },
    older: { pl: "starsza", en: "older" },
    rewritten: { pl: "Ta sama odpowiedź, styl:", en: "The same answer, style:" },
    closed: {
      pl: "Tę stronę otwiera link do podglądu. Otwórz go jeszcze raz.",
      en: "This page opens from the link to the view. Open that link again.",
    },
  },
  retry: { pl: "Spróbuj ponownie", en: "Try again" },
  new_conversation: { pl: "Nowa rozmowa", en: "New conversation" },
  for_agent: { pl: "Dla agenta (API, MCP, A2A)", en: "For an agent (API, MCP, A2A)" },
  menu: { pl: "Menu", en: "Menu" },
  close: { pl: "Zamknij", en: "Close" },
  new_tab: { pl: "(otwiera się w nowej karcie)", en: "(opens in a new tab)" },
  language_switch: { pl: "Język", en: "Language" },
  talks: { pl: "Twoje rozmowy", en: "Your conversations" },
  talks_where: { pl: "W tej przeglądarce, do 30 dni", en: "In this browser, for up to 30 days" },
  sources: { pl: "Źródła", en: "Sources" },
  hide_sources: { pl: "Ukryj źródła", en: "Hide sources" },
  show_sources: { pl: "Pokaż źródła", en: "Show sources" },
  snow_off: { pl: "Wyłącz śnieg", en: "Turn snow off" },
  snow_on: { pl: "Włącz śnieg", en: "Turn snow on" },
  note: { pl: "Notatka", en: "Notes" },
  note_established: { pl: "Co wiadomo", en: "What we know" },
  note_limits: { pl: "Ograniczenia", en: "Limits" },
  note_empty: { pl: "(nic)", en: "(nothing)" },
  copy_note: { pl: "Kopiuj notatkę", en: "Copy the note" },
  copied: { pl: "Skopiowano", en: "Copied" },
  copy_failed: { pl: "Nie udało się skopiować.", en: "Copying failed." },
  show_token: { pl: "Pokaż token", en: "Show the token" },
  copy_all: { pl: "Kopiuj wszystko", en: "Copy everything" },
  opening: { pl: "Otwieram…", en: "Opening…" },
  link_wrong: {
    pl: "Ten link nie działa, pewnie jest ucięty. Skopiuj z maila cały, razem z częścią po #.",
    en: "This link doesn't work; it is probably cut off. Copy all of it from the e-mail, including the part after #.",
  },
  program_heading: { pl: "Jesteś programem?", en: "Are you a program?" },
  program_recipe: {
    pl: 'Wyślij POST /api/token z {"code": "<to, co stoi po # w linku do czatu>"}, a dostaniesz token. Link do podglądu tokenu nie daje. Dalej prowadzi /docs.',
    en: 'Send POST /api/token with {"code": "<what follows # in the link to the chat>"} and you get the token. The link to the view gives none. /docs takes you on.',
  },
  back_to_chat: { pl: "Wróć do czatu", en: "Back to the chat" },
  no_such_page: { pl: "Nie ma takiej strony.", en: "There is no such page." },
  door_link: {
    pl: "Otwórz link z maila albo wklej token.",
    en: "Open the link from the e-mail or paste a token.",
  },
  token_label: { pl: "Token", en: "Token" },
  enter: { pl: "Wejdź", en: "Enter" },
  errors: {
    try_later: {
      pl: "Nie udało się teraz odpowiedzieć. Spróbuj ponownie za chwilę.",
      en: "I couldn't answer just now. Try again in a moment.",
    },
    invalid_credential: {
      pl: "Ten token jest niepoprawny. Sprawdź, czy jest skopiowany w całości.",
      en: "This token is not valid. Check that you copied all of it.",
    },
    conversation_not_found: {
      pl: "Tej rozmowy już nie ma. Następne pytanie zacznie nową.",
      en: "This conversation is gone. The next question starts a new one.",
    },
    conversation_busy: {
      pl: "Poczekaj na odpowiedź na poprzednie pytanie.",
      en: "Wait for the answer to the previous question.",
    },
    message_too_long: {
      pl: "Pytanie jest za długie, najwyżej 2 000 znaków.",
      en: "The question is too long: 2,000 characters at most.",
    },
    mind_too_long: {
      pl: "Tekst w „Na uwadze” jest za długi, najwyżej 300 znaków.",
      en: "The text in Mind is too long: 300 characters at most.",
    },
    conversation_limit: {
      pl: "Ta rozmowa ma już 20 pytań. Zacznij nową.",
      en: "This conversation has 20 questions already. Start a new one.",
    },
    rate_limited: {
      pl: "Za dużo pytań naraz. Spróbuj ponownie za {s} s.",
      en: "Too many questions at once. Try again in {s} s.",
    },
  },
};

export function styleName(style: Style): Localized {
  return uiText.style_names[styleKey(style)];
}

/** Stands in the commands below where the token goes. */
export const TOKEN_PLACE = "<TOKEN>";

/** What a program is connected with, the same on `/docs` and, with the token in it, on `/agent`. */
export function accessCommands({ siteUrl, slug }: Pick<Profile, "siteUrl" | "slug">, message: string) {
  const header = `Authorization: Bearer ${TOKEN_PLACE}`;
  return {
    header,
    curl: `curl -X POST ${siteUrl}/api/chat \\
  -H "${header}" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify({ message })}'`,
    claudeCode: `claude mcp add --transport http ${slug} ${siteUrl}/api/mcp --header "${header}"`,
  };
}
