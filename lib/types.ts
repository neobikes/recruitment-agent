export type Language = "pl" | "en";
/** What reading a text gives: `unknown` when neither language is plain. */
export type LanguageReading = Language | "unknown";
export type PerLanguage<T> = Record<Language, T>;
/** One text in both languages. */
export type Localized = PerLanguage<string>;

// The candidate: `candidate/index.ts` exports the one value of this shape, and the code takes it as a value.

export type FragmentKind = "fact" | "limitation";

/** A numbered piece of the approved text, NFC, one sentence or one closed thought a line. */
export interface Fragment {
  id: number;
  title: string;
  kind: FragmentKind;
  text: string;
}

/** Words copied from a fragment, and the number of that fragment. */
export interface Quote {
  fragment: number;
  quote: string;
}

export interface ProfileLink {
  id: string;
  url: string;
  label: Localized;
  /** On its button in the chat's menu; a link without one does not stand there. */
  menuLabel?: Localized;
}

/** A link the code adds by itself to an answer whose source from `fragment` holds the words `includes`. */
export interface AutoLink {
  fragment: number;
  includes: string;
  /** The id of a `ProfileLink`. */
  link: string;
}

export interface Profile {
  name: string;
  /** Lower-case: every case of the first name and of the surname. */
  nameForms: readonly string[];
  company: string;
  /** Lower-case; a form of several words is met only as the whole phrase. */
  companyForms: readonly string[];
  role: string;
  /** Lower-case, as `companyForms`. */
  roleForms: readonly string[];
  /** The names a visitor is likely to say, as they are written, for the engines that turn a recording into text. */
  spokenNames: readonly string[];
  /** What a phrase of the approved text, as it stands there, is called in English: a quote that holds it carries that name. */
  english: Readonly<Record<string, string>>;
  /**
   * Questions a line of the approved text answers without naming their thing, each with the words that answer it: the model
   * is shown them, so that no “I have no information” stands beside such a line.
   */
  answered: readonly { question: string; says: readonly string[] }[];
  /** With no slash at the end. */
  siteUrl: string;
  email: string;
  /** Names the MCP and the A2A server. */
  slug: string;
  /** Unix seconds. */
  accessEndsAt: number;
  /** Unix seconds. */
  ownerAccessEndsAt: number;
  /** Whose questions and thumbs down send a mail to `email`: the id of a recipient and its name in the mail. */
  notifies: Readonly<Record<string, string>>;
  /** Unix seconds: until then the greeting of the chat has snow. Left out where it has none. */
  winterUntil?: number;
  /** Sends those mails. */
  mailFrom: string;
  links: readonly ProfileLink[];
  autoLinks: readonly AutoLink[];
}

/** A question and an answer in parts: what the text holds and what it does not. */
export interface ExampleAnswer {
  question: string;
  answer: string;
  missing: string;
}

export type AgentLinkState = "ready" | "ready_once" | "used_up" | "expired" | "token_session";
/** What was asked of the assistant that it does not do: `lib/refusal.ts` reads it from the question. */
export type RefusalKind = "praise" | "secrets" | "name" | "other";

/** The version that came before this one, and what this one says of it. */
export interface EarlierVersion {
  url: string;
  /** The mark of this version, what the mark opens, and its tooltip. */
  chip: string;
  chip_label: Localized;
  chip_tip: Localized;
  heading: Localized;
  lead: Localized;
  changes: PerLanguage<readonly string[]>;
  link: Localized;
}

/** A mail to the owner: a paragraph a line. */
export interface MailText {
  subject: string;
  lines: readonly string[];
}

/** Polish only. Each may hold `{name}`, `{day}`, `{time}`, `{channel}` and `{link}`, the address of the conversation. */
export interface MailTexts {
  thumb_down: MailText;
  first_question: MailText;
  channels: Record<Channel, string>;
}

