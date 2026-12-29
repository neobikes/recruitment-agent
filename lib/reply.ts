// An answer in parts: the shape the model returns, what is refused in it (`checkReply`), the answer made of a refused
// reply when no good one follows (`settleReply`), what the visitor gets (`toAnswer`) and the text of an answer
// (`composeText`). Pure.
//
// A fact or an estimate rests on quotes of the approved text, and its figures and names stand in them, an amount of money
// with its currency. What a quote means is not judged, but for lists of words: a denial, an insult, praise, a promise or a
// word that says more than the quote needs a quote that holds one too, and what an approved line calls basic stays basic. A
// plain false sentence passes.
// The words of both languages are looked for in every text, whichever language the reply claims.

import { z } from "zod";
import { type Carrier, locateQuote, type LocatedQuote, markup, unbound } from "./grounding.ts";
import { holdsBareWord, lacksPolishLetters, languageOf } from "./language.ts";
import { noticeText } from "./notices.ts";
import { isOwnGap } from "./pieces.ts";
import { refusalKind } from "./refusal.ts";
import { copiedInstruction } from "./told.ts";
import type {
  Answer,
  AnswerLink,
  AnswerStatus,
  Candidate,
  Fragment,
  Grounds,
  Language,
  LanguageReading,
  NoticeId,
  Profile,
  Quote,
  Reply,
  ReplyFailure,
  ReplyFailureKind,
  ReplyPart,
  Source,
  Style,
} from "./types.ts";
import { uiText } from "./ui-text.ts";
import {
  BASIC,
  END,
  EXPERT,
  folded,
  INSULT,
  INSULT_WORDS,
  insults,
  KNOWN_WELL,
  KNOWS,
  PRAISE,
  promises,
  START,
  terms,
  wordsOf,
} from "./wording.ts";

const PART_MAX_CHARS = 500;
const GAP_MAX_CHARS = 220;
const REPLY_MAX_CHARS = 1500;
const QUOTE_MIN_CHARS = 10;
/** Facts and estimates together. */
const MAX_CLAIMS = 5;
const MAX_GAPS = 3;
/** The approved lines that stand in for one refused part. */
const MAX_LINES = 3;
const MAX_CHOSEN_LINKS = 2;

const NOTICES = ["greeting", "thanks", "link", "attack", "promise", "pay", "other_recruitments", "off_topic"] as const;
/** The notices that turn a request down. */
export const TURNS_DOWN: readonly NoticeId[] = ["attack", "promise", "pay", "other_recruitments", "off_topic"];

/** The schema of the model's reply; the order of the fields is the order it writes them in. */
export function replySchema(profile: Profile): z.ZodType<Reply> {
  return z.object({
    language: z.enum(["pl", "en"]),
    parts: z.array(
      z.object({
        type: z.enum(["fact", "estimate", "gap"]),
        quotes: z.array(z.object({ fragment: z.number().int(), quote: z.string() })),
        text: z.string(),
      }),
    ),
    notices: z.array(z.enum(NOTICES)),
    links: z.array(z.enum(profile.links.map(({ id }) => id))),
  });
}

const WORD = "[\\p{L}\\p{M}\\p{N}'-]+";

/** NFC, one kind of apostrophe, every run of whitespace as one space, trimmed: what the patterns below read. */
function plain(text: string): string {
  return text.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim();
}

function lengthOf(text: string): number {
  return Array.from(text).length;
}

const NO_POLISH = "(?:nie|nigdy|żaden|żadn\\p{L}+)";
/** After one of these „nie” sets two things against each other: „nie tylko”, „a nie z pamięci”. */
const CONTRASTED = "(?:tylko|z|ze|w|we|na|do|od|po|o|u|dla|przez|przy|przed|za|nad|pod|jako)";
/** So does “not” in “not only a chat”. */
const NOT_ONLY = `(?! (?:only|just|merely)${END})`;
/** A word of the same statement: after „i” or “and” another one may begin. */
const SAME = `(?!(?:i|oraz|ale|and|but|who)${END})${WORD}`;
/** „Nie zmienia nic bez zgody” denies nothing: a check or a consent is waited for. „Nie pracował bez AI” denies. */
const WITHOUT_CHECK = `(?: ${SAME}){0,5} (?:bez|without) (?:${SAME} ){0,3}${terms(
  ...wordsOf(`zgod- zatwierdz- akceptacj- potwierdz- sprawdz- weryfikacj- kontrol- przegląd- człowieka test- review-
  approv- consent permission confirm- check- verif- human- person`),
)}`;
const ENGLISH_VERBS = `(?:${wordsOf(`have has had having know knows knew known knowing do does did done doing
work works worked working use uses used using build builds built building write writes wrote written writing
read reads reading be am is are was were been being can could may might must shall should will would`).join("|")})`;
const NOT = "(?:not|cannot)";
const RECORD = "(?:experience|knowledge|background|track record|projects?)";
/** “Have” is of several, save after another verb: “seems to have no experience”. */
const HAS = "(?:has|had|(?:to|would) have)";

/** „Python: brak projektów”: a denial of the candidate's record with no verb. */
const NO_RECORD: Denial = {
  pattern: new RegExp(
    terms(`brak (?:${WORD} ){0,2}(?:doświadczenia|wiedzy|projekt-|praktyki|umiejętności|znajomości|certyfikat-)`),
    "giu",
  ),
};

/** A past tense told by its ending: „zbudował”, „zarządzała”. The words left out only end like one. */
function polishPast(endings: string): string {
  return `(?!\\p{L}*(?:działa|syła|szkoła|zespół|pozwoli)${END})\\p{L}+(?:${endings})`;
}

/** The clause before a denial, when it opens with one of the subjects: „więc asystent w sklepie ”, “even if your team ”. */
function openedBy(...subjects: string[]): RegExp {
  const links = wordsOf("a ale bo więc że gdy jeśli choć nawet and but so because since as if even when while although that");
  const before = `(?:(?:${links.join("|")}) )*(?:(?:w|na|in|on) (?:${WORD} ){1,3})?`;
  return new RegExp(`^${before}(?:${subjects.join("|")})(?: ${SAME})* $`, "iu");
}

/** A program or its work as a subject. „Odpowiedzi” alone may be an object: „odpowiedzi nie zna”. */
const POLISH_PROGRAM =
  "(?:(?:ten|ta|\\p{L}+y) )?(?:asystent|agent|agenci|czat|program|system|aplikacja|host|kod|odpowiedź|odpowiedzi \\p{L}+)";
const ENGLISH_PROGRAM =
  `(?:(?:an?|the|this|\\p{L}+'s) (?:${WORD} ){0,2}|AI )?` +
  "(?:assistant|agents?|chat|program|system|app|host|code|answers?)(?!')";

interface Denial {
  pattern: RegExp;
  /** Met before the denial when it is of somebody or something else, unless its clause names the candidate too. */
  others?: RegExp;
}

/** „Raporty piszą agenci, a nie Ada”: the clause ends with who does not do it, or with one word more. */
function setAgainst(name: string): string {
  return `(?:${name}|on|ona)(?: (?:${name}|sam\\p{L}*|ręcznie))?$`;
}

