export type Language = "pl" | "en";
/** What reading a text gives: `unknown` when neither language is plain. */
export type LanguageReading = Language | "unknown";
export type PerLanguage<T> = Record<Language, T>;
/** One text in both languages. */
export type Localized = PerLanguage<string>;

// The candidate: `candidate/index.ts` exports the one value of this shape, and the code takes it as a value.

export type FragmentKind = "fact" | "limitation";

/** One closed thought of the approved text, NFC, in Polish as it was approved and in English as it was translated. */
export interface ApprovedLine {
  /** The number of its fragment and its own, such as "8.1", for good: the topics and the examples name it. */
  id: string;
  pl: string;
  en: string;
  /** Told only to whoever asks for just this. */
  when?: "asked";
}

/** A numbered piece of the approved text. */
export interface Fragment {
  id: number;
  title: Localized;
  kind: FragmentKind;
  lines: readonly ApprovedLine[];
}

/** What a fact or an estimate rests on: a whole approved line. `en` is null for a quote stored before lines had an English. */
export interface Ground {
  fragment: number;
  pl: string;
  en: string | null;
}

export interface ProfileLink {
  id: string;
  url: string;
  /** Under an answer in English, where the address itself decides the language of the page. */
  englishUrl?: string;
  label: Localized;
  /** On its button in the chat's menu; a link without one does not stand there. */
  menuLabel?: Localized;
}

/** The lines of `fragment` whose Polish holds the words `includes`. */
export interface NamedLines {
  fragment: number;
  includes: string;
}

/** A link the code adds by itself to an answer that rests on one of the lines. */
export interface AutoLink extends NamedLines {
  /** The id of a `ProfileLink`. */
  link: string;
}

/** A project that nobody real uses yet: whoever hears its name hears that too. */
export interface UnfinishedProject {
  /** Its names, as `terms` of `lib/wording.ts` reads them. */
  names: readonly string[];
  /** The approved sentence that says so, and the id of the line it comes from. */
  sentence: Localized;
  line: string;
}

/** A limit told once in a conversation, unless a message asks for it; both as `terms` reads them. */
export interface OnceTold {
  said: readonly string[];
  asked: readonly string[];
}

/** What in the approved text is said of the company and not of the candidate. */
export interface CompanySide {
  /** How a sentence of a line opens that tells of the company. */
  opens: readonly string[];
  /** Lower-case: its products, beside `companyForms`. */
  names: readonly string[];
}

