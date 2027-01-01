import { candidate } from "../../candidate/index.ts";
import type { AgentErrorCode } from "../../lib/errors.ts";
import { LINK_DAY_CAP_MICRO_USD } from "../../lib/keys.ts";
import { CONVERSATION_MAX_TURNS, DAY_LIMIT, MESSAGE_MAX_CHARS, MIND_MAX_CHARS, MINUTE_LIMIT } from "../../lib/limits.ts";
import type { AnswerPayload, Language, PerLanguage } from "../../lib/types.ts";
import { accessCommands, uiText } from "../../lib/ui-text.ts";

// What `/docs` says of every candidate's assistant; the rest is in `candidate/docs.ts`. In a line `[label](url)` is a link
// and what stands between two ` is code.

const { profile } = candidate;
const { siteUrl } = profile;
const { header } = accessCommands(profile, "");

export const MCP_URL = `${siteUrl}/api/mcp`;
export const A2A_URL = `${siteUrl}/api/a2a`;
export const CARD_PATH = "/.well-known/agent-card.json";

function dayCapIn(locale: string): string {
  return `${(LINK_DAY_CAP_MICRO_USD / 1_000_000).toLocaleString(locale, { minimumFractionDigits: 2 })} USD`;
}
const CAP: PerLanguage<string> = { pl: dayCapIn("pl-PL"), en: dayCapIn("en-GB") };

/** The sections by their ids, in their order: `#dane` is the address other pages link to. */
export const SECTIONS = ["wyniki", "dzialanie", "dostep", "rest", "styl", "mcp", "a2a", "limity", "bledy", "dane", "sprzeciw"] as const;
export type SectionId = (typeof SECTIONS)[number];

interface PageTexts {
  contents: string;
  headings: Record<SectionId, string>;
  /** Over what did not come out of the measurement. */
  faults: string;
  /** Two ways to get in; the third, `access_by_code`, stands over its command. */
  access: readonly string[];
  access_by_code: string;
  /** Stands in the command where the code of a link goes. */
  code_place: string;
  access_states: string;
  access_header: string;
  rest: string;
  part_heading: string;
  part: string;
  estimate_heading: string;
  estimate: string;
  fields_heading: string;
  /** Holds `{fields}`: those an earlier version did not have. */
  new_fields: string;
  field: string;
  meaning: string;
  fields: Record<keyof AnswerPayload, string>;
  manner: string;
  manner_fields: readonly string[];
  manner_once: string;
  /** What a visitor may write into `mind`. */
  manner_example: string;
  manner_repeated: string;
  manner_elsewhere: string;
  mcp: string;
  tools_heading: string;
  mcp_last: string;
  a2a: string;
  a2a_method: string;
  a2a_client: string;
  limits: readonly string[];
  errors: string;
  errors_of_protocol: string;
  status: string;
  error: string;
  error_meanings: Record<AgentErrorCode, string>;
  /** Over the notice, where the page is a translation; null where it is the original. */
  binding: string | null;
}