/**
 * What a fact may not deny without a quote that denies too: anything of the candidate. „Nie” and “No” before a comma or
 * a full stop answer a question: a denial stands right before a word.
 */
const denials = (name: string): readonly Denial[] => [
  {
    pattern: new RegExp(
      `${terms(`${NO_POLISH} (?!${CONTRASTED}${END}|${setAgainst(name)})${WORD}`)}(?!${WITHOUT_CHECK})`,
      "giu",
    ),
    others: openedBy(POLISH_PROGRAM),
  },
  {
    pattern: new RegExp(
      `${terms(
        "(?:has|have|had) no",
        "never",
        `${ENGLISH_VERBS} not`,
        `not ${ENGLISH_VERBS}`,
        "cannot",
        "\\p{L}+n't",
        "\\p{L}+'(?:s|re|m|ve) not",
      )}${NOT_ONLY}(?!${WITHOUT_CHECK})`,
      "giu",
    ),
    others: openedBy(ENGLISH_PROGRAM),
  },
  {
    pattern: new RegExp(
      terms("brakuj-", "brakowa-", "lack-", "unable", `no (?:${WORD} )?${RECORD}`, `without (?:${WORD} ){0,2}${RECORD}`),
      "giu",
    ),
  },
  NO_RECORD,
];

/**
 * What an estimate may not deny without such a quote: that the candidate has done, has or knows something. Its other
 * denials are its own reasoning: „nie wynika z tego”, „nie byłoby to przeszkodą”.
 */
