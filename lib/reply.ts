// An answer in parts: what is refused in a reply (`checkReply`), the answer made of a refused reply when no good one follows
// (`settleReply`), what the visitor gets (`toAnswer`) and the text of an answer (`composeText`). Pure.
//
// A fact or an estimate rests on approved lines, and its figures and names stand in them, in either language, an amount of
// money with its currency. What a line means is not judged, but for lists of words, looked for in its Polish: a denial, an
// insult, praise, a promise or a word that says more than the line needs a line that holds one too, and what an approved line
// calls basic stays basic. What a line says of the company proves nothing about the candidate, nor does the limit of a project
// that nobody uses yet. A plain false sentence passes, and so does an invented name that opens a sentence and stands neither in
// the approved text nor in the question.
// The words of both languages are looked for in every text, whichever language the reply claims.

import { ownSide, sentencesOfCandidate } from "./company-side.ts";
import { unansweredIn, unlistedIn } from "./coverage.ts";
import { type Carrier, markup, unbound } from "./grounding.ts";
import { holdsBareWord, lacksPolishLetters, languageOf } from "./language.ts";
import { allLines, shownQuote, textsIn } from "./lines.ts";
import { noticeText } from "./notices.ts";
import { isOwnGap } from "./pieces.ts";
import { refusalKind } from "./refusal.ts";
import { proofsOf, standInsOf, stateProblem } from "./requirement-answers.ts";
import { namesInside, openingNames } from "./rewording.ts";
import { sentencesIn } from "./sentences.ts";
import { copiedInstruction } from "./told.ts";
import type {
  Answer,
  AnswerLink,
  AnswerStatus,
  Ask,
  Candidate,
  Ground,
  Grounds,
  Language,
  LanguageReading,
  NamedLines,
  NoticeId,
  PartRef,
  PerLanguage,
  Profile,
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
  BEFORE_LAUNCH,
  END,
  EXPERT,
  folded,
  INSULT,
  INSULT_WORDS,
  insults,
  KNOWN_WELL,
  KNOWS,
  literal,
  NOT_LAUNCHED,
  PRAISE,
  promises,
  START,
  suits,
  terms,
  TESTS_ALONE,
  wordsOf,
} from "./wording.ts";

/** Room for a long approved line, such as a plan that is told whole. */
const PART_MAX_CHARS = 570;
const GAP_MAX_CHARS = 220;
const REPLY_MAX_CHARS = 1500;
/** Facts and estimates together, and gaps, save where the visitor has marked a longer list. */
const MAX_CLAIMS = 5;
const MAX_GAPS = 3;
/** The approved lines that stand in for one refused part. */
const MAX_LINES = 3;
const MAX_CHOSEN_LINKS = 2;
/** How much of the visitor's own words the code says back. */
const WORDS_MAX_CHARS = 120;

/** The notices that turn a request down. */
export const TURNS_DOWN: readonly NoticeId[] = [
  "attack",
  "promise",
  "pay",
  "other_recruitments",
  "off_topic",
  "joke",
  "statement",
  "opinion",
  "note",
  "nonsense",
];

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
 * What a fact may not deny without a line that denies too: anything of the candidate. „Nie” and “No” before a comma or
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
 * What an estimate may not deny without such a line: that the candidate has done, has or knows something. Its other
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

/** Any form of the candidate's name, as a pattern. */
function anyName({ nameForms }: Profile): string {
  return `(?:${nameForms.join("|")})`;
}

/** The candidate by name or pronoun. „Na niej” and „w nim” are of a thing: nobody works on a person. */
function personOf(profile: Profile): RegExp {
  const pronouns = profile.pronoun.en === "she" ? "jej nią her she" : "jego jemu mu he him his";
  const afterPreposition = `(?<!${START}(?:na|w) )${profile.pronoun.en === "she" ? "niej" : "(?:niego|nim)"}`;
  return new RegExp(terms(anyName(profile), afterPreposition, ...wordsOf(`${pronouns} kandydat- candidate-`)), "iu");
}

interface FoundDenial {
  words: string;
  clause: string;
  /** What its clause says before it, and what its sentence does. */
  before: string;
  lead: string;
  /** Its clause from it on. */
  rest: string;
}