const pl: PageTexts = {
  contents: "Spis treści",
  headings: {
    wyniki: "Wyniki testów",
    dzialanie: "Jak działa i ile kosztuje",
    dostep: "Dostęp",
    rest: "REST",
    styl: "concise i mind",
    mcp: "MCP",
    a2a: "A2A",
    limity: "Limity",
    bledy: "Błędy",
    dane: "Informacja o danych",
    sprzeciw: "Prawo sprzeciwu",
  },
  faults: "Co nie wyszło",
  access: [
    `Czat w przeglądarce: otwórz link z maila albo wklej token na [${siteUrl}](/).`,
    `Token dla programu: po wejściu z linku pokaże go strona [${uiText.for_agent.pl}](/agent).`,
  ],
  access_by_code: "Program, który ma sam link, dostanie token bez przeglądarki:",
  code_place: "<to, co stoi po # w linku do czatu>",
  access_states:
    "Odpowiedź ma `state`: `revealed` z tokenem w `agent_token`, `used_up` albo `expired`. Każde wydanie tokenu zużywa jedno z pokazań linku, a `remaining` mówi, ile ich zostało.",
  access_header: `Token wysyłasz w nagłówku \`${header}\`. Na tej stronie nie ma żadnego tokenu.`,
  rest: `\`POST ${siteUrl}/api/chat\`, pełny opis: [/openapi.json](/openapi.json).`,
  part_heading: "Odpowiedź na część pytania",
  part: "Część, na którą zatwierdzony tekst nie odpowiada, stoi osobno w `missing`.",
  estimate_heading: "Szacunek",
  estimate:
    "Zapytany o pracę, asystent może oszacować. Szacunek stoi w tej samej odpowiedzi, w osobnym polu i z podpisem, a cytaty, na których się opiera, są w `sources`.",
  fields_heading: "Pola odpowiedzi",
  new_fields: "Nowe względem poprzedniej wersji: {fields}. Pozostałe nazywają się tak samo jak w niej.",
  field: "Pole",
  meaning: "Znaczenie",
  fields: {
    status:
      "answered: choć jedna część pytania ma odpowiedź, to, o co pytano, jest w links albo asystent dopytuje; unknown: żadna część nie ma odpowiedzi, bo nie ma jej w tekście albo asystent ją pominął i mówi o tym w text; declined: samo stałe zdanie, które niczego z pytania nie daje, na przykład powitanie, odmowa albo temat na rozmowę z kandydatem.",
    text: "Cała odpowiedź zwykłym tekstem.",
    sources:
      "Dosłowne cytaty z zatwierdzonego tekstu, na których stoi odpowiedź: numer części, jej tytuł i cytat; w odpowiedzi po angielsku cytat jest tłumaczeniem, a original polskim zdaniem.",
    conversation_id: "Wyślij je z następną wiadomością, żeby kontynuować rozmowę.",
    language: "Język odpowiedzi: pl albo en.",
    missing: "Części pytania, na które tekst nie odpowiada. Pusta lista, gdy takich nie ma.",
    estimate: "Szacunek asystenta z podpisem, czyj jest, albo null. Pokazuj go razem z podpisem label.",
    links: "Strony, które należą do odpowiedzi: label i url.",
    talk: "Tylko w odpowiedzi o rozmowie z kandydatem: trzy najbliższe dni robocze w proposed_days, adres w email, zdanie w note i booked, zawsze false, bo nic nie jest zarezerwowane.",
    ai_generated: "Zawsze true: odpowiedź napisał program AI.",
    suggestions: "Pytania, które można zadać dalej; na każde tekst ma odpowiedź. Może ich nie być.",
    concise: "Tylko gdy było w wiadomości: ta sama wartość.",
    mind: "Tylko gdy było w wiadomości: true, gdy asystent dostał wskazówkę, false, gdy była pusta.",
  },
  manner:
    "Dwa pola wiadomości, oba opcjonalne. Zmieniają formę odpowiedzi. Każdy fakt dalej ma cytat z zatwierdzonego tekstu, a kod sprawdza go tak samo.",
  manner_fields: [
    "`concise`, na ekranie „Zwięźle”: `true` daje krótszą odpowiedź;",
    `\`mind\`, na ekranie „Na uwadze”: wskazówka, co asystent ma mieć na uwadze, do ${MIND_MAX_CHARS} znaków. Zmienia język, nacisk i szczegółowość.`,
  ],
  manner_once: "Działają na tę jedną odpowiedź, więc wysyłaj je z każdą wiadomością, której mają dotyczyć.",
  manner_example: "mów technicznie, bez skrótów",
  manner_repeated:
    "Odpowiedź powtarza każde z nich, które było w wiadomości, a o wskazówce mówi tylko, czy asystent ją dostał. Bez nich ma te same pola co zawsze.",
  manner_elsewhere: "W MCP to argumenty narzędzia, a w A2A pola w `metadata` wiadomości.",
  mcp: `Adres: \`${MCP_URL}\` (Streamable HTTP, bez OAuth, token w nagłówku Authorization). Narzędzie \`ask_candidate\` bierze \`question\`, a opcjonalnie \`conversation_id\`, \`concise\` i \`mind\`, i oddaje ten sam JSON co REST: w \`structuredContent\` i jako tekst.`,
  tools_heading: "Lista narzędzi",
  mcp_last:
    "Konektory ChatGPT nie wysyłają nagłówka Authorization, więc dla nich zostaje czat w przeglądarce albo wywołanie REST ze skryptu.",
  a2a: `Karta agenta: [${CARD_PATH}](${CARD_PATH}). Adres: \`${A2A_URL}\` (JSON-RPC, protokół 1.0, bez strumienia, token w nagłówku Authorization).`,
  a2a_method:
    'Metoda `SendMessage` oddaje jedną wiadomość: tekst odpowiedzi i ten sam JSON co REST. Jej `contextId` wyślij z następną wiadomością, żeby kontynuować rozmowę, a w pierwszej go pomiń. `concise` i `mind` dodajesz tak: `"metadata": {"concise": true, "mind": "…"}`.',
  a2a_client: "Klient a2a",
  limits: [
    `${MINUTE_LIMIT} pytań na minutę i ${DAY_LIMIT} na dobę na token.`,
    `${MESSAGE_MAX_CHARS} znaków w wiadomości.`,
    `${CONVERSATION_MAX_TURNS} pytań w jednej rozmowie.`,
    `${CAP.pl} dziennie na model dla jednego linku: po ich wyczerpaniu asystent odpowiada \`quota_exhausted\` do północy w Warszawie, tak samo jak po ${DAY_LIMIT} pytaniach.`,
    "Miesięczny budżet na model: po jego wyczerpaniu asystent odpowiada `agent_paused`.",
  ],
  errors:
    "Błąd to JSON z polami `code` i `message`. Gdy winne jest jedno pole, `field` podaje jego nazwę, a przy limicie pytań `retry_after` mówi, ile sekund poczekać. Narzędzie MCP oddaje ten sam JSON jako wynik z `isError`, a A2A w `error.data`.",
  errors_of_protocol:
    "Inny kształt ma błąd samego protokołu. Gdy w wywołaniu narzędzia MCP brakuje `question` albo pole ma zły typ, odpowiada biblioteka MCP: też z `isError`, ale własnym zdaniem, które nazywa pole. Żądanie A2A bez `message` dostaje błąd JSON-RPC.",
  status: "Status",
  error: "Kod i znaczenie",
  error_meanings: {
    invalid_request:
      "Treść żądania nie jest poprawnym JSON-em, brakuje w niej wymaganego pola albo pole jest puste lub ma zły typ.",
    missing_credential: "Brak nagłówka Authorization.",
    invalid_credential: "Token jest niepoprawny.",
    expired_credential: "Token wygasł.",
    revoked_credential: "Dostęp został odwołany.",
    origin_not_allowed: "Żądanie wysłała przeglądarka z obcej strony.",
    conversation_not_found: "Nie ma takiej rozmowy albo nie należy do tego tokenu.",
    conversation_busy: "Trwa odpowiedź na poprzednie pytanie tej rozmowy.",
    message_too_long: `Wiadomość ma więcej niż ${MESSAGE_MAX_CHARS} znaków.`,
    mind_too_long: `Wskazówka w mind ma więcej niż ${MIND_MAX_CHARS} znaków.`,
    conversation_limit: `Rozmowa ma już ${CONVERSATION_MAX_TURNS} pytań; zacznij nową, bez conversation_id.`,
    rate_limited: `Więcej niż ${MINUTE_LIMIT} pytań w minutę; poczekaj retry_after sekund.`,
    quota_exhausted: `Wyczerpany dzienny limit linku: ${DAY_LIMIT} pytań albo ${CAP.pl} na model; wraca za retry_after sekund.`,
    upstream_error: "Model nie dał odpowiedzi; spróbuj ponownie.",
    agent_paused: "Asystent jest wstrzymany albo wyczerpał miesięczny budżet.",
    service_unavailable: "Usługa jest chwilowo niedostępna.",
  },
  binding: null,
};