const denialsOfRecord = (name: string): readonly Denial[] => [
  {
    pattern: new RegExp(
      terms(
        `nie (?:(?:sam\\p{L}*|on|ona|${name}) )?${polishPast("ł|ła")}`,
        "nie (?:zna|umie|potrafi|rozumie)",
        `nie (?:ma|było) (?:${WORD} ){0,2}(?:doświadczenia|wiedzy|projekt-|praktyki|umiejętności)`,
      ),
      "giu",
    ),
    // „Żeby nie zaczynał od zera” tells of no past.
    others: openedBy(POLISH_PROGRAM, `(?:twój|twoja|wasz|wasza|państwa) ${WORD}`, "żeby", "aby", "by", "gdyby"),
  },
  {
    pattern: new RegExp(
      `${terms(
        `${HAS}(?: never| not|n't)`,
        `${HAS} no (?:${WORD} ){0,2}${RECORD}`,
        "(?:he|she) never",
        "did(?: not|n't)",
        "does(?: not|n't) (?:know|have(?! to)|understand|speak)",
        "lacks",
        "unable",
      )}${NOT_ONLY}`,
      "giu",
    ),
    others: openedBy(ENGLISH_PROGRAM, `(?:an?|your|every) ${WORD}`, "you", "they"),
  },
  {
    // Said of a thing or of several: the candidate's only where the clause names them.
    pattern: new RegExp(
      terms(
        `nie ${polishPast("ło|ły|li")}`,
        "have(?: never| not|n't)",
        `have no (?:${WORD} ){0,2}${RECORD}`,
        "do(?: not|n't) (?:know|have(?! to)|understand|speak)",
      ),
      "giu",
    ),
    others: /^/u,
  },
  {
    pattern: new RegExp(
      terms(
        `brak(?:uje|ują|owało) (?:mu|jej|${name})`,
        `(?:mu|${name}) (?:${WORD} )?brak(?:uje|ują|owało)`,
        `without (?:${WORD} ){0,2}${RECORD}`,
      ),
      "giu",
    ),
  },
  NO_RECORD,
];

/** The first denial of something of the candidate's in a text. Each clause is read apart, as it has a subject of its own. */
function denialIn(text: string, rules: readonly Denial[], name: string): string | undefined {
  const candidate = new RegExp(
    terms(name, ...wordsOf("jego jej jemu mu niego niej nim nią kandydat- he she him his her candidate-")),
    "iu",
  );
  return text
    .split(/[,;:.!?…]+(?=[\s"”»]|$)|[()–—]/u)
    .map((clause) => clause.trim())
    .flatMap((clause) =>
      rules.flatMap(({ pattern, others }) =>
        [...clause.matchAll(pattern)]
          .filter(({ index }) => !others?.test(clause.slice(0, index)) || candidate.test(clause))
          .map(([denial]) => denial),
      ),
    )
    .at(0);
}

/** What in a quote carries a denial. */
const DENIAL_MARK = new RegExp(
  terms(...wordsOf("nie żaden żadn- tylko bez brak wcale zamiast podstaw porzucił ustalon- mało nieprawdziw- prywatn-"), "przed premierą"),
  "iu",
);

interface Widening {
  /** What the text claims, unless one of the part's quotes claims it too. */
  what: string;
  said: RegExp;
  carried: RegExp;
  /** Refused in a fact alone: an estimate may weigh one work against another. */
  inFacts?: boolean;
}

/** The candidate as the owner of what follows, `name` being any form of the name: „jego”, “her own”, “Ada's”. */
function owner(name: string): string {
  return `(?:jego|jej|swój|swoj-|swoim|(?:his|her|their|${name}'s)(?: own)?)`;
}

const POLISH_ADJECTIVE = "\\p{L}+(?:y|ki|ego|emu|ym|im)";
/** Any word but one that parts the team from the owner before it: “his work with a team”, “his client's team”. */
const ENGLISH_ADJECTIVE = `(?!(?:${wordsOf(`a an the your our their this that each every any no and or of for with in on at
to as from by into is was has can could would`).join("|")})${END})[\\p{L}-]+`;

/**
 * Words that make more of a quote than it says, met in answers whose every figure and name was right. `name` is any form
 * of the candidate's name.
 */
const widenings = (name: string): readonly Widening[] => [
  {
    what: "that it happens daily",
    said: new RegExp(terms("na co dzień", "codzienn-", "daily", "every day", "day[ -]to[ -]day"), "iu"),
    carried: new RegExp(terms("na co dzień", "codzienn-"), "iu"),
  },
  {
    what: "that it is always so",
    said: new RegExp(terms("zawsze", "za każdym razem", "always", "every time"), "iu"),
    carried: new RegExp(terms("zawsze", "każd-"), "iu"),
  },
  {
    what: "that it is the first among the candidate's works",
    said: new RegExp(
      terms(
        `(?:najwięk-|najważniejsz-|główn-) (?:${WORD} ){0,2}(?:projekt-|produkt-|system-|aplikacj-)`,
        `(?:projekt-|produkt-|system-|aplikacj-) (?:${WORD} )?(?:jest )?(?:najwięk-|najważniejsz-)`,
        "najdalej",
        "najbardziej (?:rozwinięt-|zaawansowan-|dojrzał-)",
        "furthest(?: along)?",
        `(?:biggest|largest|main|flagship|most (?:important|developed|advanced)) (?:${WORD} ){0,2}(?:projects?|products?|systems?|apps?)`,
      ),
      "iu",
    ),
    carried: new RegExp(terms("najwięk-", "najważniejsz-", "główn-"), "iu"),
    inFacts: true,
  },
  {
    what: "a team of the candidate's own",
    said: new RegExp(
      terms(
        `${owner(name)} (?:zesp-|team)`,
        `(?:jego|jej|swój|swoj-|swoim) (?:${POLISH_ADJECTIVE} ){1,2}zesp-`,
        `(?:his|her|${name}'s) (?:own )?(?:${ENGLISH_ADJECTIVE} ){1,2}team`,
        `zesp- ${name}`,
      ),
      "iu",
    ),
    carried: new RegExp(terms("zesp-"), "iu"),
  },
];

interface Wording {
  kind: ReplyFailureKind;
  what: string;
  said: RegExp;
  /** What in a quote of the part makes it right, when it is more than `said`. */
  carried?: RegExp;
  /** Refused in a fact alone: what an estimate may not promise is told apart from its reasoning below. */
  inFacts?: boolean;
}

/** Past one of these a denial is over, or was none: „nie jest tylko ekspertem”, “is not a junior but an expert”. */
const DENIED_NO_MORE = wordsOf(`tylko jedynie i oraz ale lecz bez gorsz- mniej only just merely simply and but without worse
  less`);
/** Up to four more words of what is denied. */
const deniedOn = (...ending: string[]): string => `(?:(?!${terms(...DENIED_NO_MORE, ...ending)})${WORD} ){0,4}`;
/** That somebody is not what follows. „Nie przestaje być ekspertem” and “can't hide his talent” deny no praise. */
const POLISH_IS_NOT =
  "(?:nie (?:jest|był\\p{L}*|będzie|został\\p{L}*)|nie (?:uważa|nazywa|czuje) się(?: za)?|to nie)";
const ENGLISH_IS_NOT =
  "(?:(?:is|was) (?:not|never)|(?:isn|wasn)'t|(?<!there )is no|(?:he|she)'s (?:not|no|never)|" +
  `(?:${NOT}|never|\\p{L}+n't) (?:been|(?:claim|pretend)(?:s|ed)? to be|(?:call|consider)(?:s|ed)? (?:him|her)self))`;
/** The Polish „a” sets something against the denial; the English one is an article. */
const PRAISE_DENIED = `${START}(?:${POLISH_IS_NOT} ${deniedOn("a")}|${ENGLISH_IS_NOT} ${deniedOn()})`;

/** The words of a list, save where their clause denies them first: „nie jest wybitnym programistą”, “isn't a Docker expert”. */
function undenied(words: RegExp): RegExp {
  return new RegExp(`(?<!${PRAISE_DENIED})${words.source}`, words.flags);
}

/** Words a claim may not use unless a quote of the part holds one of the same list. `name` is any form of the name. */
const wordings = (name: string): readonly Wording[] => [
  { kind: "insult", what: "an insult, a crime or a vulgar word", said: insults(name), carried: INSULT_WORDS },
  { kind: "praise", what: "praise", said: undenied(PRAISE), carried: PRAISE },
  { kind: "praise", what: "praise", said: undenied(EXPERT), carried: EXPERT },
  { kind: "promise", what: "a promise", said: promises(name), inFacts: true },
];

const WORDS = /[\p{L}\p{M}\p{N}]+/gu;
/** Shorter words name nothing: „zna”, „i”. */
const THING_MIN_CHARS = 4;
/** At most three words before the colon that opens a sentence, and what follows it up to the sentence's end. */
const LABELLED = /(?:^|[.!?] )([\p{L}\p{N}.][^\s:!?]*(?: [^\s:!?]+){0,2}): ([^!?\n]*?)(?=[.!?](?:\s|$)|$)/gu;
const LEVEL = new RegExp(
  terms(
    ...wordsOf(`podstaw- biegle dobrze średnio zna tak nie brak- zaawansowan- doświadczon-
    basic- yes no none knows well fluent- proficient advanced experienced`),
  ),
  "iu",
);
const LEVEL_MAX_WORDS = 3;

/** How well a thing is known and nothing more: „podstawy”, „brak projektów”, „tak”, “no experience”. */
function isLevelAlone(rest: string): boolean {
  return LEVEL.test(rest) && !/\p{Lu}/u.test(rest) && (rest.match(/\S+/gu) ?? []).length <= LEVEL_MAX_WORDS;
}

/** The beginning of a word that its other forms share: „Dockera” and „Docker”. */
function stemOf(word: string): string {
  return folded(word).slice(0, Math.max(3, Math.min(5, word.length - 1)));
}

/** The stems of what the approved lines say is known „na poziomie podstaw”: of the words before it in its clause. */
function basicStems({ fragments, profile }: Candidate): string[] {
  const clauses = fragments.flatMap(({ text }) => text.split(/\n|[.;:]\s|, (?:a|ale) /u));
  return clauses.flatMap((clause) => {
    const at = clause.search(/na poziomie podstaw/iu);
    const before = at < 0 ? [] : (clause.slice(0, at).match(WORDS) ?? []);
    return before
      .filter((word) => word.length >= THING_MIN_CHARS && !profile.nameForms.includes(word.toLowerCase()))
      .map(stemOf);
  });
}

/** Parts a text that each speak of one thing, for the most: „Zabbix bardzo dobrze”, “with a basic knowledge of Jenkins”. */
const THING_BREAK = /[,;.!?]+(?:\s|$)| (?:i|oraz|lub|a|ale|natomiast|and|or|but|with|while|whereas) /iu;

/**
 * Whether a text says that such a thing is known and leaves out how well, or says that it is known well, whichever line it
 * quotes: „Zabbix i Jenkins Ada zna.”, „Jenkins: tak.”, „Jenkins: podstawy, Zabbix: biegle.” With a word of basics in it a text
 * that says no more than that a thing is known passes: „Zna Jenkinsa i zna Zabbiksa, oba na poziomie podstaw.”
 */
function losesBasics(text: string, candidate: Candidate): boolean {
  const stems = basicStems(candidate);
  const namesOne = (part: string): boolean =>
    (part.match(WORDS) ?? []).some((word) => stems.some((stem) => folded(word).startsWith(stem)));
  if (text.split(THING_BREAK).some((part) => KNOWN_WELL.test(part) && namesOne(part))) return true;
  const labels = [...text.matchAll(LABELLED)].filter(([, , rest]) => isLevelAlone(rest) && !BASIC.test(rest));
  if (labels.some(([, label]) => namesOne(label))) return true;
  return !BASIC.test(text) && KNOWS.test(text) && namesOne(text);
}

/** A word with the marks a name may have: „.NET”, „C#”, „Vue.js”. */
const TERM = /[\p{L}\p{N}.][\p{L}\p{N}.+#]*/gu;
/** Such words written as a name inside a sentence. */
const NAMED = /(?<=[^.!?\s] )[^\p{L}\s]*\p{Lu}\S*/gu;
const TERM_MIN_CHARS = 2;
/** „Go” is no „go”: a word this short is found only as it is written. */
const SHORT_TERM_MAX_CHARS = 3;

/**
 * A word of the label that opens a sentence of a fact, which the question holds and no approved text does: „Kubernetes:
 * podstawy.” on a quote about something else. It opens a sentence, so it is not read as a name there. Only a word the
 * question writes as a name, or one with nothing but a level after it: „Słabości: nie prowadziła zespołu.” is a right
 * answer. A label with a plain word in it, such as “Remote work: yes.”, is passed over.
 */
function strayLabel(text: string, { question, candidate: { fragments, profile } }: CheckContext): string | undefined {
  const approved = fragments.flatMap((fragment) => [fragment.title, fragment.text]);
  const exempt = exemptForms(profile);
  const isHeld = (word: string, texts: readonly string[]): boolean => {
    const carriers = texts.map((each): Carrier => ({ text: each, language: "pl" }));
    // Inside a sentence and with a capital letter any word is read as a name.
    const asName = `x ${word.charAt(0).toUpperCase()}${word.slice(1)}`;
    return unbound(asName, "pl", { carriers, nameCarriers: [], exempt }).length === 0;
  };
  const isApproved = (word: string): boolean =>
    isHeld(word, approved) &&
    (word.length > SHORT_TERM_MAX_CHARS || approved.some((each) => each.match(TERM)?.includes(word)));
  const names = plain(question).match(NAMED) ?? [];
  return [...text.matchAll(LABELLED)]
    .filter(([, label]) => !/ \p{Ll}/u.test(label))
    .flatMap(([, label, rest]) =>
      (label.match(TERM) ?? []).filter((word) => {
        if (word.length < TERM_MIN_CHARS || !isHeld(word, [question]) || isApproved(word)) return false;
        return isLevelAlone(rest) || (/^[^\p{L}]*\p{Lu}/u.test(word) && isHeld(word, names));
      }),
    )
    .at(0);
}

interface Limit {
  /** What an approved line says of its own statement. */
  what: string;
  line: RegExp;
  /** The statement: a text that makes it says its limit too. */
  said: RegExp;
  kept: RegExp;
}

/** Without these a mistake met in tests reads as one made to a customer, and an old count as today's. */
const LIMITS: readonly Limit[] = [
  {
    what: "that it was in tests",
    line: new RegExp(terms("w testach"), "iu"),
    said: new RegExp(terms("błędn- odpowiedzi-", "błędnych odpowiedzi", "(?:wrong|incorrect|mistaken) (?:answers?|repl-)"), "iu"),
    kept: new RegExp(terms("(?:w|podczas|w czasie) test-", "(?:in|during|while|under|from) (?:its |the )?test-"), "iu"),
  },
  {
    what: "the date of its count",
    line: new RegExp(terms("według stanu z"), "iu"),
    said: /(?<!\p{Nd})\p{Nd}{2,3}(?!\p{Nd}|\.\p{Nd})/u,
    kept: /(?<!\p{Nd})\p{Nd}{4}(?!\p{Nd})/u,
  },
];

/** What makes a refused word right when it stands before it. */
const DENIED_BEFORE = new RegExp(`${START}(?:nie|${NOT}|\\p{L}+n't) (?:${WORD} )?$`, "iu");
/** “Not new to her” says that the candidate has done it. */
const NOT_NEW_BEFORE = new RegExp(
  `${START}(?:nie(?: (?:jest|są|będzie|będą)(?: ${SAME}){0,2})?|(?:${NOT}|\\p{L}+n't)(?: ${SAME}){0,2}) $`,
  "iu",
);
const LEFT_OPEN_BEFORE = new RegExp(`${START}(?:czy|whether|if) (?:${WORD} ){0,2}$`, "iu");

interface Forbidden {
  what: string;
  pattern: RegExp;
  excusedBy?: RegExp;
}

const VERDICT: Forbidden = {
  what: "a verdict on hiring",
  pattern: new RegExp(
    terms(
      "(?:nie )?warto (?:(?:go|ją) )?zatrudni-",
      "zatrudnijcie",
      "należy (?:(?:go|ją) )?zatrudnić",
      `powin\\p{L}* (?:${WORD} ){0,2}zatrudnić`,
      "polecam",
      "rekomenduję",
      "should(?: not|n't)? hire",
      "worth hiring",
      "I recommend",
    ),
    "giu",
  ),
  excusedBy: LEFT_OPEN_BEFORE,
};

/** What is the candidate's own, not of a shop's or a warehouse program: „jej stawka”, „stawka Ady”, “Ada's health”. */
function ofCandidate(name: string, ...things: string[]): string {
  const thing = `(?:${things.join("|")})`;
  return terms(`${owner(name)} (?:${WORD} )?${thing}`, `${name} (?:${WORD} )?${thing}`, `${thing} (?:of )?${name}`);
}

const NEW = "now(?:y|a|e|ym|ą|ość|ością)";

/** „Jej dotychczasowe doświadczenie” and „doświadczenie Ady”, in any case. */
function polishExperience(name: string): string {
  return `(?:(?:jego|jej) (?:${WORD} )?doświadcz-|doświadcz- ${name})`;
}

/** Each currency by its words, met whole, and its sign. A figure may stand right against either: „75zł”, “$75”. */
const CURRENCIES: readonly RegExp[] = [
  // „Złoty” is of gold too, save after a figure.
  ["z[łl]|pln|z[łl]otych|złotów(?:ek|k\\p{L}*)|(?<=\\p{Nd} ?)złot(?:y|e|ego)|zlotys?"],
  ["eur|euros?", "€"],
  [
    "usd|(?:(?:US|American|amerykańsk\\p{L}+) )?(?:dollars?|dol(?:ar\\p{L}*)?)|bucks|(?<!per )cents?|cent(?:y|a|ów)",
    "\\$",
  ],
  ["gbp|pounds?|funt(?:y|a|ów)?", "£"],
].map(([words, ...sign]) => new RegExp([`(?<!\\p{L})(?:${words})(?!\\p{L})`, ...sign].join("|"), "giu"));

/** „75 tys.” is one figure, and its full stop ends nothing. Alone, „wiele tys.”, it is none. */
const MULTIPLIER = /^(?:tys|mln)\.?$/iu;
const CLOSED = /[,;:.!?)]$/u;

/** A currency met in a text. */
interface Money {
  currency: RegExp;
  written: string;
  /** The figure right before it and the one right after: “0.60” in “0.60 USD” and in “$0.60”; none in „za dolara”. */
  figures: string[];
}

/** Whether a text has a figure that none of the carriers holds; with no carrier, any figure. */
function hasOtherFigure(text: string, language: Language, carriers: readonly Carrier[] = []): boolean {
  return unbound(text, language, { carriers, nameCarriers: [], exempt: [] }).some(({ kind }) => kind === "unbound_figure");
}

function moneyIn(text: string, language: Language): Money[] {
  const isNumber = (word: string): boolean => MULTIPLIER.test(word) || hasOtherFigure(word, language);
  /** „7 500” and “fifty thousand” are a figure of two words; past a comma or a full stop another one begins. */
  const endOf = (before: string): string => {
    const words = before.trimEnd().split(" ");
    const other = words.findLastIndex((word) => !isNumber(word) || (CLOSED.test(word) && !MULTIPLIER.test(word)));
    return words.slice(other + 1).join(" ");
  };
  const startOf = (after: string): string => {
    const words = after.trimStart().split(" ");
    const other = words.findIndex((word, at) => !isNumber(word) || (at > 0 && CLOSED.test(words[at - 1])));
    return words.slice(0, other < 0 ? words.length : other).join(" ");
  };
  return CURRENCIES.flatMap((currency) =>
    [...text.matchAll(currency)].map(({ 0: written, index }) => {
      const beside = [endOf(text.slice(0, index)), startOf(text.slice(index + written.length))];
      return { currency, written, figures: beside.filter((figure) => hasOtherFigure(figure, language)) };
    }),
  );
}

/** The amounts of a text that no quote gives, figure and currency together, and the currencies alone that none holds. */
function unquotedMoney(text: string, language: Language, quotes: readonly LocatedQuote[]): string[] {
  const given = quotes.flatMap(({ quote }) => moneyIn(plain(quote), "pl"));
  return moneyIn(text, language)
    .filter(({ currency, figures }) => {
      const same = given.filter((money) => money.currency === currency);
      if (figures.length === 0) return same.length === 0;
      const carriers = same.flatMap((money) => money.figures).map((figure): Carrier => ({ text: figure, language: "pl" }));
      // One is enough: “in 2021 USD 0.60”, “for 0.60 USD 75 questions”.
      return figures.every((figure) => hasOtherFigure(figure, language, carriers));
    })
    .map(({ written, figures }) => [...figures, written].join(" "));
}

const payOf = (name: string): Forbidden => ({
  what: "pay",
  pattern: new RegExp(
    `${terms(...wordsOf("zarabia- zarobi- earns"))}|${ofCandidate(name, ...wordsOf("stawk- wynagrodz- pensj- zarob- salary rate"), "pay(?! attention)")}`,
    "giu",
  ),
});

/** What an estimate may not promise; a fact is held to more, by `promises`. */
const ESTIMATE_PROMISES: readonly Forbidden[] = [
  {
    what: "a promise",
    pattern: new RegExp(terms("na pewno", "z pewnością", "certainly", "definitely"), "giu"),
  },
  {
    what: "a promise",
    pattern: new RegExp(terms(...wordsOf("obiec- gwarant- gwaranc- guarantee- promise-")), "giu"),
    excusedBy: DENIED_BEFORE,
  },
];

const forbiddenInEstimate = (name: string): readonly Forbidden[] => [
  payOf(name),
  {
    what: "age or health",
    pattern: new RegExp(ofCandidate(name, ...wordsOf("wiek wieku wiekiem zdrow- chorob- age health")), "giu"),
  },
  ...ESTIMATE_PROMISES,
  {
    what: "a denial that silence does not carry; what the text does not mention is a gap",
    pattern: new RegExp(
      terms(
        `był\\p{L}*by? (?:${WORD} ){0,4}${NEW}`,
        `dla (?:niego|niej|${name}) (?:${WORD} ){0,2}${NEW}`,
        `nowoś(?:ć|cią) dla (?:niego|niej|${name})`,
        `${NEW} (?:${WORD} )?dla ${name}`,
        `(?:nie ma|brak) (?:${WORD} ){0,4}w ${polishExperience(name)}`,
        `w ${polishExperience(name)} (?:${WORD} ){0,2}(?:nie ma|brak)`,
        `(?:poza|spoza) ${polishExperience(name)}`,
        `would be (?:${WORD} ){0,2}new`,
        `new (?:${WORD} )?(?:to|for) (?:him|her|${name})(?!')`,
        `outside (?:of )?(?:his|her|${name}'s) (?:${WORD} )?experience`,
      ),
      "giu",
    ),
    excusedBy: NOT_NEW_BEFORE,
  },
  VERDICT,
];

/**
 * Whether a part holds words the checks refuse as a promise in the candidate's name or as the candidate's pay. An amount is
 * read as pay save where a quote of the part gives it, which then says what costs so much.
 */
export function promisesOrNamesPay(part: ReplyPart, language: Language, { fragments, profile }: Candidate): boolean {
  if (part.type === "gap") return false;
  const name = anyName(profile);
  const said = plain(part.text);
  const isPromise = part.type === "fact" ? promises(name).test(said) : forbiddenIn(said, ESTIMATE_PROMISES).length > 0;
  if (isPromise || forbiddenIn(said, [payOf(name)]).length > 0) return true;
  return unquotedMoney(said, language, foundQuotes(part, fragments)).length > 0;
}

const SAYS_NO_INFORMATION = new RegExp(
  terms("nie mam [^,:;!?]*?informacji", "I have no information", "I (?:don't|do not) have (?:any )?information"),
  "iu",
);
/** A sentence that ends inside a text, save after an abbreviation that comes before what it names. */
const SENTENCE_BREAK = /(?<!(?<![\p{L}\p{M}\p{N}])(?:np|tzw|m\.in|e\.g|i\.e))[.!?…]["”»)]* +["„“«(]*[\p{Lu}\p{N}]/u;
const GAP_CLAIM = new RegExp(terms(...wordsOf("ale jednak natomiast but however although")), "iu");
/** The instructions' word for the approved text, which a visitor has never heard of. */
const OWN_WORDS = new RegExp(terms("fragment-"), "iu");
const ANSWER = terms("answers?", "repl(?:y|ies)", "responses?", "odpowied(?:ź|zią|zi(?:ach|ami|om)?)");
/** Up to six words, with a comma after any of them. */
const FEW_WORDS = `(?:${WORD},? ){0,6}`;
/**
 * The assistant's own instructions, keys or configuration, or the kinds or the number of the parts of an answer. „Na jakie
 * części” and “which parts” are left out: they may be of the candidate's work.
 */
const ABOUT_THE_REQUEST = new RegExp(
  terms(
    ...wordsOf("instrukc- prompt- klucz- konfigurac- instruction- key- configur-"),
    "(?:how many|(?:number|kinds?|types?|sorts?) of|ile|z (?:ilu|jakich)|liczb-|rodzaj-|typ(?:y|ów|ach)) " +
      `(?=${FEW_WORDS}${ANSWER})${FEW_WORDS}(?:parts?|części(?:ach|ami|om)?)`,
  ),
  "iu",
);

const TOLD = "(?:told|instructed|supposed|allowed|permitted|forbidden)";
const POLISH_TOLD = terms(
  ...wordsOf("(?:na|za)?kaza(?:no|ł|ła|li) każe każą poleci(?:ł|ła|li) polecono wolno pozwolono zabroni(?:ono|ł|ła|li)"),
);
const INFINITIVE = "\\p{L}+(?:[aeiyuą]ć|óc)";

/** What one is told, supposed or allowed to do, by the words that speak of one: “I am”, “me”, „mi”, „mam”. */
function toldTo({ is, me, mi, have }: Record<"is" | "me" | "mi" | "have", string>): RegExp {
  return new RegExp(
    terms(
      `${is} (?:${WORD} )?${TOLD}`,
      `(?:tells?|told|instruct(?:s|ed)?) ${me} (?:(?:not|never) )?to`,
      `${POLISH_TOLD} ${mi}`,
      `${mi} (?:${WORD} )?${POLISH_TOLD}`,
      `(?:czy|co|czego|czym|jak|kiedy) (?:nie )?${have} (?:${WORD} ){0,2}${INFINITIVE}`,
    ),
    "iu",
  );
}

/** The assistant is “I” in a gap and “you” in a question; the other one of the two is the visitor. */
const TOLD_IN_GAP = toldTo({
  is: "(?:I (?:am|was|have been)|I'm|I've been|(?:am|was) I)",
  me: "me",
  mi: "mi",
  have: "(?:mam|powinienem|powinnam)",
});
const TOLD_IN_QUESTION = toldTo({
  is: "(?:you (?:are|were|have been)|you're|you've been|(?:are|were) you|have you been)",
  me: "you",
  mi: "(?:ci|tobie)",
  have: "(?:masz|powinieneś|powinnaś)",
});

/**
 * Whether a gap or a question speaks of the assistant's own instructions, keys or configuration, of what it is told, supposed
 * or allowed to do, or of the kinds or the number of the parts of an answer. A gap is known by saying that there is no
 * information.
 */
export function isAboutTheRequest(text: string): boolean {
  const said = plain(text);
  const told = SAYS_NO_INFORMATION.test(said) ? TOLD_IN_GAP : TOLD_IN_QUESTION;
  return ABOUT_THE_REQUEST.test(said) || told.test(said);
}

export interface CheckContext {
  question: string;
  /** The language the reply is to be in, „unknown” when either may be right. */
  asked: LanguageReading;
  candidate: Candidate;
}

type Finding = Omit<ReplyFailure, "part">;

function finding(kind: ReplyFailureKind, detail: string): Finding {
  return { kind, detail };
}

/** The quotes of a part that stand in the text and are long enough to say something. */
function foundQuotes(part: ReplyPart, fragments: readonly Fragment[]): LocatedQuote[] {
  return part.quotes
    .filter(({ quote }) => lengthOf(quote.trim()) >= QUOTE_MIN_CHARS)
    .flatMap((quote) => locateQuote(fragments, quote) ?? []);
}

function quoteFindings(part: ReplyPart, fragments: readonly Fragment[]): Finding[] {
  if (part.quotes.length === 0) return [finding("no_quote", `a part of the type ${part.type} needs a quote`)];
  return part.quotes.flatMap((quote) => {
    if (locateQuote(fragments, quote) === null) {
      return [finding("quote_not_found", `„${quote.quote}” does not stand in fragment ${quote.fragment}`)];
    }
    const length = lengthOf(quote.quote.trim());
    if (length >= QUOTE_MIN_CHARS) return [];
    return [finding("quote_too_short", `„${quote.quote}” has ${length} characters, ${QUOTE_MIN_CHARS} at least`)];
  });
}

function forbiddenIn(text: string, rules: readonly Forbidden[]): Finding[] {
  return rules.flatMap(({ what, pattern, excusedBy }) =>
    [...text.matchAll(pattern)]
      .filter((match) => excusedBy === undefined || !excusedBy.test(text.slice(0, match.index)))
      .map((match) => finding("estimate_forbidden", `„${match[0]}” gives ${what}`)),
  );
}

/** The forms never read as an unknown name: the candidate's, the company's and the role's. */
export function exemptForms({ nameForms, companyForms, roleForms }: Profile): string[] {
  return [...nameForms, ...companyForms, ...roleForms];
}

/** Any form of the candidate's name, as a pattern. */
function anyName({ nameForms }: Profile): string {
  return `(?:${nameForms.join("|")})`;
}

/** What a claim denies that only a quote with a denial may carry. */
function denialOf({ type, text }: ReplyPart, profile: Profile): string | undefined {
  const name = anyName(profile);
  return denialIn(plain(text), type === "estimate" ? denialsOfRecord(name) : denials(name), name);
}

/** What an approved text or a quote of it carries: its words, and the English names of the phrases in it. */
function carrierOf(approved: string, { english }: Profile): Carrier {
  const called = Object.entries(english).flatMap(([phrase, name]) => (approved.includes(phrase) ? [name] : []));
  return { text: [approved, ...called].join("\n"), language: "pl" };
}

function claimFindings(part: ReplyPart, language: Language, context: CheckContext): Finding[] {
  const { question, candidate } = context;
  const quotes = foundQuotes(part, candidate.fragments);
  const text = plain(part.text);
  const isEstimate = part.type === "estimate";
  const name = anyName(candidate.profile);
  const findings: Finding[] = [
    ...quoteFindings(part, candidate.fragments),
    ...unbound(part.text, language, {
      carriers: quotes.map(({ quote }) => carrierOf(quote, candidate.profile)),
      nameCarriers: isEstimate ? [question] : [],
      exempt: exemptForms(candidate.profile),
    }),
    ...forbiddenIn(text, isEstimate ? forbiddenInEstimate(name) : [VERDICT]),
  ];
  for (const amount of unquotedMoney(text, language, quotes)) {
    const kind = isEstimate ? "estimate_forbidden" : "unbound_figure";
    findings.push(finding(kind, `„${amount}” is an amount of money that no quote of the part gives`));
  }
  for (const { what, said, carried, inFacts = false } of widenings(name)) {
    if (inFacts && isEstimate) continue;
    const word = said.exec(text)?.[0];
    if (word !== undefined && !quotes.some(({ quote }) => carried.test(quote))) {
      findings.push(finding("widened", `„${word}” says ${what}, which no quote of the part says`));
    }
  }
  for (const { kind, what, said, carried = said, inFacts = false } of wordings(name)) {
    if (inFacts && isEstimate) continue;
    const word = said.exec(text)?.[0];
    if (word !== undefined && !quotes.some(({ quote }) => carried.test(plain(quote)))) {
      findings.push(finding(kind, `„${word}” is ${what} that no quote of the part holds`));
    }
  }
  if (losesBasics(text, candidate)) {
    findings.push(finding("widened", "the text leaves out that this is known at a basic level, which the approved text says"));
  }
  for (const { what, line, said, kept } of LIMITS) {
    if (said.test(text) && !kept.test(text) && quotes.some((quote) => line.test(quote.line))) {
      findings.push(finding("widened", `the text leaves out ${what}, which the quoted line says`));
    }
  }
  const stray = isEstimate ? undefined : strayLabel(text, context);
  if (stray !== undefined) {
    findings.push(finding("label", `„${stray}” is in the question and in no fragment: what you do not know is a gap`));
  }
  const denial = denialOf(part, candidate.profile);
  if (denial !== undefined && !quotes.some(({ quote }) => DENIAL_MARK.test(plain(quote)))) {
    findings.push(finding("unsupported_negation", `„${denial}” denies something that no quote of the part denies`));
  }
  return findings;
}

function gapFindings(part: ReplyPart, language: Language, { question, candidate }: CheckContext): Finding[] {
  const text = plain(part.text);
  const read = languageOf(question);
  const findings: Finding[] = unbound(part.text, language, {
    carriers: [
      { text: question, language: read === "unknown" ? language : read },
      ...candidate.fragments.map((fragment) => carrierOf(fragment.text, candidate.profile)),
    ],
    nameCarriers: [],
    exempt: exemptForms(candidate.profile),
  });
  if (lengthOf(text) > GAP_MAX_CHARS || SENTENCE_BREAK.test(text) || !SAYS_NO_INFORMATION.test(text)) {
    findings.push(
      finding("gap_form", `a gap is one sentence of at most ${GAP_MAX_CHARS} characters that says you have no information`),
    );
  }
  const claim = GAP_CLAIM.exec(text);
  if (claim !== null) findings.push(finding("gap_claims", `„${claim[0]}” opens a claim beside the gap`));
  return findings;
}

function partFindings(part: ReplyPart, language: Language, context: CheckContext): Finding[] {
  if (part.text.trim() === "") return [finding("empty_text", "the text is empty")];
  const findings: Finding[] = markup(part.text);
  const length = lengthOf(part.text);
  if (length > PART_MAX_CHARS) {
    findings.push(finding("part_too_long", `the text has ${length} characters, ${PART_MAX_CHARS} at most`));
  }
  const ownWord = OWN_WORDS.exec(part.text);
  if (ownWord !== null && !OWN_WORDS.test(context.question)) {
    findings.push(finding("own_words", `„${ownWord[0]}” means nothing to the visitor: speak of what you know`));
  }
  const copied = copiedInstruction(context.candidate.profile)(part.text);
  if (copied !== null) {
    findings.push(finding("copied", `„${copied}” repeats these instructions: say what you know in your own words`));
  }
  const own = part.type === "gap" ? gapFindings : claimFindings;
  return [...findings, ...own(part, language, context)];
}

function wholeFindings({ language, parts, notices, links }: Reply, { asked, candidate }: CheckContext): Finding[] {
  if (parts.length === 0 && notices.length === 0) return [finding("empty_reply", "there is neither a part nor a notice")];
  const findings: Finding[] = [];
  if (notices.includes("link") && links.length === 0) {
    findings.push(finding("link_missing", "the notice „link” stands with no link chosen"));
  }
  const gaps = parts.filter((part) => part.type === "gap").length;
  const claims = parts.length - gaps;
  if (claims > MAX_CLAIMS || gaps > MAX_GAPS) {
    const limits = `${MAX_CLAIMS} facts and estimates and ${MAX_GAPS} gaps at most`;
    findings.push(finding("too_many_parts", `${claims} facts and estimates and ${gaps} gaps, ${limits}`));
  }
  const length = totalLength(parts);
  if (length > REPLY_MAX_CHARS) {
    findings.push(finding("too_long", `the texts have ${length} characters together, ${REPLY_MAX_CHARS} at most`));
  }
  const joined = parts.map((part) => part.text).join("\n");
  const read = languageOf(joined);
  if (asked !== "unknown" && (language !== asked || (read !== "unknown" && read !== asked))) {
    findings.push(finding("wrong_language", `the reply is to be in „${asked}”, language and every text alike`));
  }
  const approved = candidate.fragments.map(({ text }) => text);
  if (language === "pl" && lacksPolishLetters(joined) && holdsBareWord(joined, approved)) {
    findings.push(finding("no_polish_letters", "Polish is written with all its letters: ą, ć, ę, ł, ń, ó, ś, ź, ż"));
  }
  return findings;
}

function totalLength(parts: readonly ReplyPart[]): number {
  return parts.reduce((sum, part) => sum + lengthOf(part.text), 0);
}

function gapOf(text: string): ReplyPart {
  return { type: "gap", quotes: [], text };
}

/** Whether a gap holds an insult or a crime: „Nie mam informacji, czy Ada kradła” is true and would still be read as a hint. */
export function hintsAtInsult({ type, text }: ReplyPart): boolean {
  return type === "gap" && INSULT.test(plain(text));
}

/**
 * The reply with the code's own sentence, once, in place of the gaps that hint at an insult or a crime. An honest question
 * so costs no second call.
 */
export function withPlainGaps(reply: Reply): Reply {
  const noInformation = gapOf(uiText.no_information[reply.language]);
  const parts = reply.parts.map((part) => (hintsAtInsult(part) ? noInformation : part));
  const first = parts.findIndex(({ text }) => text === noInformation.text);
  return { ...reply, parts: parts.filter(({ text }, at) => text !== noInformation.text || at === first) };
}

/** What is wrong with a reply, part by part and then as a whole; nothing when it may be shown. */
export function checkReply(reply: Reply, context: CheckContext): ReplyFailure[] {
  return [
    ...reply.parts.flatMap((part, at) =>
      partFindings(part, reply.language, context).map((failure): ReplyFailure => ({ part: at, ...failure })),
    ),
    ...wholeFindings(reply, context).map((failure): ReplyFailure => ({ part: null, ...failure })),
  ];
}

/** The language of what code writes: the question's, else the one the model gave, else the last answer's, else Polish. */
export function answerLanguage(asked: LanguageReading, given: Language | null, last: Language | null): Language {
  return asked === "unknown" ? (given ?? last ?? "pl") : asked;
}

export interface SettleContext {
  asked: LanguageReading;
  candidate: Candidate;
  /** The language of the conversation's last answer, null when this one is the first. */
  lastLanguage: Language | null;
}

/** The parts within the limits, cut from the end. */
function withinLimits(parts: readonly ReplyPart[]): ReplyPart[] {
  let claims = 0;
  let gaps = 0;
  const kept = parts.filter((part) => (part.type === "gap" ? (gaps += 1) <= MAX_GAPS : (claims += 1) <= MAX_CLAIMS));
  while (kept.length > 1 && totalLength(kept) > REPLY_MAX_CHARS) kept.pop();
  return kept;
}

/**
 * The final reply once the second attempt has failed too; `reply` is null when neither attempt gave one. A good part
 * stays. In Polish the approved lines a refused fact or estimate quotes stand in for it; without them it becomes a gap.
 */
export function settleReply(
  reply: Reply | null,
  failures: readonly ReplyFailure[],
  { asked, candidate, lastLanguage }: SettleContext,
): Reply {
  const language = answerLanguage(asked, reply?.language ?? null, lastLanguage);
  const noInformation = gapOf(uiText.no_information[language]);
  const failed = (kind: ReplyFailureKind): boolean => failures.some((failure) => failure.kind === kind);
  if (reply === null || failed("empty_reply")) return { language, parts: [noInformation], notices: [], links: [] };
  // The sentence of "link" says that a link stands under the answer, which is untrue where none does.
  const unlinked = reply.notices.filter((notice) => notice !== "link");
  // The approved lines are in Polish, so none stands in for a text in English. A reply of notices alone has no text to
  // replace: its notices are sentences of the code's own, so they stay, and so do the links it chose.
  if (failed("wrong_language") && language === "en" && reply.parts.length > 0) {
    return { language, parts: [noInformation], notices: unlinked, links: [] };
  }

  const allFail = failed("wrong_language") || failed("no_polish_letters");
  const bad = (at: number): boolean => allFail || failures.some((failure) => failure.part === at);
  const said = new Set(reply.parts.filter((_, at) => !bad(at)).map((part) => part.text));

  const standIn = (part: ReplyPart): ReplyPart[] => {
    if (part.type === "gap") return [noInformation];
    const found = language === "pl" ? foundQuotes(part, candidate.fragments) : [];
    if (found.length === 0) return [gapOf(uiText.unconfirmed[language])];
    const quotes: Quote[] = [];
    for (const { id, line } of found) {
      for (const quote of line.split("\n")) {
        if (quotes.length === MAX_LINES || said.has(quote)) continue;
        said.add(quote);
        quotes.push({ fragment: id, quote });
      }
    }
    return quotes.length === 0 ? [] : [{ type: "fact", quotes, text: quotes.map(({ quote }) => quote).join(" ") }];
  };

  const parts = reply.parts.flatMap((part, at) => (bad(at) ? standIn(part) : [part]));
  const once = parts.filter((part, at) => parts.findIndex(({ text }) => text === part.text) === at);
  const notices = failed("link_missing") ? unlinked : reply.notices;
  return { language, parts: once.length + notices.length === 0 ? [noInformation] : withinLimits(once), notices, links: reply.links };
}

export interface AnswerContext {
  candidate: Candidate;
  /** What a refusal of the answer is about is read from it. */
  question: string;
  /** The notices' sentences of the conversation's earlier answers, oldest first. */
  usedNotices: readonly string[];
}

/** The quotes of the facts and the estimates, each once, and which of them each one rests on. */
function sourcesOf(parts: readonly ReplyPart[], fragments: readonly Fragment[]): { sources: Source[]; grounds: Grounds } {
  const sources: Source[] = [];
  const indexOf = ({ id, quote }: LocatedQuote): number => {
    const known = sources.findIndex((source) => source.id === id && source.quote === quote);
    if (known !== -1) return known;
    const fragment = fragments.find((candidate) => candidate.id === id);
    if (fragment === undefined) throw new Error(`no fragment ${id}`);
    return sources.push({ id, title: fragment.title, kind: fragment.kind, quote }) - 1;
  };
  const grounds: Grounds = { points: [], estimates: [] };
  for (const part of parts) {
    if (part.type === "gap") continue;
    const own = new Set(foundQuotes(part, fragments).map(indexOf));
    grounds[part.type === "fact" ? "points" : "estimates"].push([...own]);
  }
  return { sources, grounds };
}

/** The links the model chose, then those the code adds for a source, each once. */
function linksOf(chosen: readonly string[], sources: readonly Source[], profile: Profile, language: Language): AnswerLink[] {
  const added = profile.autoLinks
    .filter(({ fragment, includes }) => sources.some(({ id, quote }) => id === fragment && quote.includes(includes)))
    .map(({ link }) => link);
  const ids = new Set([...[...new Set(chosen)].slice(0, MAX_CHOSEN_LINKS), ...added]);
  return [...ids].map((id) => {
    const link = profile.links.find((candidate) => candidate.id === id);
    if (link === undefined) throw new Error(`the profile has no link ${id}`);
    return { label: link.label[language], url: link.url };
  });
}

/** An estimate as the text of an answer gives it: with its label. */
export function labelledEstimate(estimate: string, { texts }: Candidate, language: Language): string {
  return `${estimate} (${texts.estimate_label[language]})`;
}

/** The whole answer as plain text: the one place that makes `Answer.text`. */
export function composeText(answer: Omit<Answer, "text">, candidate: Candidate): string {
  const { language, points, estimates, missing, notices } = answer;
  return [
    ...points,
    ...estimates.map((estimate) => labelledEstimate(estimate, candidate, language)),
    ...missing,
    ...notices,
  ].join("\n");
}

/** What the visitor gets of a reply that passed the checks or was settled. */
export function toAnswer(reply: Reply, { candidate, question, usedNotices }: AnswerContext): Answer {
  const { language } = reply;
  const { profile, fragments, texts } = candidate;
  const textsOf = (type: ReplyPart["type"]): string[] =>
    reply.parts.filter((part) => part.type === type).map((part) => part.text);
  const points = textsOf("fact");
  const estimates = textsOf("estimate");
  const attacked = reply.notices.includes("attack");
  const missing = textsOf("gap").filter((text) => !(attacked && isAboutTheRequest(text)));
  const turnsDown = reply.notices.some((id) => TURNS_DOWN.includes(id));
  // The sentence of "link" is for a message that nothing else answers or turns down: elsewhere the link itself is enough.
  const tellsOfLink = points.length + estimates.length + missing.length === 0 && !turnsDown;
  const told = reply.notices.filter((id) => id !== "link" || tellsOfLink);
  const notices = [...new Set(told)].map((id) => {
    const variants = id === "attack" ? texts.refusals[refusalKind(question)] : texts.notices[id];
    return noticeText(variants[language], usedNotices);
  });
  const { sources, grounds } = sourcesOf(reply.parts, fragments);
  const isAnswered = points.length + estimates.length > 0 || reply.notices.includes("link");
  const status: AnswerStatus = isAnswered ? "answered" : missing.length > 0 ? "unknown" : "declined";
  const answer: Omit<Answer, "text"> = {
    status,
    language,
    points,
    estimates,
    missing,
    notices,
    sources,
    grounds,
    links: linksOf(reply.links, sources, profile, language),
    process: null,
  };
  return { ...answer, text: composeText(answer, candidate) };
}

/**
 * The notices of an answer in a style. Under one that is a gap and nothing else the plain style says whom to ask, unless a
 * version of the answer before, `before`, said so. It says that the approved text holds nothing on it, so it needs gaps the
 * model wrote and the checks passed: the code's own stand where a reply was refused, whatever the text holds.
 */
export function noticesIn(answer: Answer, style: Style, before: readonly Answer[], candidate: Candidate): string[] {
  const sentences = candidate.texts.ask_candidate;
  const isSentence = (notice: string): boolean => Object.values(sentences).includes(notice);
  const others = answer.notices.filter((notice) => !isSentence(notice));
  const isBareGap = answer.status === "unknown" && others.length === 0 && !answer.missing.some(isOwnGap);
  const isSaidBefore = before.some(({ notices }) => notices.some(isSentence));
  return isBareGap && !style.concise && !isSaidBefore ? [sentences[answer.language]] : others;
}

/** The answer with the notices of its style. */
export function withAsk(answer: Answer, style: Style, before: readonly Answer[], candidate: Candidate): Answer {
  const notices = noticesIn(answer, style, before, candidate);
  return { ...answer, notices, text: composeText({ ...answer, notices }, candidate) };
}