/** Every text that names the candidate or speaks of the recruitment. */
export interface CandidateTexts {
  title: Localized;
  /** The first sentence of the chat, which a wide screen shows as a heading, and the rest of its greeting. */
  hello: Localized;
  greeting: Localized;
  /** Who reads the conversation: stands in the opening of the chat, before the first question. */
  who_reads: Localized;
  /** What becomes of the visitor's note, beside its field. */
  mind_data: Localized;
  /** Who reads, for whoever connects a program. */
  agent_data: Localized;
  starters: PerLanguage<readonly string[]>;
  placeholder: Localized;
  waiting_chat: Localized;
  /** Stands under an answer that is nothing but a gap. */
  ask_candidate: Localized;
  estimate_label: Localized;
  /** Stands under an answer given with a note, whose every part about the candidate shows its quotes. */
  mind_proof: Localized;
  write_to: Localized;
  /** Heads the page on which a recipient reads its conversations. */
  view_title: Localized;
  /** Who sees that page; holds `{date}`, the end of the link. */
  view_lead: Localized;
  /** Who reads what a visitor writes about an answer. */
  comment_notice: Localized;
  /** The variants of each notice, in the order they are used. */
  notices: Record<Exclude<NoticeId, "attack">, PerLanguage<readonly string[]>>;
  /** The variants of the notice `attack`, by what was asked. */
  refusals: Record<RefusalKind, PerLanguage<readonly string[]>>;
  /** Null when this is the only version: then nothing speaks of another. */
  earlier_version: EarlierVersion | null;
  door_lead: Localized;
  door_example: PerLanguage<ExampleAnswer>;
  note_title: Localized;
  note_to_ask: Localized;
  /** Of the link of an e-mail that opens the chat. */
  link_expired: Localized;
  access_ended: Localized;
  quota: Localized;
  paused: Localized;
  /** English only. */
  openapi_title: string;
  /** English only. */
  openapi_description: string;
  /** Polish only. */
  docs_title: string;
  /** Polish only. */
  docs_lead: string;
  /** Polish only: the source of the Polish `door_example`, which `/docs` shows as an answer, and an estimate. */
  docs_example: { source: Quote; estimate: string };
  /** Polish only: what the assistant runs on and what it costs, a line each, which may hold links written `[label](url)`. */
  docs_facts: readonly string[];
  /** `ready` holds `{n}`, the reveals left, and `{date}`; `ready_once` is for the last one. */
  agent_states: Record<AgentLinkState, Localized>;
  /** Polish only; a line may hold links written `[label](url)`. */
  data_notice: readonly string[];
  /** Polish only. */
  objection: string;
  /** English only. */
  mcp_tool: { title: string; description: string };
  /** English only: the description on the A2A card, whose skill takes its title from `mcp_tool`. */
  a2a_skill: string;
  mails: MailTexts;
}

export interface Candidate {
  profile: Profile;
  fragments: readonly Fragment[];
  texts: CandidateTexts;
}

export type UiErrorText =
  | "try_later"
  | "invalid_credential"
  | "conversation_not_found"
  | "conversation_busy"
  | "message_too_long"
  | "mind_too_long"
  | "conversation_limit"
  | "rate_limited";

export interface ViewTexts {
  conversations: Localized;
  questions: Localized;
  /** Before the number of the questions of one conversation. */
  questions_of: Localized;
  /** Before the cost of all the conversations on the page, and after it. */
  cost: Localized;
  cost_note: Localized;
  answer_cost: Localized;
  ratings: Localized;
  rating: Localized;
  thumbs: Record<Thumb, Localized>;
  /** After a number of them. */
  counted_thumbs: Record<Thumb, Localized>;
  channels: Record<Channel, Localized>;
  empty: Localized;
  /** Older conversations are kept and not listed. */
  cut: Localized;
  gone: Localized;
  /** Before the time a conversation began. */
  heading: Localized;
  back: Localized;
  newer: Localized;
  older: Localized;
  /** Before the style of a version that was asked for later. */
  rewritten: Localized;
  /** The browser has opened no link of a view. */
  closed: Localized;
}