const en: PageTexts = {
  contents: "Contents",
  headings: {
    wyniki: "Test results",
    dzialanie: "How it works and what it costs",
    dostep: "Access",
    rest: "REST",
    styl: "concise and mind",
    mcp: "MCP",
    a2a: "A2A",
    limity: "Limits",
    bledy: "Errors",
    dane: "Data notice",
    sprzeciw: "The right to object",
  },
  faults: "What did not work",
  access: [
    `Chat in a browser: open the link from the email or paste a token at [${siteUrl}](/).`,
    `A token for a program: after you enter with the link, the page [${uiText.for_agent.en}](/agent) shows it.`,
  ],
  access_by_code: "A program that has only the link gets the token without a browser:",
  code_place: "<what follows # in the link to the chat>",
  access_states:
    "The answer has `state`: `revealed` with the token in `agent_token`, `used_up` or `expired`. Each call that gives the token uses up one of the times the link may show it, and `remaining` says how many are left.",
  access_header: `Send the token in the header \`${header}\`. There is no token on this page.`,
  rest: `\`POST ${siteUrl}/api/chat\`, full description: [/openapi.json](/openapi.json).`,
  part_heading: "An answer to part of a question",
  part: "Any part that the approved text does not answer is listed separately, in `missing`.",
  estimate_heading: "Estimate",
  estimate:
    "When asked about work, the assistant may give an estimate. It comes in the same answer, in a field of its own and with a label, and the quotes it is based on are in `sources`.",
  fields_heading: "Fields of an answer",
  new_fields: "New since the previous version: {fields}. The others have the same names as in that version.",
  field: "Field",
  meaning: "Meaning",
  fields: {
    status:
      "answered: at least one part of the question has an answer, what was asked for is in links, or the assistant asks back; unknown: no part has an answer, because the text holds none or because the assistant left it out and says so in text; declined: only a fixed sentence that gives nothing asked for, such as a greeting, a refusal or a topic for a talk with the candidate.",
    text: "The whole answer as plain text.",
    sources:
      "Verbatim quotes from the approved text that the answer rests on: the number of the part, its title and the quote; in an English answer the quote is a translation, and original is the Polish sentence.",
    conversation_id: "Send it with the next message to go on with the conversation.",
    language: "The language of the answer: pl or en.",
    missing: "The parts of the question that the text does not answer. An empty list when there are none.",
    estimate: "The assistant's estimate with a label that says whose it is, or null. Show it together with label.",
    links: "Pages that belong to the answer: label and url.",
    talk: "Only in an answer about a talk with the candidate: the next three working days in proposed_days, the address in email, a sentence in note, and booked, always false, because nothing is booked.",
    ai_generated: "Always true: an AI program wrote the answer.",
    suggestions: "Questions to go on with, each answered in the text. There may be none.",
    concise: "Only when it was in the message: the same value.",
    mind: "Only when it was in the message: true when the assistant received a hint, false when it was empty.",
  },
  manner:
    "Two fields of a message, both optional. They change the form of the answer. Every fact still has a quote from the approved text, and code checks it in the same way.",
  manner_fields: [
    "`concise`, called “Concise” on the screen: `true` gives a shorter answer;",
    `\`mind\`, called “Mind” on the screen: a hint for the assistant to keep in mind, up to ${MIND_MAX_CHARS} characters. It changes language, focus and depth.`,
  ],
  manner_once: "They apply to one answer only, so send them with every message they are meant for.",
  manner_example: "be technical, no abbreviations",
  manner_repeated:
    "The answer repeats each of them that was in the message; for the hint, it says only whether the assistant received one. Without them, the answer has the same fields as always.",
  manner_elsewhere: "In MCP they are arguments of the tool, in A2A fields in the `metadata` of the message.",
  mcp: `Address: \`${MCP_URL}\` (Streamable HTTP, no OAuth, the token in the Authorization header). The tool \`ask_candidate\` takes \`question\` and, optionally, \`conversation_id\`, \`concise\` and \`mind\`, and returns the same JSON as REST: in \`structuredContent\` and as text.`,
  tools_heading: "List of tools",
  mcp_last:
    "ChatGPT connectors do not send an Authorization header, so what is left for them is the chat in a browser or a REST call from a script.",
  a2a: `Agent card: [${CARD_PATH}](${CARD_PATH}). Address: \`${A2A_URL}\` (JSON-RPC, protocol 1.0, no streaming, the token in the Authorization header).`,
  a2a_method:
    'The method `SendMessage` returns one message: the text of the answer and the same JSON as REST. Send its `contextId` with the next message to go on with the conversation, and leave it out of the first. Add `concise` and `mind` like this: `"metadata": {"concise": true, "mind": "…"}`.',
  a2a_client: "The a2a client",
  limits: [
    `${MINUTE_LIMIT} questions a minute and ${DAY_LIMIT} a day per token.`,
    `${MESSAGE_MAX_CHARS} characters in a message.`,
    `${CONVERSATION_MAX_TURNS} questions in one conversation.`,
    `${CAP.en} a day for the model per link: once it is used up, the assistant answers \`quota_exhausted\` until midnight in Warsaw, as it does after ${DAY_LIMIT} questions.`,
    "A monthly budget for the model: once it is used up, the assistant answers `agent_paused`.",
  ],
  errors:
    "An error is JSON with the fields `code` and `message`. When one field is to blame, `field` gives its name, and when a question limit is reached, `retry_after` says how many seconds to wait. The MCP tool returns the same JSON as a result with `isError`, and A2A in `error.data`.",
  errors_of_protocol:
    "An error of the protocol itself has a different shape. When a call of the MCP tool lacks `question`, or a field has the wrong type, the MCP library answers: also with `isError`, but in a sentence of its own that names the field. An A2A request without `message` gets a JSON-RPC error.",
  status: "Status",
  error: "Code and meaning",
  error_meanings: {
    invalid_request:
      "The body of the request is not valid JSON, lacks a required field, or has a field that is empty or of the wrong type.",
    missing_credential: "There is no Authorization header.",
    invalid_credential: "The token is not valid.",
    expired_credential: "The token has expired.",
    revoked_credential: "Access has been revoked.",
    origin_not_allowed: "A browser sent the request from another site.",
    conversation_not_found: "There is no such conversation, or it does not belong to this token.",
    conversation_busy: "The previous question of this conversation is still being answered.",
    message_too_long: `The message is longer than ${MESSAGE_MAX_CHARS} characters.`,
    mind_too_long: `The hint in mind is longer than ${MIND_MAX_CHARS} characters.`,
    conversation_limit: `The conversation has ${CONVERSATION_MAX_TURNS} questions already; start a new one, without conversation_id.`,
    rate_limited: `More than ${MINUTE_LIMIT} questions in a minute; wait retry_after seconds.`,
    quota_exhausted: `The link's daily limit is used up: ${DAY_LIMIT} questions or ${CAP.en} for the model; it resets in retry_after seconds.`,
    upstream_error: "The model gave no answer; try again.",
    agent_paused: "The assistant is paused or has used up its monthly budget.",
    service_unavailable: "The service is temporarily unavailable.",
  },
  binding: "The Polish notice is the binding one; this is its translation.",
};

export const pageTexts: Record<Language, PageTexts> = { pl, en };