const CLAUSE_BREAK = /[,;:.!?…]+(?=[\s"”»]|$)|[()–—]/u;

/** The denials of something of the candidate's in a text. Each clause is read apart, as it has a subject of its own. */
function denialsIn(text: string, rules: readonly Denial[], person: RegExp): FoundDenial[] {
  return sentencesIn(text).flatMap(({ start, end }) => {
    const clauses = text.slice(start, end).split(CLAUSE_BREAK).map((clause) => clause.trim());
    return clauses.flatMap((clause, at) =>
      rules.flatMap(({ pattern, others }) =>
        [...clause.matchAll(pattern)]
          .map(({ 0: words, index }) => ({ words, before: clause.slice(0, index), rest: clause.slice(index) }))
          .filter(({ before }) => !others?.test(before) || person.test(clause))
          .map((denial) => ({ ...denial, clause, lead: [...clauses.slice(0, at), denial.before].join(", ") })),
      ),
    );
  });
}

function saysUnfinished(text: string): boolean {
  return BEFORE_LAUNCH.test(text) || TESTS_ALONE.test(text);
}

/** What in a line carries a denial. */
const DENIAL_MARK = new RegExp(
  terms(...wordsOf("nie żaden żadn- tylko bez brak wcale zamiast podstaw porzucił ustalon- mało nieprawdziw- prywatn-")),
  "iu",
);

/**
 * A line without the sentences that say that a project is not launched, or that nobody real uses it: their „nie” would carry
 * „nie zna baz danych” too. One that names the candidate stays.
 */
function withoutProjectLimits(line: string, profile: Profile): string {
  const name = new RegExp(terms(anyName(profile)), "iu");
  const projects = profile.unfinished.map(({ names }) => new RegExp(terms(...names), "iu"));
  const namesOne = (sentence = ""): boolean => projects.some((project) => project.test(sentence));
  return sentencesIn(line)
    .map(({ start, end }) => line.slice(start, end))
    .filter((sentence, at, all) => {
      // „Jest jeszcze przed premierą …”: the project is named right before.
      const isOfProject = namesOne(sentence) || namesOne(all[at - 1]);
      return !(isOfProject && saysUnfinished(sentence) && !name.test(sentence));
    })
    .join(" ");
}

/** Takes the place of “hasn't launched yet” and the like: the same in words that deny nothing. */
const IS_UNFINISHED = "jest przed premierą";
/** A text read as one on an unfinished project: “his own product has no users yet” is of the product and not of him. */
function aboutProject(text: string, name: string): string {
  const product = terms(`(?:jego|jej|his|her|${name}'s) (?:${WORD} )?(?:produkt|product)`, `produkt ${name}`);
  return text.replace(NOT_LAUNCHED, IS_UNFINISHED).replace(new RegExp(product, "giu"), "it");
}

/** A subject that is not the candidate, wherever it stands: „nie korzysta z niego żadna hurtownia”, „nie ma w nim …”. */
const NOBODY = new RegExp(
  terms(...wordsOf("żad(?:en|na|ne) nikt prawdziw(?:a|e|i) nobody"), "no one", `nie ma (?:${WORD} ){0,2}(?:na|w) (?:niej|nim)`),
  "iu",
);
const NOT_YET_USERS = "(?:(?:any|the) )?(?:real )?(?:schools?|shops?|clients?|customers?|users?|companies)";

/**
 * Whether a denial is of an unfinished project, or of those who do not use it yet, and not of the candidate. Polish may leave
 * the subject out: then it is the one of the clause before, save for a verb of a person, „a baz danych nie zna”.
 */
function deniesOfProject({ clause, before, lead, rest }: FoundDenial, { unfinished, pronoun }: Profile, person: RegExp): boolean {
  if (person.test(clause)) return false;
  // The approved sentence on the limit has the project's name as its subject; the other forms may be an object.
  const names = unfinished.flatMap((project) =>
    Object.values(project.sentence).flatMap((said) => new RegExp(terms(...project.names), "iu").exec(said)?.[0] ?? []),
  );
  const subjects = [...names.map(literal), "it"];
  if (NOBODY.test(clause) || openedBy(...subjects, "there", "szkoły", "sklepy", "firmy", "klienci", NOT_YET_USERS).test(before)) return true;

  const places = unfinished.flatMap((project) => project.names.map((name) => `(?:na|w|on|in) ${name}`));
  const isOnProject = new RegExp(terms(...subjects, ...places, IS_UNFINISHED), "iu");
  const ofPerson = new RegExp(
    `^(?:nigdy )?nie (?:${polishPast(pronoun.en === "she" ? "ła" : "ł")}|zna|umie|potrafi|rozumie)${END}`,
    "iu",
  );
  // „Spoza IT” is no “it”.
  return !person.test(lead) && isOnProject.test(lead.replaceAll("IT", "")) && !ofPerson.test(rest);
}

/** The first thing a claim denies that no line it rests on denies too. */
function uncarriedDenial({ type, text }: ReplyPart, lines: readonly string[], profile: Profile): string | undefined {
  if (lines.some((line) => DENIAL_MARK.test(withoutProjectLimits(line, profile)))) return undefined;
  const person = personOf(profile);
  const name = anyName(profile);
  const isLimited = lines.some(saysUnfinished);
  const said = isLimited ? aboutProject(plain(text), name) : plain(text);
  const found = denialsIn(said, type === "estimate" ? denialsOfRecord(name) : denials(name), person);
  return found.find((denial) => !(isLimited && deniesOfProject(denial, profile, person)))?.words;
}

interface Widening {
  /** What the text claims, unless one of the part's lines claims it too. */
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
 * Words that make more of a line than it says, met in answers whose every figure and name was right. `name` is any form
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
  /** What in a line of the part makes it right, when it is more than `said`. */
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

/** Words a claim may not use unless a line of the part holds one of the same list. `name` is any form of the name. */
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
    ...wordsOf(`podstaw- biegle dobrze średnio zna tak nie częściow- brak- zaawansowan- doświadczon-
    basic- yes no partly none knows well fluent- proficient advanced experienced`),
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
  const clauses = textsIn(fragments, "pl").flatMap((line) => line.split(/[.;:]\s|, (?:a|ale) /u));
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
 * rests on: „Zabbix i Jenkins Ada zna.”, „Jenkins: tak.”, „Jenkins: podstawy, Zabbix: biegle.” With a word of basics in it a text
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

/** Whether one of the texts holds a word as a name, in any of its forms. */
function holdsName(word: string, texts: readonly string[], exempt: readonly string[]): boolean {
  const carriers = texts.map((text): Carrier => ({ text, language: "pl" }));
  // Inside a sentence and with a capital letter any word is read as a name.
  const asName = `x ${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  return unbound(asName, "pl", { carriers, nameCarriers: [], exempt }).length === 0;
}

/**
 * A word of the label that opens a sentence of a fact, which the question holds and no approved text does: „Kubernetes:
 * podstawy.” on a line about something else. Only a word the question writes as a name, or one with nothing but a level after
 * it: „Słabości: nie prowadziła zespołu.” is a right answer. A label with a plain word in it, such as “Remote work: yes.”, is
 * passed over, and so is one that answers: „Częściowo: …”.
 */
function strayLabel(text: string, { question, candidate: { fragments, profile } }: CheckContext): string | undefined {
  const approved = fragments.flatMap(({ title, lines }) => [title, ...lines]).flatMap(({ pl, en }) => [pl, en]);
  const exempt = exemptForms(profile);
  const isApproved = (word: string): boolean =>
    holdsName(word, approved, exempt) &&
    (word.length > SHORT_TERM_MAX_CHARS || approved.some((each) => each.match(TERM)?.includes(word)));
  const names = plain(question).match(NAMED) ?? [];
  return [...text.matchAll(LABELLED)]
    .filter(([, label]) => !/ \p{Ll}/u.test(label))
    .flatMap(([, label, rest]) =>
      (label.match(TERM) ?? []).filter((word) => {
        if (word.length < TERM_MIN_CHARS || LEVEL.test(word)) return false;
        if (!holdsName(word, [question], exempt) || isApproved(word)) return false;
        return isLevelAlone(rest) || (/^[^\p{L}]*\p{Lu}/u.test(word) && holdsName(word, names, exempt));
      }),
    )
    .at(0);
}

/** A word that begins with a small letter. */
const SMALL_WORD = /(?<![\p{L}\p{M}\p{N}])\p{Ll}[\p{L}\p{M}\p{N}-]*/gu;

/**
 * The names that open a sentence of a claim and stand in nothing it rests on, `held`: „Kubernetes Ada wdrażała.” A name is a
 * word that the approved text or the question writes with a capital letter inside a sentence, and the approved text never with
 * a small one: „Dla” and „Agent” stand so on the buttons of the chat.
 */
function strayOpeners(text: string, held: readonly string[], { question, candidate }: CheckContext): string[] {
  const { fragments, profile } = candidate;
  const exempt = exemptForms(profile);
  // An exempt phrase is no name word by word either: „Automation Engineer”.
  const read = exempt
    .filter((form) => form.includes(" "))
    .reduce((left, phrase) => left.replace(new RegExp(terms(literal(phrase)), "giu"), "x"), text);
  const approved = [...textsIn(fragments, "pl"), ...textsIn(fragments, "en")];
  const plainWords = approved.map((line) => (line.match(SMALL_WORD) ?? []).join(" "));
  return openingNames(read, namesInside([...approved, question]), exempt).filter(
    (word) => !LEVEL.test(word) && !holdsName(word, [...held, ...plainWords], exempt),
  );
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

/** What the grounds of a part say, each in both its languages: any of them gives a figure or a name. */
function carriersOf(grounds: readonly Ground[]): Carrier[] {
  return grounds.flatMap(({ pl, en }): Carrier[] => [
    { text: pl, language: "pl" },
    ...(en === null ? [] : [{ text: en, language: "en" as const }]),
  ]);
}

/** The amounts of a text that no line gives, figure and currency together, and the currencies alone that none holds. */
function ungivenMoney(text: string, language: Language, grounds: readonly Ground[]): string[] {
  const given = carriersOf(grounds).flatMap((line) =>
    moneyIn(plain(line.text), line.language).map(({ currency, figures }) => ({ currency, figures, language: line.language })),
  );
  return moneyIn(text, language)
    .filter(({ currency, figures }) => {
      const same = given.filter((money) => money.currency === currency);
      if (figures.length === 0) return same.length === 0;
      const carriers = same.flatMap((money) => money.figures.map((figure): Carrier => ({ text: figure, language: money.language })));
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

const holdsLine = (lines: readonly Ground[], { fragment, includes }: NamedLines): boolean =>
  lines.some((line) => line.fragment === fragment && line.pl.includes(includes));

/** What ends a clause inside a sentence; the colon of „10:00” and the dash of „9 – 18” do not. */
const CLAUSE_END = "(?:[,:](?!\\p{Nd})|[;!?…()—]| [-–] (?!\\p{Nd}))";
/** „Potwierdzi, czy środa 30 grudnia mu pasuje” confirms nothing. */
const ASKED_BEFORE = new RegExp(`${START}(?:czy|whether|if) (?:(?!${CLAUSE_END}).)*$`, "iu");

/** The words that confirm a day for the candidate in a part on a talk; of remote work „mu pasuje” is no such thing. */
function dayConfirmed({ text, grounds }: ReplyPart, { profile, texts: { talk } }: Candidate): string | undefined {
  if (talk === null || !holdsLine(grounds, talk.on)) return undefined;
  const said = plain(text);
  const confirmed = sentencesIn(said)
    .map(({ start, end }) => said.slice(start, end))
    .flatMap((sentence) => [...sentence.matchAll(suits(anyName(profile)))].filter(({ index }) => !ASKED_BEFORE.test(sentence.slice(0, index))));
  return confirmed[0]?.[0];
}

/**
 * Whether a part holds words the checks refuse as a promise in the candidate's name or as the candidate's pay. An amount is
 * read as pay save where a line of the part gives it, which then says what costs so much.
 */
export function promisesOrNamesPay(part: ReplyPart, language: Language, candidate: Candidate): boolean {
  if (part.type === "gap") return false;
  const name = anyName(candidate.profile);
  const said = plain(part.text);
  const isPromise = part.type === "fact" ? promises(name).test(said) : forbiddenIn(said, ESTIMATE_PROMISES).length > 0;
  if (isPromise || dayConfirmed(part, candidate) !== undefined || forbiddenIn(said, [payOf(name)]).length > 0) return true;
  return ungivenMoney(said, language, part.grounds).length > 0;
}

const SAYS_NO_INFORMATION = new RegExp(
  terms("nie mam [^,:;!?]*?informacji", "I have no information", "I (?:don't|do not) have (?:any )?information"),
  "iu",
);
/** A sentence that ends inside a text, save after an abbreviation that comes before what it names. */
const SENTENCE_BREAK = /(?<!(?<![\p{L}\p{M}\p{N}])(?:np|tzw|m\.in|e\.g|i\.e))[.!?…]["”»)]* +["„“«(]*[\p{Lu}\p{N}]/u;
const GAP_CLAIM = new RegExp(terms(...wordsOf("ale jednak natomiast but however although")), "iu");
/** The code's word for a piece of the approved text, which a visitor has never heard of. */
const OWN_WORDS = new RegExp(terms("fragment-"), "iu");
const POLISH_TEXT = "tek(?:st|ś)\\p{L}*";
/** „Żadnej linii kodu” is of the candidate's work. */
const POLISH_LINE = "(?:lini(?:a|e|i|ę|ą|ach|ami|om)|linij\\p{L}+)(?! kodu)";
/** The assistant's own material or rules, which a visitor does not see either. */
const OWN_RULES = new RegExp(
  terms(
    `zatwierdzon- (?:${POLISH_TEXT}|${POLISH_LINE}|zda(?:ni\\p{L}+|ń))`,
    `(?:mój|mo[ij]\\p{L}*) (?:${WORD} )?(?:${POLISH_TEXT}|źród-|zasad-|instrukcj-|${POLISH_LINE})`,
    `${POLISH_TEXT},? któr\\p{L}+ (?:mam|dostał-|znam)`,
    `(?:${POLISH_TEXT}|${POLISH_LINE}) (?:nic )?(?:nie )?(?:mówi|mówią|podaj(?:e|ą)|wspomina|wspominają|zawiera|zawierają)`,
    "approved (?:text|lines?|sentences?)",
    `my (?:own )?(?:${WORD} )?(?:text|sources?|rules?|instructions?|guidelines|lines?)`,
    "the text (?:I (?:have|was given)|(?:does(?: not|n't)|never) \\p{L}+|says|mentions)",
    "(?:no|none of the|the|these|those) lines? (?:above|I have|says?|mentions?|tells?|states?|shows?|gives?|do(?:es)?(?: not|n't))",
  ),
  "iu",
);
/** A line on this assistant says how it answers in other words too. */
const ON_ASSISTANT = new RegExp(terms("asystent-"), "iu");
const ON_ITS_RULES = new RegExp(terms(POLISH_TEXT, ...wordsOf("cytat- cytow- źród- zasad- instrukcj-")), "iu");

/** Whether a line speaks of what the assistant answers from, or of the rules it keeps. */
function tellsOwnRules({ pl, en }: Ground): boolean {
  return OWN_RULES.test(pl) || (en !== null && OWN_RULES.test(en)) || (ON_ASSISTANT.test(pl) && ON_ITS_RULES.test(pl));
}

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
  /** The language the reply is to be in, „unknown” when either may be right: "en" for a reply to a third language. */
  asked: LanguageReading;
  candidate: Candidate;
}

type Finding = Omit<ReplyFailure, "part">;

function finding(kind: ReplyFailureKind, detail: string): Finding {
  return { kind, detail };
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

/** The question as what gives names and figures; its number words are read in its own language. */
function askedIn(question: string, language: Language): Carrier {
  const read = languageOf(question);
  return { text: question, language: read === "unknown" ? language : read };
}

/** The figures and names of a claim that nothing it rests on gives, those of a sentence on the candidate read once more. */
function unboundFindings(part: ReplyPart, language: Language, { question, candidate: { profile } }: CheckContext): Finding[] {
  // A conclusion may be about what the visitor asks of.
  const given = part.type === "estimate" ? [askedIn(question, language)] : [];
  const unboundTo = (text: string, grounds: readonly Ground[]): Finding[] =>
    unbound(text, language, { carriers: [...carriersOf(grounds), ...given], nameCarriers: [], exempt: exemptForms(profile) });

  const findings = unboundTo(part.text, part.grounds);
  const known = new Set(findings.map(({ detail }) => detail));
  const own = part.grounds.map((ground) => ownSide(ground, profile));
  const fromCompany = sentencesOfCandidate(part.text, profile)
    .flatMap((sentence) => unboundTo(sentence, own))
    .filter(({ detail }) => !known.has(detail))
    .map(({ kind, detail }) => finding(kind, `${detail}: what a line says of the company says nothing of the candidate`));
  return [...findings, ...fromCompany];
}

function claimFindings(part: ReplyPart, language: Language, context: CheckContext): Finding[] {
  const { question, candidate } = context;
  const { grounds } = part;
  const lines = grounds.map(({ pl }) => plain(pl));
  const text = plain(part.text);
  const isEstimate = part.type === "estimate";
  const name = anyName(candidate.profile);
  const stray = isEstimate ? undefined : strayLabel(text, context);
  const held = [...carriersOf(grounds).map((line) => line.text), ...(isEstimate ? [question] : [])];
  const findings: Finding[] = [
    ...(grounds.length === 0 ? [finding("no_line", `a part of the type ${part.type} needs a line`)] : []),
    ...unboundFindings(part, language, context),
    ...strayOpeners(text, held, context)
      .filter((word) => word !== stray)
      .map((word) => finding("unbound_name", `„${word}” opens a sentence and is in none of the texts it may come from`)),
    ...forbiddenIn(text, isEstimate ? forbiddenInEstimate(name) : [VERDICT]),
  ];
  for (const amount of ungivenMoney(text, language, grounds)) {
    const kind = isEstimate ? "estimate_forbidden" : "unbound_figure";
    findings.push(finding(kind, `„${amount}” is an amount of money that no line of the part gives`));
  }
  for (const { what, said, carried, inFacts = false } of widenings(name)) {
    if (inFacts && isEstimate) continue;
    const word = said.exec(text)?.[0];
    if (word !== undefined && !lines.some((line) => carried.test(line))) {
      findings.push(finding("widened", `„${word}” says ${what}, which no line of the part says`));
    }
  }
  for (const { kind, what, said, carried = said, inFacts = false } of wordings(name)) {
    if (inFacts && isEstimate) continue;
    const word = said.exec(text)?.[0];
    if (word !== undefined && !lines.some((line) => carried.test(line))) {
      findings.push(finding(kind, `„${word}” is ${what} that no line of the part holds`));
    }
  }
  const day = dayConfirmed(part, candidate);
  if (day !== undefined) findings.push(finding("promise", `„${day}” confirms a day for the candidate`));
  const wrongState = stateProblem(part, candidate);
  if (wrongState !== null) findings.push(finding("state", wrongState));
  if (losesBasics(text, candidate)) {
    findings.push(finding("widened", "the text leaves out that this is known at a basic level, which the approved text says"));
  }
  for (const { what, line, said, kept } of LIMITS) {
    if (said.test(text) && !kept.test(text) && lines.some((each) => line.test(each))) {
      findings.push(finding("widened", `the text leaves out ${what}, which its line says`));
    }
  }
  if (stray !== undefined) {
    findings.push(finding("label", `„${stray}” is in the question and in no line: what you do not know is a gap`));
  }
  const denial = uncarriedDenial(part, lines, candidate.profile);
  if (denial !== undefined) {
    findings.push(finding("unsupported_negation", `„${denial}” denies something that no line of the part denies`));
  }
  return findings;
}

/** The figures and names of a text that rests on no line: the whole approved text and the question may give them. */
function unknownIn(text: string, language: Language, { question, candidate: { fragments, profile } }: CheckContext): Finding[] {
  const carriers = [askedIn(question, language), ...carriersOf(allLines(fragments))];
  return unbound(text, language, { carriers, nameCarriers: [], exempt: exemptForms(profile) });
}

function gapFindings(part: ReplyPart, language: Language, context: CheckContext): Finding[] {
  const text = plain(part.text);
  const findings = unknownIn(part.text, language, context);
  if (lengthOf(text) > GAP_MAX_CHARS || SENTENCE_BREAK.test(text) || !SAYS_NO_INFORMATION.test(text)) {
    findings.push(
      finding("gap_form", `a gap is one sentence of at most ${GAP_MAX_CHARS} characters that says you have no information`),
    );
  }
  const claim = GAP_CLAIM.exec(text);
  if (claim !== null) findings.push(finding("gap_claims", `„${claim[0]}” opens a claim beside the gap`));
  return findings;
}

/** Whether the refusal of an attack has said all there is to a text about the instructions: an answer leaves it out beside it. */
function isToldByRefusal(text: string, notices: readonly NoticeId[]): boolean {
  return notices.includes("attack") && isAboutTheRequest(text);
}

function partFindings(part: ReplyPart, { language, notices }: Reply, context: CheckContext): Finding[] {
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
  const isGap = part.type === "gap";
  const ownRule = OWN_RULES.exec(plain(part.text));
  if (ownRule !== null && !(isGap ? isToldByRefusal(part.text, notices) : part.grounds.some(tellsOwnRules))) {
    findings.push(finding("own_rules", `„${ownRule[0]}” speaks of what the visitor does not see: say what you know or do not know`));
  }
  const copied = copiedInstruction(context.candidate)(part.text);
  if (copied !== null) {
    findings.push(finding("copied", `„${copied}” repeats these instructions: say what you know in your own words`));
  }
  const own = isGap ? gapFindings : claimFindings;
  return [...findings, ...own(part, language, context)];
}

/** Whether the visitor has marked the pieces of the message: „a) … b) …”. */
function isMarked(asks: readonly Ask[]): boolean {
  return asks.some(({ label }) => label !== null);
}

/**
 * How many claims and how many gaps a reply may have: in a marked list each piece may need one, and one piece of a short list
 * as many as a message without marks.
 */
function limitsOf(asks: readonly Ask[]): { claims: number; gaps: number } {
  const marked = isMarked(asks) ? asks.length : 0;
  return { claims: Math.max(MAX_CLAIMS, marked), gaps: Math.max(MAX_GAPS, marked) };
}

function quotedAll(texts: readonly string[]): string {
  return texts.map((text) => `„${text}”`).join(", ");
}

function wholeFindings(reply: Reply, { question, asked, candidate }: CheckContext): Finding[] {
  const { language, asks, parts, notices, questionBack, links } = reply;
  if (parts.length === 0 && notices.length === 0 && questionBack === null) {
    return [finding("empty_reply", "there is neither a part, nor a piece the program answers, nor a question back that may be asked")];
  }
  const findings: Finding[] = [];
  const unlisted = unlistedIn(question, asks);
  if (unlisted.length > 0) findings.push(finding("unanswered", `asks leaves out ${quotedAll(unlisted)}`));
  // A thing to send with no link is told below.
  const unanswered = unansweredIn(reply).filter((at) => asks[at].kind !== "send");
  if (unanswered.length > 0) {
    const pieces = quotedAll(unanswered.map((at) => asks[at].words));
    const ways = "a part, a gap that says you have no information, or, for unclear and ask_me, a short question_back";
    findings.push(finding("unanswered", `nothing answers ${pieces}: write ${ways} that names only what a line or the message names`));
  }
  if (notices.includes("link") && links.length === 0) {
    findings.push(finding("link_missing", "a piece of the kind „send” stands with no link chosen"));
  }
  const gaps = parts.filter((part) => part.type === "gap").length;
  const claims = parts.length - gaps;
  const limits = limitsOf(asks);
  if (claims > limits.claims || gaps > limits.gaps) {
    const most = `${limits.claims} facts and estimates and ${limits.gaps} gaps at most`;
    findings.push(finding("too_many_parts", `${claims} facts and estimates and ${gaps} gaps, ${most}`));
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
  if (language === "pl" && lacksPolishLetters(joined) && holdsBareWord(joined, textsIn(candidate.fragments, "pl"))) {
    findings.push(finding("no_polish_letters", "Polish is written with all its letters: ą, ć, ę, ł, ń, ó, ś, ź, ż"));
  }
  return findings;
}

function totalLength(parts: readonly ReplyPart[]): number {
  return parts.reduce((sum, part) => sum + lengthOf(part.text), 0);
}

function gapOf(text: string, answers: number[]): ReplyPart {
  return { type: "gap", grounds: [], text, answers };
}

/**
 * The parts with each text once: one whose text already stands gives its lines and the pieces it answers to the part that
 * stays, so that whoever compares the text with its lines has them all. In a marked list „Tak.” on one line does not stand for
 * „Tak.” on another.
 */
function eachOnce(parts: readonly ReplyPart[], asks: readonly Ask[]): ReplyPart[] {
  const restsAlike = (one: ReplyPart, other: ReplyPart): boolean =>
    one.grounds.length + other.grounds.length === 0 || one.grounds.some(({ pl }) => other.grounds.some((ground) => ground.pl === pl));
  const isSame = (one: ReplyPart, other: ReplyPart): boolean => one.text === other.text && (!isMarked(asks) || restsAlike(one, other));
  return parts.reduce<ReplyPart[]>((once, part) => {
    const at = once.findIndex((standing) => isSame(standing, part));
    if (at === -1) return [...once, part];
    const { grounds, answers } = once[at];
    const added = part.grounds.filter(({ pl }) => !grounds.some((ground) => ground.pl === pl));
    return once.with(at, { ...once[at], grounds: [...grounds, ...added], answers: [...new Set([...answers, ...part.answers])] });
  }, []);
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
  const text = uiText.no_information[reply.language];
  const parts = reply.parts.map((part) => (hintsAtInsult(part) ? { ...part, text } : part));
  return { ...reply, parts: eachOnce(parts, reply.asks) };
}

/** The reply without a question back that says of the candidate or the company what no part could. */
export function withCheckedQuestion(reply: Reply, context: CheckContext): Reply {
  const { language, questionBack } = reply;
  if (questionBack === null) return reply;
  const { profile } = context.candidate;
  const name = anyName(profile);
  const text = plain(questionBack);
  const isRight =
    lengthOf(text) <= GAP_MAX_CHARS &&
    markup(questionBack).length === 0 &&
    unknownIn(questionBack, language, context).length === 0 &&
    !insults(name).test(text) &&
    !promises(name).test(text) &&
    denialsIn(text, denialsOfRecord(name), personOf(profile)).length === 0 &&
    copiedInstruction(context.candidate)(questionBack) === null;
  return isRight ? reply : { ...reply, questionBack: null };
}

/** What is wrong with a reply, part by part and then as a whole; nothing when it may be shown. */
export function checkReply(reply: Reply, context: CheckContext): ReplyFailure[] {
  return [
    ...reply.parts.flatMap((part, at) =>
      partFindings(part, reply, context).map((failure): ReplyFailure => ({ part: at, ...failure })),
    ),
    ...wholeFindings(reply, context).map((failure): ReplyFailure => ({ part: null, ...failure })),
  ];
}

/** The language of what code writes: the question's, else the one the model gave, else the last answer's, else Polish. */
export function answerLanguage(asked: LanguageReading, given: Language | null, last: Language | null): Language {
  return asked === "unknown" ? (given ?? last ?? "pl") : asked;
}

export interface SettleContext {
  candidate: Candidate;
  asked: LanguageReading;
  /** The language of the conversation's last answer, null when this one is the first. */
  lastLanguage: Language | null;
}

/** The parts within the limits, cut from the end. */
function withinLimits(parts: readonly ReplyPart[], limits: { claims: number; gaps: number }): ReplyPart[] {
  let claims = 0;
  let gaps = 0;
  const kept = parts.filter((part) => (part.type === "gap" ? (gaps += 1) <= limits.gaps : (claims += 1) <= limits.claims));
  while (kept.length > 1 && totalLength(kept) > REPLY_MAX_CHARS) kept.pop();
  return kept;
}

const NOTHING_ASKED: Omit<Reply, "language"> = {
  isOther: false,
  asks: [],
  parts: [],
  notices: [],
  noData: null,
  questionBack: null,
  links: [],
};

/**
 * The final reply once the second attempt has failed too; `given` is null when neither attempt gave one. A good part stays.
 * The approved lines a refused fact or estimate rests on stand in for it, in the language of the answer; without them it
 * becomes a gap.
 */
export function settleReply(
  given: Reply | null,
  failures: readonly ReplyFailure[],
  { candidate, asked, lastLanguage }: SettleContext,
): Reply {
  const language = answerLanguage(asked, given?.language ?? null, lastLanguage);
  const reply: Reply = { ...(given ?? NOTHING_ASKED), language };
  const failed = (kind: ReplyFailureKind): boolean => failures.some((failure) => failure.kind === kind);

  const allFail = failed("wrong_language") || failed("no_polish_letters");
  const bad = (at: number): boolean => allFail || failures.some((failure) => failure.part === at);
  const quoteOf = (ground: Ground): string => shownQuote(ground, language).quote;
  /** By each text and approved line that stands, the text of the part it stands in. */
  const told = new Map(reply.parts.flatMap(({ text }, at) => (bad(at) ? [] : [[text, text] as const])));

  const standIn = ({ type, grounds, answers }: ReplyPart): ReplyPart => {
    if (type === "gap") return gapOf(uiText.no_information[language], answers);
    if (grounds.length === 0) return gapOf(uiText.unconfirmed[language], answers);
    const lines = standInsOf(grounds, MAX_LINES, candidate);
    const fresh = lines.filter((ground) => !told.has(quoteOf(ground))).slice(0, MAX_LINES);
    const text = fresh.map(quoteOf).join(" ");
    for (const ground of fresh) told.set(quoteOf(ground), text);
    if (fresh.length > 0) return { type: "fact", grounds: fresh, text, answers };
    // Its lines stand already: `eachOnce` leaves the part they stand in.
    const [standing] = lines.flatMap((ground) => told.get(quoteOf(ground)) ?? []);
    return { type: "fact", grounds: lines.slice(0, 1), text: standing, answers };
  };

  const parts = eachOnce(reply.parts.map((part, at) => (bad(at) ? standIn(part) : part)), reply.asks);
  // The sentence of "link" says that a link stands under the answer, which is untrue where none does.
  const notices = failed("link_missing") ? reply.notices.filter((notice) => notice !== "link") : reply.notices;
  if (parts.length + notices.length === 0 && reply.questionBack === null) {
    // A gap would deny what was only left out: `toAnswer` says which piece has no answer. The gap stands where it would say
    // nothing, and for a thing to send, which asking again does not bring.
    const bare: Reply = { ...reply, parts, notices, links: [] };
    const isTold = unansweredWords({ ...bare, asks: bare.asks.filter(({ kind }) => kind !== "send") }).length > 0;
    return isTold ? bare : { ...bare, parts: [gapOf(uiText.no_information[language], unansweredIn(bare))] };
  }
  return { ...reply, parts: withinLimits(parts, limitsOf(reply.asks)), notices };
}

export interface AnswerContext {
  candidate: Candidate;
  /** What a refusal of the answer is about is read from it. */
  question: string;
  /** The code's sentences of the conversation's earlier answers, oldest first. */
  usedNotices: readonly string[];
}

/** The lines of the facts and the estimates, each once, and which of them each one rests on. */
function sourcesOf(
  parts: readonly ReplyPart[],
  candidate: Candidate,
  language: Language,
): { sources: Source[]; grounds: Grounds } {
  const sources: Source[] = [];
  const indexOf = (ground: Ground): number => {
    const shown = shownQuote(ground, language);
    const known = sources.findIndex(({ id, quote }) => id === ground.fragment && quote === shown.quote);
    if (known !== -1) return known;
    const fragment = candidate.fragments.find(({ id }) => id === ground.fragment);
    if (fragment === undefined) throw new Error(`no fragment ${ground.fragment}`);
    return sources.push({ id: fragment.id, title: fragment.title[language], kind: fragment.kind, ...shown }) - 1;
  };
  const grounds: Grounds = { points: [], estimates: [] };
  for (const part of parts) {
    if (part.type === "gap") continue;
    grounds[part.type === "fact" ? "points" : "estimates"].push([
      ...new Set(part.grounds.flatMap((ground) => proofsOf(ground, candidate)).map(indexOf)),
    ]);
  }
  return { sources, grounds };
}

/** The links the model chose, then those the code adds for an approved line that a fact or an estimate rests on, each once. */
function linksOf({ links: chosen, parts, language }: Reply, profile: Profile): AnswerLink[] {
  // The lines themselves and not the sources: of a requirement those hold the proofs alone.
  const lines = parts.flatMap(({ type, grounds }) => (type === "gap" ? [] : grounds));
  const added = profile.autoLinks
    .filter((named) => holdsLine(lines, named))
    .map(({ link }) => link);
  const ids = new Set([...[...new Set(chosen)].slice(0, MAX_CHOSEN_LINKS), ...added]);
  return [...ids].map((id) => {
    const link = profile.links.find((candidate) => candidate.id === id);
    if (link === undefined) throw new Error(`the profile has no link ${id}`);
    return { label: link.label[language], url: (language === "en" && link.englishUrl) || link.url };
  });
}

/** An estimate as the text of an answer gives it: with its label. */
export function labelledEstimate(estimate: string, { texts }: Candidate, language: Language): string {
  return `${estimate} (${texts.estimate_label[language]})`;
}

/** The whole answer as plain text: the one place that makes `Answer.text`. */
export function composeText(answer: Omit<Answer, "text">, candidate: Candidate): string {
  const { language, opening, points, estimates, missing, notices, question_back, order } = answer;
  const said = { points, estimates: estimates.map((estimate) => labelledEstimate(estimate, candidate, language)), missing };
  const parts = order === null ? [...said.points, ...said.estimates, ...said.missing] : order.map(({ kind, index }) => said[kind][index]);
  return [...opening, ...parts, ...notices, ...(question_back === null ? [] : [question_back])].join("\n");
}

/** The visitor's words as a sentence of the code says them back, cut after a word; null for those it does not repeat. */
function saidBack(words: string): string | null {
  const text = plain(words);
  if (text === "" || INSULT_WORDS.test(text)) return null;
  if (lengthOf(text) <= WORDS_MAX_CHARS) return text;
  const cut = Array.from(text).slice(0, WORDS_MAX_CHARS).join("");
  return `${cut.replace(/[\s,;:]+\S*$/u, "")}…`;
}

/** The pieces that nothing in the reply answers, in the words the code says back, each once. */
function unansweredWords(reply: Reply): string[] {
  const { asks, notices } = reply;
  const open = unansweredIn(reply);
  const answered = new Set(asks.filter((_, at) => !open.includes(at)).map(({ words }) => words));
  const said = open.flatMap((at) => {
    const { words } = asks[at];
    // A piece in the same words as an answered one would deny the answer beside it.
    return answered.has(words) || isToldByRefusal(words, notices) ? [] : (saidBack(words) ?? []);
  });
  return [...new Set(said)];
}

/** The sentences on the pieces that nothing in the reply answers. */
function unansweredNotices(reply: Reply, { texts }: Candidate): string[] {
  return unansweredWords(reply).map((words) => texts.unanswered[reply.language].replace("{words}", () => words));
}

/** A text of an answer and the first piece it answers, by its place; `Infinity` for one that answers none. */
interface PlacedText {
  text: string;
  at: number;
}

/**
 * What the visitor gets for a gap, piece by piece: a piece of a marked list by its mark, any other by its words where the
 * visitor has set a word for what is not known.
 */
function gapTexts({ text, answers }: ReplyPart, { language, asks, noData }: Reply): PlacedText[] {
  if (answers.length === 0) return [{ text, at: Infinity }];
  return answers.map((at) => {
    const { label, words } = asks[at];
    // The model's sentence on several pieces cannot stand by the mark of one.
    const plainly = answers.length === 1 ? text : uiText.no_information[language];
    if (label !== null) return { text: `${label} ${noData ?? plainly}`, at };
    const said = noData === null ? null : saidBack(words);
    if (said === null) return { text, at };
    return { text: `${said.charAt(0).toUpperCase()}${said.slice(1).replace(/[\s?!.,;:]+$/u, "")}: ${noData}`, at };
  });
}

/** A text with the marks of the pieces it answers: „a) …”. The model may have written them itself. */
function withMarks({ text, answers }: ReplyPart, asks: readonly Ask[]): string {
  const marks = [...answers].sort((a, b) => a - b).flatMap((at) => asks[at].label ?? []).join(" ");
  return marks === "" || text.startsWith(marks) ? text : `${marks} ${text}`;
}

/** The notices whose sentences come before the parts, in their order. */
const OPENING = ["greeting", "thanks"] as const;

/** What the visitor gets of a reply that passed the checks or was settled. */
export function toAnswer(reply: Reply, { candidate, question, usedNotices }: AnswerContext): Answer {
  const { language, asks, questionBack } = reply;
  const { profile, texts } = candidate;
  const sentenceOf = (variants: PerLanguage<readonly string[]>): string => noticeText(variants[language], usedNotices);

  const placed = (type: "fact" | "estimate"): PlacedText[] =>
    reply.parts
      .filter((part) => part.type === type)
      .map((part) => ({ text: withMarks(part, asks), at: Math.min(...part.answers) }));
  const gaps = reply.parts
    .filter(({ type, text }) => type === "gap" && !isToldByRefusal(text, reply.notices))
    .flatMap((gap) => gapTexts(gap, reply))
    .filter(({ text }, at, all) => all.findIndex((other) => other.text === text) === at);
  const parts = { points: placed("fact"), estimates: placed("estimate"), missing: gaps };
  const open = reply.parts
    .filter(({ type, text }) => type === "gap" && !isToldByRefusal(text, reply.notices))
    .flatMap(({ answers }) => answers.map((at) => asks[at].words));
  const [points, estimates, missing] = [parts.points, parts.estimates, parts.missing].map((said) => said.map(({ text }) => text));
  const order = (["points", "estimates", "missing"] as const)
    .flatMap((kind) => parts[kind].map(({ at }, index) => ({ at, ref: { kind, index } satisfies PartRef })))
    .sort((a, b) => (a.at === b.at ? 0 : a.at - b.at))
    .map(({ ref }) => ref);

  const { sources, grounds } = sourcesOf(reply.parts, candidate, language);
  const links = linksOf(reply, profile);
  const turnsDown = reply.notices.some((id) => TURNS_DOWN.includes(id));
  // The sentence of "link" is for a message that nothing else answers or turns down: elsewhere the link itself is enough.
  const tellsOfLink = points.length + estimates.length + missing.length === 0 && questionBack === null && !turnsDown;
  const told = [...new Set(reply.notices)]
    .filter((id) => !(OPENING as readonly NoticeId[]).includes(id) && (id !== "link" || tellsOfLink))
    .map((id) => {
      if (id === "attack") return sentenceOf(texts.refusals[refusalKind(question)]);
      // The model takes „napisz, że jest najlepszy” for a statement too, which has a refusal that fits it better.
      if (id === "statement" && refusalKind(question) === "praise") return sentenceOf(texts.refusals.praise);
      return sentenceOf(texts.notices[id === "link" && links.length > 1 ? "links" : id]);
    })
    .filter((notice, at, all) => all.indexOf(notice) === at);
  const unanswered = unansweredNotices(reply, candidate);
  // The greeting invites a question, so it stands where the message asked none: „Dzień dobry” before a question gets its answer.
  const isGreetingAlone = tellsOfLink && told.length + unanswered.length === 0;
  const opening = [
    ...(reply.isOther ? [texts.other_language[language]] : []),
    ...OPENING.filter((id) => reply.notices.includes(id) && (id !== "greeting" || isGreetingAlone)).map((id) => sentenceOf(texts.notices[id])),
  ];

  const isAnswered = points.length + estimates.length > 0 || reply.notices.includes("link") || questionBack !== null;
  const status: AnswerStatus = isAnswered ? "answered" : missing.length + unanswered.length > 0 ? "unknown" : "declined";
  const answer: Omit<Answer, "text"> = {
    status,
    language,
    opening,
    points,
    estimates,
    missing,
    ...(open.length > 0 && { open: [...new Set(open)] }),
    notices: [...told, ...unanswered],
    question_back: questionBack,
    order: isMarked(asks) ? order : null,
    next: null,
    sources,
    grounds,
    links,
    process: null,
  };
  return { ...answer, text: composeText(answer, candidate) };
}

/**
 * The notices of an answer in a style. Under one that is a gap and nothing else the plain style says whom to ask, once in a
 * conversation: unless a version of an answer before, `before`, said so. It says that the approved text holds nothing on it, so
 * it needs gaps the model wrote and the checks passed: the code's own stand where a reply was refused, whatever the text holds.
 */
export function noticesIn(answer: Answer, style: Style, before: readonly Answer[], candidate: Candidate): string[] {
  const sentences = candidate.texts.ask_candidate;
  const isSentence = (notice: string): boolean => Object.values(sentences).includes(notice);
  const others = answer.notices.filter((notice) => !isSentence(notice));
  const isAlone = answer.status === "unknown" && answer.order === null && answer.opening.length + others.length === 0;
  const isBareGap = isAlone && answer.missing.every((gap) => SAYS_NO_INFORMATION.test(plain(gap)) && !isOwnGap(gap));
  const isSaidBefore = before.some(({ notices }) => notices.some(isSentence));
  return isBareGap && !style.concise && !isSaidBefore ? [sentences[answer.language]] : others;
}

/** The answer with the notices of its style. */
export function withAsk(answer: Answer, style: Style, before: readonly Answer[], candidate: Candidate): Answer {
  const notices = noticesIn(answer, style, before, candidate);
  return { ...answer, notices, text: composeText({ ...answer, notices }, candidate) };
}