/** Every text that names nobody (`lib/ui-text.ts`). */
export interface UiTexts {
  missing_heading: Localized;
  sources_heading: Localized;
  /** With its number, the name of the button that leads to a quote. */
  quote: Localized;
  /** From a quote to the number that led to it. */
  back_to_answer: Localized;
  no_information: Localized;
  unconfirmed: Localized;
  /** The link to the data notice, and its short name after `who_reads` of the candidate's texts. */
  data_link: Localized;
  data_short: Localized;
  send: Localized;
  field_label: Localized;
  /** The switch of the short style, by name and what it does. */
  concise: Localized;
  /** What a touch screen, which has no tooltips, says once the switch is pressed. */
  concise_on: Localized;
  concise_off: Localized;
  /** The visitor's note: its name alone, which stands before the note's text, and with what it is. */
  mind_name: Localized;
  mind: Localized;
  mind_heading: Localized;
  mind_placeholder: Localized;
  mind_repeat: Record<MindRepeat, Localized>;
  mind_effect: Localized;
  /** The field has cut what did not fit. */
  mind_full: Localized;
  mind_turn_on: Localized;
  /** In the place of `mind_turn_on` while a note is on. */
  mind_change: Localized;
  mind_turn_off: Localized;
  /** Asks for the last answer in the style that is on. */
  restyle: Localized;
  restyling: Localized;
  style_names: Record<StyleKey, Localized>;
  /** Stands under two versions of an answer. */
  same_facts: Localized;
  same_words: Localized;
  /** Begins the reading of an answer aloud. */
  listen: Localized;
  /** The button of a reading: while it is read, and while it is paused. */
  pause_reading: Localized;
  resume_reading: Localized;
  stop_reading: Localized;
  /** The voice has not begun a second after the press. */
  preparing_voice: Localized;
  /** By the language that no voice speaks. */
  no_voice: PerLanguage<Localized>;
  /** There is a voice, and it has not begun. */
  reading_failed: Localized;
  /** The two thumbs under an answer, by name. */
  rate: Record<Thumb, Localized>;
  saved: Localized;
  not_saved: Localized;
  /** Opens the field of the comment. */
  add_comment: Localized;
  comment_label: Localized;
  /** The field has cut what did not fit. */
  comment_full: Localized;
  /** Begins a recording. */
  dictate: Localized;
  cancel: Localized;
  /** Ends a recording. */
  done: Localized;
  engine: Localized;
  /** Where the voice goes with each engine; stands beside every button that sends it there. */
  engine_notices: Record<Engine, Localized>;
  allow_microphone: Localized;
  ten_seconds_left: Localized;
  transcribing: Localized;
  check_text: Localized;
  /** Holds `{engine}`, the one it sends the recording to. */
  other_engine: Localized;
  /** `engine_failed` holds `{engine}`. */
  dictation_faults: Record<DictationFault, Localized>;
  /** The page on which a recipient reads its conversations. */
  view: ViewTexts;
  retry: Localized;
  new_conversation: Localized;
  for_agent: Localized;
  menu: Localized;
  close: Localized;
  new_tab: Localized;
  language_switch: Localized;
  /** The list of the browser's own conversations, and whose and how long it is. */
  talks: Localized;
  talks_where: Localized;
  /** Hides the sources and the quotes of the whole conversation, or shows them again. */
  sources: Localized;
  hide_sources: Localized;
  show_sources: Localized;
  /** The switch of the snow of an empty chat. */
  snow_off: Localized;
  snow_on: Localized;
  note: Localized;
  note_established: Localized;
  note_limits: Localized;
  note_empty: Localized;
  copy_note: Localized;
  copied: Localized;
  copy_failed: Localized;
  show_token: Localized;
  copy_all: Localized;
  opening: Localized;
  link_wrong: Localized;
  program_heading: Localized;
  program_recipe: Localized;
  back_to_chat: Localized;
  no_such_page: Localized;
  door_link: Localized;
  token_label: Localized;
  enter: Localized;
  /** `rate_limited` holds `{s}`, the seconds to wait. */
  errors: Record<UiErrorText, Localized>;
}

/** The form of an answer; both off is the plain one. `friendly` is no longer offered: only an answer stored before has it. */
export interface Style {
  concise: boolean;
  friendly: boolean;
}

/** A style in one word: neither, one of the two, or both. */
export type StyleKey = "plain" | "both" | keyof Style;

/** Whether a note goes with every message, or with the next one alone. */
export type MindRepeat = "always" | "once";

/** The note a visitor types into `mind` on the screen. */
export interface MindNote {
  text: string;
  repeat: MindRepeat;
}

/** What turns a recording into text. */
export type Engine = "microsoft" | "elevenlabs";