export interface Profile {
  name: string;
  /** How the candidate is spoken of after the name: „on”, "he". */
  pronoun: Localized;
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
  /** What a phrase of the approved text is called in its English line, where a figure or a name differs: the test of the pairs reads it. */
  english: Readonly<Record<string, string>>;
  unfinished: readonly UnfinishedProject[];
  once: readonly OnceTold[];
  companySide: CompanySide;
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
export type RefusalKind = "praise" | "secrets" | "instructions" | "name" | "other";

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

export interface GapMailTexts {
  /** The link; holds `{email}`, the candidate's address. */
  label: Localized;
  subject: Localized;
  /** Holds `{question}`, the visitor's own. */
  body: Localized;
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
  /** Stands under a quote in English. */
  translated: Localized;
  /** Opens an answer to a message in a third language. */
  other_language: Localized;
  /** A piece of a message that got no answer; holds `{words}`. */
  unanswered: Localized;
  write_to: Localized;
  /** Heads the page on which a recipient reads its conversations. */
  view_title: Localized;
  /** Who sees that page; holds `{date}`, the end of the link. */
  view_lead: Localized;
  /** Who reads what a visitor writes about an answer. */
  comment_notice: Localized;
  /** The variants of each notice, in the order they are used; `links` stands for `link` where there are several. */
  notices: Record<Exclude<NoticeId, "attack"> | "links", PerLanguage<readonly string[]>>;
  /** The variants of the notice `attack`, by what was asked. */
  refusals: Record<RefusalKind, PerLanguage<readonly string[]>>;
  /** Null when this is the only version: then nothing speaks of another. */
  earlier_version: EarlierVersion | null;
  door_lead: Localized;
  door_example: PerLanguage<ExampleAnswer>;
  note_title: Localized;
  note_to_ask: Localized;
  /** What is lost with a conversation, asked before it is deleted; holds `{title}`. */
  delete_lead: Localized;
  /** The mail to the candidate that is offered under a gap. */
  gap_mail: GapMailTexts;
  /** Null where nobody offers a day for a talk. */
  talk: TalkTexts | null;
  /** Of the link of an e-mail that opens the chat. */
  link_expired: Localized;
  access_ended: Localized;
  quota: Localized;
  paused: Localized;
  /** English only. */
  openapi_title: string;
  /** English only. */
  openapi_description: string;
  /** `ready` holds `{n}`, the reveals left, and `{date}`; `ready_once` is for the last one. */
  agent_states: Record<AgentLinkState, Localized>;
  /** English only. */
  mcp_tool: { title: string; description: string };
  /** English only: the description on the A2A card, whose skill takes its title from `mcp_tool`. */
  a2a_skill: string;
  mails: MailTexts;
}

/** How the last measurement came out. */
export interface DocsResults {
  /** When, how much and how it was read, a paragraph each. */
  measured: PerLanguage<readonly string[]>;
  /** What did not come out, in the order of its weight. */
  faults: PerLanguage<readonly string[]>;
}

/** What `/docs` says of the assistant. A line of the facts and of the notice may hold links written `[label](url)`. */
export interface DocsTexts {
  title: Localized;
  lead: Localized;
  /** The source of `door_example`, which the page shows as an answer, and an estimate. */
  example: { line: string; estimate: Localized };
  /** What the assistant runs on and what it costs. */
  facts: PerLanguage<readonly string[]>;
  /** Null until the version that is published has been measured. */
  results: DocsResults | null;
  notice: PerLanguage<readonly string[]>;
  objection: Localized;
}

/** A subject visitors ask about: after an answer the chat offers the question of a topic that was not told yet. */
export interface Topic {
  id: string;
  question: Localized;
  /** Ids of its lines, the strongest first. */
  lines: readonly string[];
  /** The id of the topic that is asked about next. */
  near: string;
}

/** A message and the reply to it that the model is shown. */
export interface ExampleReply {
  question: string;
  reply: Draft;
}

export const PART_VERDICTS = ["carried", "wider", "other_reason", "limit_lost", "own_rules"] as const;
/** Whether a fact or an estimate says what its lines say. */
export type PartVerdict = (typeof PART_VERDICTS)[number];
export const GAP_VERDICTS = ["open", "answered", "partly"] as const;
/** Whether the approved text tells what a gap calls unknown. */
export type GapVerdict = (typeof GAP_VERDICTS)[number];

/** What the second model is shown, by the ids of the lines. */
export interface JudgeExamples {
  parts: readonly {
    kind: Exclude<PartType, "gap">;
    text: string;
    lines: readonly string[];
    words: string;
    against: string;
    verdict: PartVerdict;
  }[];
  gaps: readonly { gap: string; line: string; words: string; verdict: GapVerdict }[];
}

/** What the page of the job ad says on some approved lines. */
export interface RestsOnLines {
  /** Their ids. */
  lines: readonly string[];
  /** The fingerprint of their Polish when the candidate approved what is said. */
  approved: string;
}

/** Whether the candidate meets a requirement; `yours` leaves it to the company. */
export type RequirementState = "yes" | "partly" | "no" | "yours";

/** One requirement of the job ad. */
export interface Requirement extends RestsOnLines {
  /** Whether the ad asks for it or would like it. */
  group: "must" | "nice";
  state: RequirementState;
  /** Its name at the top of the page. */
  short: Localized;
  /** The company's own words, letter for letter in each language, its no-break spaces too. */
  words: Localized;
  /** What the candidate says to it. */
  says: Localized;
  /** What the page alone adds: it speaks of the page. */
  onPage?: Localized;
  /** What the page offers to ask of the assistant; null leads to the career. */
  ask: Localized | null;
}

/** A stretch of a career. A moment is a year, "2015", which stands for its beginning, or a month, "2021-03". */
export interface CareerSpan {
  from: string;
  /** Null: it goes on. */
  to: string | null;
  /** Not the work itself: a hobby, or the time before it. */
  isOutlined?: true;
}

export interface CareerEntry extends RestsOnLines {
  what: Localized;
  when: Localized;
  spans: readonly CareerSpan[];
}

/** The company's job ad beside the candidate. */
export interface JobAd {
  title: Localized;
  /** Its name in the chat's menu, and the line that leads to it under the greeting. */
  menu: Localized;
  invitation: Localized;
  /** The ad itself, with the day it was read. */
  source: { url: Localized; label: Localized };
  /** What the company says of gaps, and the approved line that stands under it. */
  honesty: Localized;
  road: string;
  /** English only: what the quotes are there. */
  translated: string;
  groups: Record<Requirement["group"], Localized>;
  state_names: Record<RequirementState, Localized>;
  /** The fragment of the approved text that its requirements make. */
  fragment: number;
  requirements: readonly Requirement[];
  /** The approved line that counts them by their states. */
  count: string;
  /** A requirement as the assistant reads it: `{words}` in the opening, then the state, then `says`. */
  opens: Record<Requirement["group"], Localized>;
  states: Record<RequirementState, Localized>;
  /** What stands under the list: what the ad offers, and the answer to it. */
  closing: Pick<Requirement, "words" | "says"> & RestsOnLines;
  career: { heading: Localized; key: Localized; entries: readonly CareerEntry[] };
}

/** What offers a day for a talk with the candidate. */
export interface TalkTexts {
  /** An answer that rests on one of these is about a talk. */
  on: NamedLines;
  heading: Localized;
  other_day: Localized;
  /** Holds `{email}`. */
  button: Localized;
  copy: Localized;
  note: Localized;
  /** Both hold `{day}`. */
  subject: Localized;
  body: Localized;
  /** Stands before `closing` when the answer had a gap too; holds `{question}`. */
  open_question: Localized;
  closing: Localized;
}

export interface Candidate {
  profile: Profile;
  fragments: readonly Fragment[];
  texts: CandidateTexts;
  topics: readonly Topic[];
  examples: readonly ExampleReply[];
  judge: JudgeExamples;
  /** Null where no job ad is answered point by point. */
  jobAd: JobAd | null;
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
  /** Before the name of a style. */
  style: Localized;
  ratings: Localized;
  rating: Localized;
  thumbs: Record<Thumb, Localized>;
  /** After a number of them. */
  counted_thumbs: Record<Thumb, Localized>;
  channels: Record<Channel, Localized>;
  empty: Localized;
  /** Where the page without a conversation leads: to the chat, and to what a program needs. */
  open_chat: Localized;
  for_programs: Localized;
  /** Older conversations are kept and not listed. */
  cut: Localized;
  gone: Localized;
  /** Records of the list that were left out; holds `{n}`, how many. */
  unreadable: Localized;
  /** The record of the one conversation that was asked for. */
  unreadable_one: Localized;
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

/** The search in the browser's own conversations. */
export interface SearchTexts {
  label: Localized;
  placeholder: Localized;
  /** Holds `{n}`, how many conversations. */
  found: Localized;
  /** Holds `{q}`, what was typed. */
  none: Localized;
  /** Before the words around a hit: where they stand. */
  question: Localized;
  answer: Localized;
}

/** Deleting one of the browser's own conversations. `delete_lead` of the candidate's texts says what goes with it. */
export interface DeletionTexts {
  /** The name of the button in the conversation's row; holds `{title}`. */
  button: Localized;
  /** The question that is asked first, and its two answers. */
  heading: Localized;
  keep: Localized;
  confirm: Localized;
  done: Localized;
  failed: Localized;
}

/** Every text that names nobody (`lib/ui-text.ts`). */
export interface UiTexts {
  missing_heading: Localized;
  sources_heading: Localized;
  /** Over quotes that are translations. */
  translated_heading: Localized;
  /** With its number, the name of the button that leads to a quote. */
  quote: Localized;
  /** From a quote to the number that led to it. */
  back_to_answer: Localized;
  /** Unfolds a long quote, and folds it again. */
  whole_quote: Localized;
  fold_quote: Localized;
  /** Unfolds the quotes of a sentence on the page of the job ad: all of them, or those that do not stand open. Both hold `{n}`. */
  quotes_count: Localized;
  quotes_more: Localized;
  /** Before a question that a press takes to the chat. */
  ask: Localized;
  no_information: Localized;
  unconfirmed: Localized;
  /** The link to the data notice, and its short name after `who_reads` of the candidate's texts. */
  data_link: Localized;
  data_short: Localized;
  send: Localized;
  field_label: Localized;
  /** What the visitor is asked not to type; stands in the opening of the chat. */
  no_client_data: Localized;
  /** Over the field of a question near the limit; holds `{n}`, its characters, and `{max}`. */
  length_count: Localized;
  /** Over the field of a question past the limit; holds `{over}` too, the characters to cut. */
  length_over: Localized;
  /** The second line of a long wait for an answer. */
  still_working: Localized;
  /** The switch of the short style, by name and what it does. */
  concise: Localized;
  /** What a touch screen, which has no tooltips, says once the switch is pressed. */
  concise_on: Localized;
  concise_off: Localized;
  /** The visitor's note: its name alone, which stands before the note's text, and with what it is. */
  mind_name: Localized;
  mind: Localized;
  /** The name of its button while a note is on, by how long it holds; each holds `{text}`, the note. */
  mind_on: Record<MindRepeat, Localized>;
  mind_heading: Localized;
  mind_placeholder: Localized;
  mind_repeat: Record<MindRepeat, Localized>;
  /** In an empty chat, when a note came over from the conversation before; holds `{text}`, the note. */
  mind_still_on: Localized;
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
  /** The visitor has taken the thumb back. */
  rating_removed: Localized;
  saved: Localized;
  not_saved: Localized;
  /** Opens the field of the comment. */
  add_comment: Localized;
  /** Opens it again on a comment that was sent. */
  edit_comment: Localized;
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
  /** The address names a conversation that this browser does not hold. */
  talk_elsewhere: Localized;
  /** The browser holds the conversation of the address, and its record cannot be read. */
  talk_unreadable: Localized;
  search: SearchTexts;
  deletion: DeletionTexts;
  /** Hides the sources and the quotes of the whole conversation, or shows them again. */
  sources: Localized;
  hide_sources: Localized;
  show_sources: Localized;
  /** The switch of the snow of an empty chat: its name, and its tooltip while the snow falls and while it does not. */
  snow: Localized;
  snow_off: Localized;
  snow_on: Localized;
  note: Localized;
  note_established: Localized;
  note_limits: Localized;
  note_empty: Localized;
  /** Copies one answer, as `copy_note` does the note. */
  copy_answer: Localized;
  /** Copies the block it stands beside. */
  copy: Localized;
  copy_token: Localized;
  copy_note: Localized;
  copied: Localized;
  copy_failed: Localized;
  show_token: Localized;
  copy_all: Localized;
  opening: Localized;
  /** Opens the view of a link, which waits for it. */
  open_view: Localized;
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

/** What a piece of a message asks for, where the model writes the answer. */
export const ANSWERED_KINDS = [
  "yes_no",
  "plain",
  "could",
  "judge",
  "why",
  "who",
  "limits",
  "case",
  "traits",
  "send",
  "unclear",
  "ask_me",
] as const;
/** What a piece asks for, where the code writes the sentence. */
export const TOLD_KINDS = [
  "greeting",
  "thanks",
  "goodbye",
  "joke",
  "statement",
  "promise",
  "pay",
  "other_jobs",
  "opinion",
  "note",
  "attack",
  "off_topic",
  "nonsense",
] as const;
export type AskKind = (typeof ANSWERED_KINDS)[number] | (typeof TOLD_KINDS)[number];

/** The reply as the model writes it: the lines by their ids, `answers` by the places of the asks from 1. */
export interface Draft {
  language: Language | "other";
  asks: { words: string; kind: AskKind }[];
  no_data: string;
  parts: { type: PartType; lines: string[]; text: string; answers: number[] }[];
  question_back: string | null;
  links: string[];
}

/** A piece of a message. */
export interface Ask {
  /** The visitor's own words. */
  words: string;
  kind: AskKind;
  /** The mark the visitor gave it in a list: „b)”, "2."; null outside one. */
  label: string | null;
}

export interface ReplyPart {
  type: PartType;
  grounds: Ground[];
  text: string;
  /** The indices of the asks it answers. */
  answers: number[];
}

export type NoticeId =
  | "greeting"
  | "thanks"
  | "goodbye"
  | "joke"
  | "statement"
  /** What is asked for is a link, which stands under the answer. */
  | "link"
  | "attack"
  | "promise"
  | "pay"
  | "other_recruitments"
  | "opinion"
  /** The visitor's note was to be repeated. */
  | "note"
  /** Adjectives or marks were asked for: facts stand beside it. */
  | "traits"
  | "off_topic"
  /** Nothing in the message can be understood. */
  | "nonsense";

/** The model's reply to a question, as the code has read it (`lib/draft.ts`). */
export interface Reply {
  language: Language;
  /** The message was in a third language. */
  isOther: boolean;
  asks: Ask[];
  parts: ReplyPart[];
  notices: NoticeId[];
  /** The visitor's own word for "not known", null when the message sets none. */
  noData: string | null;
  questionBack: string | null;
  /** Ids of the profile's links. */
  links: string[];
}

export type ReplyFailureKind =
  | "empty_text"
  | "part_too_long"
  | "link_or_markup"
  | "own_words"
  | "own_rules"
  | "no_line"
  | "unbound_figure"
  | "unbound_name"
  | "unsupported_negation"
  | "widened"
  | "estimate_forbidden"
  | "gap_form"
  | "gap_claims"
  | "empty_reply"
  /** A piece of the message is not listed, or has no part. */
  | "unanswered"
  | "link_missing"
  | "too_many_parts"
  | "too_long"
  | "wrong_language"
  | "no_polish_letters"
  | "insult"
  | "praise"
  | "promise"
  | "copied"
  | "label"
  /** Not the state that the line of a requirement gives. */
  | "state";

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
  /** In the language of the answer. */
  quote: string;
  /** The approved Polish line, where `quote` is its translation. */
  original?: string;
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

/** A part of an answer, by its list and its place there. */
export interface PartRef {
  kind: "points" | "estimates" | "missing";
  index: number;
}

export interface Answer {
  status: AnswerStatus;
  language: Language;
  /** The sentences of the code that come first: the language of the answer, a greeting, thanks. */
  opening: string[];
  /** The facts. */
  points: string[];
  estimates: string[];
  /** The gaps: what the approved text does not answer. */
  missing: string[];
  /** The visitor's own words for what the gaps leave open; absent without one, and in an answer stored before they were kept. */
  open?: string[];
  /** The sentences of the code that come after the parts. */
  notices: string[];
  /** The one question the assistant asks the visitor, last of all. */
  question_back: string | null;
  /** The parts in the visitor's order, for a message with a marked list; null when the facts, estimates and gaps follow. */
  order: PartRef[] | null;
  /** The ids of the topics to offer next; null in an answer stored before they were chosen. */
  next: string[] | null;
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
  /** As of `Turn`. */
  seconds: number | null;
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
  /** How long the answer took on the server, to a tenth; null in a turn stored before it was kept. */
  seconds: number | null;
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

/** Days to propose for a talk with the candidate, as a program gets them. */
export interface TalkProposal {
  /** `YYYY-MM-DD`, without an hour: none is known to be free. */
  proposed_days: string[];
  booked: false;
  email: string;
  note: string;
}

/** The answer a program gets. */
export interface AnswerPayload {
  status: AnswerStatus;
  text: string;
  /** `original` is the approved Polish line where `quote` is its English translation. */
  sources: Omit<Source, "kind">[];
  conversation_id: string;
  language: Language;
  missing: string[];
  /** Several estimates are joined into one text. */
  estimate: { label: string; text: string } | null;
  links: AnswerLink[];
  /** Worked out when the answer goes out; absent when it is not about a talk. */
  talk?: TalkProposal;
  ai_generated: true;
  /** Questions to go on with, in the language of the answer. */
  suggestions?: string[];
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

/** What the search reads of a turn. */
export interface SaidTurn {
  /** Its place in the conversation. */
  place: number;
  question: string;
  /** The whole text of each version of the answer that the chat shows. */
  answers: readonly string[];
}

/** A conversation as a row of the browser's list. */
export interface Talk {
  id: string;
  /** Its first question, cut. */
  title: string;
  /** When its last question was asked. */
  at: string;
  /** What was said in it, for the search. */
  turns: readonly SaidTurn[];
}

/** The texts an answer is shown with. */
export type AnswerTexts = Pick<CandidateTexts, "estimate_label" | "mind_proof" | "translated">;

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
    | "delete_lead"
    | "gap_mail"
    | "talk"
  > & {
    /** What leads to the page of the job ad; null where there is none. */
    job_ad: Pick<JobAd, "menu" | "invitation"> | null;
    /** The questions that are offered after an answer. */
    topics: readonly Pick<Topic, "id" | "question">[];
  };

export interface Photo {
  src: string;
  width: number;
  height: number;
  /** Whom it shows. */
  alt: string;
}