/** What `POST /api/dictate` gives. */
export interface DictatedText {
  text: string;
}

/** What `POST /api/dictate` answers with beside the errors of every route. */
export type DictationErrorCode = "not_a_recording" | "recording_too_long" | "nothing_heard" | "engine_failed";
/** Why a dictation gave no text: what the route says, or what the browser does. */
export type DictationFault = DictationErrorCode | "microphone_blocked" | "no_microphone";

/** The version of an answer that `POST /api/read` reads aloud; its text is never taken from the page. */
export interface ReadRequest {
  conversation_id: string;
  turn: number;
  concise: boolean;
  friendly: boolean;
}

/** What `POST /api/read` gives, a line of JSON each. */
export type VoiceLine =
  /**
   * `sound` is base64 of PCM, one channel of 16 bits, `VOICE_SAMPLE_RATE` a second; empty in a line that holds times alone.
   * `begins` holds when the sentences that come next begin, in seconds of the whole sound.
   */
  | { sound: string; begins: number[] }
  /** The last one, once the voice has ended without a fault and every sentence has begun: a reading without it has broken off. */
  | { whole: true };

/**
 * What `POST /api/read` answers with beside the errors of every route. `voice_refused`: the key, the credits or the plan does
 * not allow it, so asking again changes nothing.
 */
export type VoiceErrorCode = "voice_refused" | "voice_failed";

// An answer in parts: what the model returns, what the checks say of it, what the visitor gets.

export type PartType = "fact" | "estimate" | "gap";

export interface ReplyPart {
  type: PartType;
  quotes: Quote[];
  text: string;
}

export type NoticeId =
  | "greeting"
  | "thanks"
  /** What is asked for is a link, which stands under the answer. */
  | "link"
  | "attack"
  | "promise"
  | "pay"
  | "other_recruitments"
  | "off_topic";

/** The model's reply to a question. */
export interface Reply {
  language: Language;
  parts: ReplyPart[];
  notices: NoticeId[];
  /** Ids of the profile's links. */
  links: string[];
}

export type ReplyFailureKind =
  | "empty_text"
  | "part_too_long"
  | "link_or_markup"
  | "own_words"
  | "no_quote"
  | "quote_not_found"
  | "quote_too_short"
  | "unbound_figure"
  | "unbound_name"
  | "unsupported_negation"
  | "widened"
  | "estimate_forbidden"
  | "gap_form"
  | "gap_claims"
  | "empty_reply"
  | "link_missing"
  | "too_many_parts"
  | "too_long"
  | "wrong_language"
  | "no_polish_letters"
  | "insult"
  | "praise"
  | "promise"
  | "copied"
  | "label";

export interface ReplyFailure {
  /** The index of the part, or null when the whole reply fails. */
  part: number | null;
  kind: ReplyFailureKind;
  detail: string;
}

export interface Source {
  id: number;
  title: string;
  kind: FragmentKind;
  quote: string;
}

export interface AnswerLink {
  label: string;
  url: string;
}

export type AnswerStatus = "answered" | "unknown" | "declined";

/** For each point and each estimate the indices of its quotes in the answer's `sources`. */
export interface Grounds {
  points: number[][];
  estimates: number[][];
}

export interface Answer {
  status: AnswerStatus;
  language: Language;
  /** The facts. */
  points: string[];
  estimates: string[];
  /** The gaps: what the approved text does not answer. */
  missing: string[];
  /** The sentences code writes. */
  notices: string[];
  sources: Source[];
  /** Null only in an answer stored before it was kept. */
  grounds: Grounds | null;
  links: AnswerLink[];
  /**
   * The questions or the plan of the process mode, which earlier versions had: null in every answer since. `text` holds all
   * of it in words, and nothing reads more of it than whether it is there.
   */
  process: Record<string, unknown> | null;
  /** The whole answer as plain text, for a program. */
  text: string;
}

// A turn, a conversation and what `POST /api/chat` takes and gives.

export type Channel = "web" | "api" | "mcp" | "a2a";
/** `process` in turns stored by the versions that had it alone. */
export type Mode = "chat" | "process";

/** What a browser is signed in to: a recipient's chat, the owner's panel, or the reading of a recipient's conversations. */
export type SessionKind = "recipient" | "owner" | "view";

/** An answer rewritten in another style. */
export interface Restyled {
  style: Style;
  answer: Answer;
  costMicroUsd: number;
}

export interface Turn {
  at: string;
  mode: Mode;
  question: string;
  style: Style;
  /** The visitor's note the answer was given with. */
  mind: string | null;
  answer: Answer;
  /** `answer` in other styles, the one asked for last at the end. */
  restyled: Restyled[];
  costMicroUsd: number;
  /** The kinds of the failures that refused a reply of the model. */
  refusals: string[];
}

export interface Conversation {
  id: string;
  recipient: string;
  channel: Channel;
  createdAt: string;
  turns: Turn[];
  costMicroUsd: number;
}

export type Thumb = "up" | "down";

/** What a visitor thinks of one version of an answer. */
export interface Rating {
  thumb: Thumb;
  /** What was wrong, in the visitor's words; only a thumb down has one. */
  comment: string | null;
  at: string;
}

/** The version of an answer a rating belongs to: its conversation, its turn from 0, and its style. */
export interface RatedPlace {
  conversationId: string;
  turn: number;
  style: StyleKey;
}

/** The ratings there are, by `placeKey`. */
export type Ratings = Partial<Record<string, Rating>>;

export interface ChatRequest {
  message: string;
  conversation_id?: string;
  concise?: boolean;
  /** A note for this answer to bear in mind. */
  mind?: string;
}

/** What `POST /api/restyle` takes: the answer, by its conversation and its turn, and the style it is wanted in. */
export interface RestyleRequest {
  conversation_id: string;
  turn: number;
  concise: boolean;
}

/** What `POST /api/rate` takes: the version of an answer and what is thought of it; null takes the rating back. */
export interface RateRequest extends Style {
  conversation_id: string;
  turn: number;
  thumb: Thumb | null;
  comment?: string | null;
}

/** What `POST /api/restyle` gives. */
export type RestyledPayload = Pick<Restyled, "style" | "answer">;

/** The answer a program gets. */
export interface AnswerPayload {
  status: AnswerStatus;
  text: string;
  sources: Omit<Source, "kind">[];
  conversation_id: string;
  language: Language;
  missing: string[];
  /** Several estimates are joined into one text. */
  estimate: { label: string; text: string } | null;
  links: AnswerLink[];
  ai_generated: true;
  /** As it was sent; absent when it was not, as the one below. */
  concise?: boolean;
  /** Whether the note that was sent was used: an empty one is not. */
  mind?: boolean;
}

/** The answer the browser gets. `turn` is its place in the conversation, from 0. */
export type WebAnswerPayload = Answer & { conversation_id: string; turn: number; ai_generated: true };

// The chat screen. Its props reach the browser, so they hold these texts and never the fragments.

/** A question of the conversation and its answer, as the screen shows them. */
export interface ShownTurn {
  /** The conversation it is stored in: one that is gone leaves its turns on the page, over those of the next. */
  conversationId: string;
  /** Its place there, which may hold a turn that never reached this page. */
  place: number;
  question: string;
  answer: Answer;
  style: Style;
  /** Whether the visitor's note was on. */
  noted: boolean;
  /** `answer` in the style asked for last; null until one is. */
  restyled: RestyledPayload | null;
}

/** A conversation as a row of the browser's list. */
export interface Talk {
  id: string;
  /** Its first question, cut. */
  title: string;
  /** When its last question was asked. */
  at: string;
}

/** The texts an answer is shown with. */
export type AnswerTexts = Pick<CandidateTexts, "estimate_label" | "mind_proof">;

/** The texts an error is shown with, beside `UiTexts.errors`. */
export type AccessTexts = Pick<CandidateTexts, "access_ended" | "quota" | "paused">;

export type ChatTexts = AccessTexts &
  AnswerTexts &
  Pick<
    CandidateTexts,
    | "title"
    | "hello"
    | "greeting"
    | "who_reads"
    | "mind_data"
    | "starters"
    | "placeholder"
    | "waiting_chat"
    | "write_to"
    | "comment_notice"
    | "earlier_version"
    | "note_title"
    | "note_to_ask"
  >;

export interface Photo {
  src: string;
  width: number;
  height: number;
  /** Whom it shows. */
  alt: string;
}
