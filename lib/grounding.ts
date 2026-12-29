// What a text about the candidate may say: every figure, month, proper name inside a sentence, e-mail address and domain
// of it stands in a text that may carry it, such as a quote (`unbound`), a quote stands character for character in a
// fragment with neither edge inside a word, a number, a range („20–40”) or an address there (`locateQuote`), and the text
// is plain prose (`markup`).
//
// A number is read in digits — a decimal („5,5”) and a thousands group („7 500”) one number each — or in words: cardinal,
// collective („pięcioro”, „czwórka”), ordinal („trzeci”, „second”), a compound's head („czteroletni”, „dwukrotnie”),
// „twice” or a half („pół”, „half”). A half after a number is one figure with it („dwa i pół”, „two and a half”; „a year
// and a half” is 1.5), and a number right before a multiplier („tysiące”, „thousand”, „mln”, „half a million”) is one
// figure, their product, unless the number is a date's. The word one („jeden”, „pierwszy”, „one”, „first”) is no figure,
// nor is the number word of „two-way”, „third party”, „z drugiej strony” or „po drugie”. A vague quantity („kilka”,
// „dziesiątki”, „several”, „a few”) is carried only by one of its kind, so „a dozen or so” by „kilkanaście” and „a few
// dozen” by „kilkadziesiąt”, a date by its parts, a month — a capitalised „May” too — by its number, and an address word for
// word: a word with „@”, or a dotted one ending in letters („example.com”, „Next.js”), its path included.
//
// A capitalised word that opens a sentence — the line's first, or the first after „.”, „!” or „?” unless that full stop
// closes an abbreviation that comes before names, such as „np.” or „e.g.” — is not read as a name unless it has an inner
// capital: without a dictionary it cannot be told from „Since” or „Wcześniej”. A word joined by dashes is a name by its
// parts: „AI-assisted” and „March–September” hold none. Pure: strings in, failures out.

import type { Fragment, Language, Quote } from "./types.ts";

export interface TextFailure {
  kind: "unbound_figure" | "unbound_name" | "link_or_markup";
  detail: string;
}

/** A text that carries figures and names, and the language its number words are read in. */
export interface Carrier {
  text: string;
  language: Language;
}

export interface Carriers {
  carriers: readonly Carrier[];
  /** Texts that carry names alone, in any of their forms, and no figure. */
  nameCarriers: readonly string[];
  /** Never read as names, whatever their case; a form of several words is met only as the whole phrase. */
  exempt: readonly string[];
}

/** A quote found in a fragment. */
export interface LocatedQuote {
  id: number;
  /** In the fragment's own spelling. */
  quote: string;
  /** The whole line, or lines, of the fragment the quote stands in. */
  line: string;
}

/** How much of a token a failure's detail shows. */
const SHOWN_MAX_CHARS = 48;

const DASH = "–";
const DASHES = /[-\u2010-\u2015\u2212]/g;
const LINE_BREAK = /\r\n|[\n\v\f\r\u0085\p{Zl}\p{Zp}]/u;

/** NFC, every dash and hyphen as „–”, every run of whitespace (no-break and thin spaces too) as one space, trimmed. */
function norm(s: string): string {
  return s
    .normalize("NFC")
    .replace(DASHES, DASH)
    .replace(/\s+/g, " ")
    .trim();
}

function lengthOf(s: string): number {
  return Array.from(s).length;
}

function shown(s: string): string {
  const chars = Array.from(s);
  return chars.length <= SHOWN_MAX_CHARS ? s : `${chars.slice(0, SHOWN_MAX_CHARS - 1).join("")}…`;
}

function table<V>(rows: readonly (readonly [V, string])[]): ReadonlyMap<string, V> {
  return new Map(rows.flatMap(([value, words]) => words.split(" ").map((word): [string, V] => [word, value])));
}

/** Each month's forms, January first: English, then the Polish cases. Matched whole and lower-cased; `isMay` reads „May”. */
const MONTH_FORMS = [
  "january styczeń stycznia styczniowi styczniem styczniu",
  "february luty lutego lutemu lutym",
  "march marzec marca marcowi marcem marcu",
  "april kwiecień kwietnia kwietniowi kwietniem kwietniu",
  "maj maja majowi majem maju",
  "june czerwiec czerwca czerwcowi czerwcem czerwcu",
  "july lipiec lipca lipcowi lipcem lipcu",
  "august sierpień sierpnia sierpniowi sierpniem sierpniu",
  "september wrzesień września wrześniowi wrześniem wrześniu",
  "october październik października październikowi październikiem październiku",
  "november listopad listopada listopadowi listopadem listopadzie",
  "december grudzień grudnia grudniowi grudniem grudniu",
];
const MONTHS = table<number>(MONTH_FORMS.map((forms, at) => [at + 1, forms] as const));

/** „May” capitalised, or „may” right before a year: the month, not the verb. */
function isMay(written: string, after: string): boolean {
  return written === "May" || written === "MAY" || (written === "may" && /^ [0-9]{4}(?![0-9])/.test(after));
}

/** A Polish ordinal's forms from its stem: „czwart” → „czwarty czwarta … czwartymi”. */
function ordinal(stem: string): string {
  return ["y", "a", "e", "ego", "ej", "emu", "ym", "ą", "ych", "ymi"].map((ending) => stem + ending).join(" ");
}

/** A Polish collective numeral's forms from its stem: „pięcio” and „r” → „pięcioro pięciorga pięciorgu pięciorgiem”. */
function collective(stem: string, consonant: "j" | "r"): string {
  return [consonant === "j" ? "je" : "ro", `${consonant}ga`, `${consonant}gu`, `${consonant}giem`]
    .map((ending) => stem + ending)
    .join(" ");
}

/** A Polish number noun's forms from its stem: „dwój” → „dwójka dwójki … dwójkach”; „piątek” is Friday, so none. */
function numberNoun(stem: string): string {
  return ["ka", "ki", "ce", "kę", "ką", "ko", "ek", "kom", "kami", "kach"]
    .map((ending) => stem + ending)
    .filter((form) => form !== "piątek")
    .join(" ");
}

/**
 * Number words by value, matched whole and lower-cased: the text by its answer's language, a quote by the Polish list.
 * Cardinal, collective, number noun („czwórka”), ordinal and half („pół”, „half”); one („jeden”, „pierwszy”, „one”,
 * „first”) is none, and „wtórny” (secondary) is the old ordinal of two. A vague quantity's value is its kind, so only
 * its kind carries it: „setki”, „kilkaset” and „hundreds” are „hundreds”; „kilka”, „parę”, „several” and „a few” are
 * „several”.
 */
const POLISH_NUMBERS = table<string>([
  ["2", "dwa dwie dwaj dwóch dwoma dwiema dwom dwóm dwu"],
  ["3", "trzy trzej trzech trzema trzem"],
  ["4", "cztery czterej czterech czterema czterem"],
  ["5", "pięć pięciu pięcioma"],
  ["6", "sześć sześciu sześcioma"],
  ["7", "siedem siedmiu siedmioma"],
  ["8", "osiem ośmiu ośmioma"],
  ["9", "dziewięć dziewięciu dziewięcioma"],
  ["10", "dziesięć dziesięciu dziesięcioma"],
  ["11", "jedenaście jedenastu jedenastoma"],
  ["12", "dwanaście dwunastu dwunastoma"],
  ["13", "trzynaście trzynastu trzynastoma"],
  ["14", "czternaście czternastu czternastoma"],
  ["15", "piętnaście piętnastu piętnastoma"],
  ["16", "szesnaście szesnastu szesnastoma"],
  ["17", "siedemnaście siedemnastu siedemnastoma"],
  ["18", "osiemnaście osiemnastu osiemnastoma"],
  ["19", "dziewiętnaście dziewiętnastu dziewiętnastoma"],
  ["20", "dwadzieścia dwudziestu dwudziestoma"],
  ["30", "trzydzieści trzydziestu trzydziestoma"],
  ["40", "czterdzieści czterdziestu czterdziestoma"],
  ["50", "pięćdziesiąt pięćdziesięciu pięćdziesięcioma"],
  ["60", "sześćdziesiąt sześćdziesięciu sześćdziesięcioma"],
  ["70", "siedemdziesiąt siedemdziesięciu siedemdziesięcioma"],
  ["80", "osiemdziesiąt osiemdziesięciu osiemdziesięcioma"],
  ["90", "dziewięćdziesiąt dziewięćdziesięciu dziewięćdziesięcioma"],
  ["100", "sto stu"],
  ["200", "dwieście dwustu dwustoma"],
  ["300", "trzysta trzystu trzystoma"],
  ["400", "czterysta czterystu czterystoma"],
  ["500", "pięćset pięciuset"],
  ["600", "sześćset sześciuset"],
  ["700", "siedemset siedmiuset"],
  ["800", "osiemset ośmiuset"],
  ["900", "dziewięćset dziewięciuset"],
  ["1000", "tysiąc tysiąca tysiącem tysiącu"],
  ["1000000", "milion miliona milionem milionie"],
  ["1.5", "półtora półtorej"],
  ["0.5", "pół"],
  ["2", "drugi druga drugie drugiego drugiej drugiemu drugim drugą drudzy drugich drugimi"],
  ["2", `${collective("dwo", "j")} ${ordinal("wtórn")} ${numberNoun("dwój")}`],
  ["3", "trzeci trzecia trzecie trzeciego trzeciej trzeciemu trzecim trzecią trzecich trzecimi"],
  ["3", `${collective("tro", "j")} ${numberNoun("trój")}`],
  ["4", `${collective("czwo", "r")} ${ordinal("czwart")} ${numberNoun("czwór")}`],
  ["5", `${collective("pięcio", "r")} ${ordinal("piąt")} ${numberNoun("piąt")}`],
  ["6", `${collective("sześcio", "r")} ${ordinal("szóst")} ${numberNoun("szóst")}`],
  ["7", `${collective("siedmio", "r")} ${ordinal("siódm")} ${numberNoun("siódem")}`],
  ["8", `${collective("ośmio", "r")} ${ordinal("ósm")} ${numberNoun("ósem")}`],
  ["9", `${collective("dziewięcio", "r")} ${ordinal("dziewiąt")} ${numberNoun("dziewiąt")}`],
  ["10", `${collective("dziesięcio", "r")} ${ordinal("dziesiąt")} dziesiątka dziesiątkę dziesiątką dziesiątce`],
  ["10", "dekada dekady dekadę dekadzie dekadą"],
  ["11", `${collective("jedenaścio", "r")} ${ordinal("jedenast")}`],
  ["12", `${collective("dwanaścio", "r")} ${ordinal("dwunast")} tuzin tuzina tuzinowi tuzinem tuzinie`],
  ["13", `${collective("trzynaścio", "r")} ${ordinal("trzynast")}`],
  ["14", `${collective("czternaścio", "r")} ${ordinal("czternast")}`],
  ["15", `${collective("piętnaścio", "r")} ${ordinal("piętnast")}`],
  ["16", `${collective("szesnaścio", "r")} ${ordinal("szesnast")}`],
  ["17", `${collective("siedemnaścio", "r")} ${ordinal("siedemnast")}`],
  ["18", `${collective("osiemnaścio", "r")} ${ordinal("osiemnast")}`],
  ["19", `${collective("dziewiętnaścio", "r")} ${ordinal("dziewiętnast")}`],
  ["20", `${collective("dwadzieścio", "r")} ${ordinal("dwudziest")}`],
  ["30", ordinal("trzydziest")],
  ["40", ordinal("czterdziest")],
  ["50", ordinal("pięćdziesiąt")],
  ["60", ordinal("sześćdziesiąt")],
  ["70", ordinal("siedemdziesiąt")],
  ["80", ordinal("osiemdziesiąt")],
  ["90", ordinal("dziewięćdziesiąt")],
  ["100", ordinal("setn")],
  ["1000", ordinal("tysięczn")],
  ["several", `kilka kilku kilkoma ${collective("kilko", "r")} parę paru paroma`],
  ["teens", "kilkanaście kilkunastu kilkunastoma"],
  ["dozens", "kilkadziesiąt kilkudziesięciu kilkudziesięcioma"],
  ["dozens", "dziesiątki dziesiątek dziesiątkom dziesiątkami dziesiątkach dekad dekadom dekadami dekadach"],
  ["dozens", "tuziny tuzinów tuzinom tuzinami tuzinach"],
  ["hundreds", "kilkaset kilkuset setki setek setkami"],
  ["thousands", "tysiące tysięcy tysiącami"],
  ["millions", "miliony milionów milionami"],
]);
const ENGLISH_NUMBERS = table<string>([
  ["2", "two twice second"],
  ["3", "three thrice third"],
  ["4", "four fourth"],
  ["5", "five fifth"],
  ["6", "six sixth"],
  ["7", "seven seventh"],
  ["8", "eight eighth"],
  ["9", "nine ninth"],
  ["10", "ten tenth decade"],
  ["11", "eleven eleventh"],
  ["12", "twelve twelfth dozen"],
  ["13", "thirteen thirteenth"],
  ["14", "fourteen fourteenth"],
  ["15", "fifteen fifteenth"],
  ["16", "sixteen sixteenth"],
  ["17", "seventeen seventeenth"],
  ["18", "eighteen eighteenth"],
  ["19", "nineteen nineteenth"],
  ["20", "twenty twentieth"],
  ["30", "thirty thirtieth"],
  ["40", "forty fortieth"],
  ["50", "fifty fiftieth"],
  ["60", "sixty sixtieth"],
  ["70", "seventy seventieth"],
  ["80", "eighty eightieth"],
  ["90", "ninety ninetieth"],
  ["100", "hundred hundredth"],
  ["1000", "thousand thousandth"],
  ["1000000", "million millionth"],
  ["0.5", "half"],
  ["several", "several few couple handful"],
  ["dozens", "dozens tens decades"],
  ["hundreds", "hundreds"],
  ["thousands", "thousands"],
  ["millions", "millions"],
]);
/** English number words that count only after „a”: „a few”, „a couple”. */
const AFTER_A_ONLY: ReadonlySet<string> = new Set(["few", "couple"]);

/** „dozen” with the words that make a vague quantity of it, by its kind: what ends the line before it, what starts from it. */
const VAGUE_DOZENS: readonly (readonly [string, RegExp, RegExp])[] = [
  ["teens", /(?<![\p{L}\p{M}\p{N}])a $/iu, /^dozen or (?:so|more)(?![\p{L}\p{M}\p{N}])/iu],
  ["teens", /(?<![\p{L}\p{M}\p{N}])(?:over|(?<!not? )more than) a $/iu, /^dozen/iu],
  ["dozens", /(?<![\p{L}\p{M}\p{N}])(?:few|several|couple(?: of)?) $/iu, /^dozen/iu],
];

/** Heads of Polish compounds by value, read only before a `COMPOUND_TAIL`: „czteroletni”, „kilkuosobowy”. */
const POLISH_COMPOUND_HEADS = table<string>([
  ["2", "dwu"],
  ["3", "trzy"],
  ["4", "cztero"],
  ["5", "pięcio"],
  ["6", "sześcio"],
  ["7", "siedmio"],
  ["8", "ośmio"],
  ["9", "dziewięcio"],
  ["10", "dziesięcio"],
  ["11", "jedenasto"],
  ["12", "dwunasto"],
  ["13", "trzynasto"],
  ["14", "czternasto"],
  ["15", "piętnasto"],
  ["16", "szesnasto"],
  ["17", "siedemnasto"],
  ["18", "osiemnasto"],
  ["19", "dziewiętnasto"],
  ["20", "dwudziesto"],
  ["30", "trzydziesto"],
  ["40", "czterdziesto"],
  ["50", "pięćdziesięcio"],
  ["60", "sześćdziesięcio"],
  ["70", "siedemdziesięcio"],
  ["80", "osiemdziesięcio"],
  ["90", "dziewięćdziesięcio"],
  ["100", "stu"],
  ["200", "dwustu"],
  ["1.5", "półtora"],
  ["several", "kilku kilka"],
  ["teens", "kilkunasto"],
  ["dozens", "kilkudziesięcio"],
  ["hundreds", "kilkuset"],
]);
/** Years, times, people, months, weeks, days, hours, minutes, stages: „dwustronny” and „dwujęzyczny” are no figure. */
const COMPOUND_TAIL = /^(?:letni|krotn|osobow|roczn|miesięczn|tygodniow|dniow|godzinn|minutow|etapow)/u;
/** A number right before one of these, one space between, is one figure with it, their product: „3 tysiące”. */
const MULTIPLIERS = table<number>([
  [100, "hundred hundreds"],
  [1000, "tysiąc tysiąca tysiącem tysiącu tysiące tysięcy tysiącami tys thousand thousands"],
  [1000000, "milion miliona milionem milionie miliony milionów milionami mln million millions"],
]);

const POLISH_FOLD: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** Lower-cased, with Polish letters folded; as long as `s`, so an index in one is an index in the other. */
function folded(s: string): string {
  return s
    .replace(/[\p{Lu}\p{Lt}]/gu, (letter) => {
      const lower = letter.toLowerCase();
      return lower.length === letter.length ? lower : letter;
    })
    .replace(/[ąćęłńóśźż]/g, (letter) => POLISH_FOLD[letter]);
}

/** Never read as names, folded: common abbreviations, weekdays, months, whose value is checked, and polite forms. */
const ALWAYS_EXEMPT: ReadonlySet<string> = new Set(
  [
    ..."ai it cv api i b2b english polish".split(" "),
    ..."monday tuesday wednesday thursday friday saturday sunday".split(" ").flatMap((day) => [day, `${day}s`]),
    ...MONTHS.keys(),
    "may",
    ..."was wam wami wasz wasza wasze waszej waszego waszych".split(" "),
    ..."państwo państwa państwu państwem pan pani pana panu".split(" "),
  ].map(folded),
);

/** Generic top-level domains in wide use, and every country-code one: they make „x.com” an address. */
const TOP_LEVEL_DOMAINS: ReadonlySet<string> = new Set(
  `com net org edu gov mil int info biz name pro aero asia cat coop jobs mobi museum tel travel app dev page blog cloud
online site website store shop tech xyz art design digital studio agency academy email link live news media network one
top club space world life team tools zone group company
ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bv bw by bz ca cc cd cf
cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gb gd ge gf gg
gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp
kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne
nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk
sl sm sn so sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn
vu wf ws ye yt za zm zw`.split(/\s+/),
);
/**
 * A dotted abbreviation is no address („m.in.”, „e.g.”), and the full stop that closes one ends no sentence („np.
 * Radom”) — save one of `SENTENCE_CLOSING` with a space after it.
 */
const ABBREVIATIONS: ReadonlySet<string> = new Set(
  "np m.in m.st tj tzw tzn itd itp r ul nr ok ds dr prof godz wg tys mln e.g i.e etc vs approx incl cf".split(" "),
);
/** Abbreviations that often end a sentence: „od 2021 r. Obecnie …”, „Excel, etc. She …”. */
const SENTENCE_CLOSING: ReadonlySet<string> = new Set("r itd itp etc tys mln ok".split(" "));

/**
 * Letters and digits that may start with „@”, hold an inner „.”, „+”, „#”, „/”, „–” or „@”, and end in „+” or „#”
 * („C#”, „C++”).
 */
const WORD = /@?[\p{L}\p{M}\p{N}]+(?:[.+#/–@][\p{L}\p{M}\p{N}]+)*[+#]*/gu;
const LETTERS = /\p{L}+/gu;
const DIGITS = /\p{Nd}+/gu;
const WORD_CHARACTER = /[\p{L}\p{M}\p{N}]/u;
/** What opens a sentence: the end of the one before, or a colon and the quotation mark of what somebody says. */
const SENTENCE_OPENS = /[.!?]|: ["„“«]$/;
const INITIAL_UPPER = /^[\p{Lu}\p{Lt}]/u;
const INNER_UPPER = /^.[^\p{Lu}\p{Lt}]*[\p{Lu}\p{Lt}]/u;
const EXACT_ONLY = /[.+#]/;
/** A shorter name, or one with a digit, is met only as it is written. */
const LONG_ENOUGH = /^\p{L}{4,}$/u;
/** A dotted word of letters, digits and inner „–” whose last part is letters, that part captured. */
const DOTTED = /^[\p{L}\p{N}–]+(?:\.[\p{L}\p{N}–]+)*\.(\p{L}+)$/u;
/** A path after an address starts with a lower-case letter or a digit: „example.com/pl”, not „Next.js/React”. */
const PATH_START = /^[\p{Ll}\p{N}]/u;
/** `M.YYYY`, `MM.YYYY`, `DD.MM.YYYY` and `MM–MM.YYYY`: the first part, the separator and the second part, the year. */
const DATE = /(?<!\p{Nd})([0-9]{1,2})(?:([.–])([0-9]{1,2}))?\.([0-9]{4})(?!\p{Nd})/gu;
const A_BEFORE = /(?<![\p{L}\p{M}\p{N}])a $/iu;
/**
 * Phrases whose number word is no figure, each as what ends the line before that word and what starts the line from
 * it: „two-way”, „two-sided”, „third party”, „second of all”, „z drugiej strony”, „po drugie” to „po piąte”; and where
 * „drugi” or „second” means another one: „druga osoba”, „drugi raz”, „z jednego programu do drugiego”, „a second person”;
 * and „few” in „a few dozen”, which `VAGUE_DOZENS` reads whole.
 */
const NO_FIGURE: readonly (readonly [RegExp, RegExp])[] = [
  [/(?:)/u, /^(?:(?:one|two)–(?:way|sided)|third[ –]part(?:y|ies)|second of all)(?![\p{L}\p{M}\p{N}])/iu],
  [/(?<![\p{L}\p{M}\p{N}])z $/iu, /^drugiej strony(?![\p{L}\p{M}\p{N}])/iu],
  [/(?:)/u, /^drug(?:i|a|ą|iej|iego|iemu|im) (?:osob\p{L}*|człowiek\p{L}*|raz)(?![\p{L}\p{M}\p{N}])/iu],
  [
    /(?<![\p{L}\p{M}\p{N}])jed(?:en|n\p{L}{1,3})(?![\p{L}\p{M}\p{N}])[^.!?]*$/iu,
    /^drug(?:i|a|ą|ie|iej|iego|iemu|im)(?![\p{L}\p{M}\p{N}])/iu,
  ],
  [/(?:)/u, /^second (?:person|pair of eyes|look|opinion|time)(?![\p{L}\p{M}\p{N}])/iu],
  [/(?:)/u, /^(?:few|several|couple(?: of)?) dozen(?![\p{L}\p{M}\p{N}])/iu],
  [/(?<![\p{L}\p{M}\p{N}])po $/iu, /^(?:drugie|trzecie|czwarte|piąte)(?![\p{L}\p{M}\p{N}])/iu],
];
const NUMERIC = /^[0-9]+(?:\.[0-9]+)?$/;
/** A half word, and what joins it to the number before it as one figure: „two and a half”, „dwa i pół”. */
const HALF_JOINTS: ReadonlyMap<string, RegExp> = new Map([
  ["half", / and a $/iu],
  ["pół", / i $/iu],
]);
/** What is one before „and a half”: „one and a half”, „a year and a half”, „an hour and a half”. */
const IMPLICIT_ONE = /(?<![\p{L}\p{M}\p{N}])(?:one|an? \p{L}+)$/iu;
const INLINE_MARKUP: readonly RegExp[] = [/https?:\/\//i, /www\./i, /\]\(/, /\*\*/, /`/];
const LINE_MARKUP = /^(#|– |\* )/;

/**
 * A number — its value as digits without leading zeros, a decimal with „.” („5.5”), or a vague quantity's kind — or a
 * month by its number.
 */
interface Figure {
  index: number;
  written: string;
  value: string;
  month: boolean;
}

/** A stretch of a line: the index of its first character and the index after its last. */
interface Span {
  start: number;
  end: number;
}

/**
 * Runs of digits outside `dates`. A run of one to three joins the next over one space, „,” or „.” when that run has
 * exactly three, a thousands group („7 500”); else it takes the next over „,” or „.” when that run has one or two, a
 * decimal („5,5” is 5.5).
 */
function digitFigures(s: string, dates: readonly Span[]): Figure[] {
  const runs = [...s.matchAll(DIGITS)]
    .map((match) => ({ start: match.index, end: match.index + match[0].length }))
    .filter((run) => !dates.some((date) => run.start >= date.start && run.end <= date.end));
  const digitsIn = (at: number): number => runs[at].end - runs[at].start;
  const joins = (at: number, separators: string): boolean =>
    at + 1 < runs.length && runs[at + 1].start === runs[at].end + 1 && separators.includes(s[runs[at].end]);
  const figures: Figure[] = [];
  for (let first = 0; first < runs.length; ) {
    let last = first;
    if (digitsIn(first) <= 3) {
      while (joins(last, " ,.") && digitsIn(last + 1) === 3) last += 1;
    }
    const decimal = last === first && digitsIn(first) <= 3 && joins(first, ",.") && digitsIn(first + 1) <= 2;
    if (decimal) last += 1;
    const written = s.slice(runs[first].start, runs[last].end);
    const value = decimal ? decimalValue(written) : written.replace(/[ ,.]/g, "").replace(/^0+(?=.)/u, "");
    figures.push({ index: runs[first].start, written, value, month: false });
    first = last + 1;
  }
  return figures;
}

/** A decimal's value: „05,50” → „5.5”, „5,0” → „5”. */
function decimalValue(written: string): string {
  const [whole, fraction] = written.split(/[,.]/);
  const integer = whole.replace(/^0+(?=.)/u, "");
  const kept = fraction.replace(/0+$/u, "");
  return kept === "" ? integer : `${integer}.${kept}`;
}

/**
 * A date's figures — its day and its year as numbers, its month or months as months — or `undefined` when a day or a
 * month is out of range, so it is no date.
 */
function dateFigures(match: RegExpExecArray): Figure[] | undefined {
  const date = match[0];
  const first = match[1];
  const separator: string | undefined = match[2];
  const second: string | undefined = match[3];
  const year = match[4];
  const upTo = (digits: string, max: number): boolean => Number(digits) >= 1 && Number(digits) <= max;
  const figure = (offset: number, digits: string, month: boolean): Figure => ({
    index: match.index + offset,
    written: digits,
    value: String(Number(digits)),
    month,
  });
  const yearFigure = figure(date.length - year.length, year, false);
  if (second === undefined) return upTo(first, 12) ? [figure(0, first, true), yearFigure] : undefined;
  const firstIsDay = separator === ".";
  if (!upTo(first, firstIsDay ? 31 : 12) || !upTo(second, 12)) return undefined;
  return [figure(0, first, !firstIsDay), figure(first.length + 1, second, true), yearFigure];
}

/** A date of a line: its span and its figures. */
interface LineDate {
  span: Span;
  figures: Figure[];
}

/** The dates of a normalised line. */
function datesOf(s: string): LineDate[] {
  const dates: LineDate[] = [];
  for (const match of s.matchAll(DATE)) {
    const figures = dateFigures(match);
    if (figures === undefined) continue;
    dates.push({ span: { start: match.index, end: match.index + match[0].length }, figures });
  }
  return dates;
}

/** A Polish compound's value by its head: „czteroletni” 4, „dwukrotnie” 2, „kilkuosobowy” several. */
function compoundValue(word: string): string | undefined {
  for (const [head, value] of POLISH_COMPOUND_HEADS) {
    if (word.startsWith(head) && COMPOUND_TAIL.test(word.slice(head.length))) return value;
  }
  return undefined;
}

/** The figure of a run of letters in a normalised line — a month or a number word of `language` — if it is one. */
function wordFigure(s: string, match: RegExpExecArray, language: Language): Figure | undefined {
  const written = match[0];
  const word = written.toLowerCase();
  const after = s.slice(match.index + written.length);
  const month = MONTHS.get(word) ?? (isMay(written, after) ? 5 : undefined);
  if (month !== undefined) return { index: match.index, written, value: String(month), month: true };
  const before = s.slice(0, match.index);
  const from = s.slice(match.index);
  if (NO_FIGURE.some(([preceding, phrase]) => preceding.test(before) && phrase.test(from))) return undefined;
  if (AFTER_A_ONLY.has(word) && !A_BEFORE.test(before)) return undefined;
  const vague = VAGUE_DOZENS.find(([, ends, starts]) => ends.test(before) && starts.test(from));
  const value =
    language === "pl" ? (POLISH_NUMBERS.get(word) ?? compoundValue(word)) : (vague?.[0] ?? ENGLISH_NUMBERS.get(word));
  return value === undefined ? undefined : { index: match.index, written, value, month: false };
}

/** A multiplier word of a line: where it starts and ends, and its factor. */
interface Multiplier {
  index: number;
  end: number;
  factor: number;
}

/** A value times a power of ten: „1.5” and 1000 → „1500”. */
function times(value: string, factor: number): string {
  return String(Number((Number(value) * factor).toPrecision(15)));
}

/** Whether a figure may join a half or a multiplier: a number, neither a month nor a date's, nor a vague one. */
function joinable(figure: Figure, dated: ReadonlySet<Figure>): boolean {
  return !figure.month && !dated.has(figure) && NUMERIC.test(figure.value);
}

/**
 * The figures with each half right after „<number> and a” or „<number> i” read with that number as one figure, the
 * number and a half, and each „half” after „one and a” or „a year and a” as one and a half.
 */
function withHalves(s: string, figures: readonly Figure[], dated: ReadonlySet<Figure>): Figure[] {
  const result: Figure[] = [];
  for (const figure of figures) {
    const half = figure.written.toLowerCase();
    const joining = HALF_JOINTS.get(half);
    const joint = joining === undefined ? null : joining.exec(s.slice(0, figure.index));
    if (joint === null) {
      result.push(figure);
      continue;
    }
    const end = figure.index + figure.written.length;
    const number = result.at(-1);
    if (number !== undefined && joinable(number, dated) && number.index + number.written.length === joint.index) {
      const value = String(Number(number.value) + 0.5);
      result[result.length - 1] = { index: number.index, written: s.slice(number.index, end), value, month: false };
      continue;
    }
    const one = half === "half" ? IMPLICIT_ONE.exec(s.slice(0, joint.index)) : null;
    if (one === null) result.push(figure);
    else result.push({ index: one.index, written: s.slice(one.index, end), value: "1.5", month: false });
  }
  return result;
}

/**
 * The figures with each number right before a multiplier — one space between, or „ a ” after „half” — read with it as
 * one figure, their product; a date's number never is.
 */
function multiplied(
  s: string,
  figures: readonly Figure[],
  multipliers: readonly Multiplier[],
  dated: ReadonlySet<Figure>,
): Figure[] {
  const result = [...figures];
  for (const { index, end, factor } of multipliers) {
    const at = result.findIndex((figure) => {
      if (!joinable(figure, dated)) return false;
      const between = s.slice(figure.index + figure.written.length, index);
      return between === " " || (figure.written.toLowerCase() === "half" && between.toLowerCase() === " a ");
    });
    if (at < 0) continue;
    const own = result.findIndex((figure) => figure.index === index);
    const number = result[at];
    result.splice(at, 1, {
      index: number.index,
      written: s.slice(number.index, end),
      value: times(number.value, factor),
      month: false,
    });
    if (own >= 0) result.splice(own, 1);
  }
  return result;
}

/**
 * The figures of a normalised line in text order: its dates by their parts, its other numbers, its number words in
 * `language` and its month words; a half and the number before it, and a number right before a multiplier, are one
 * figure.
 */
function figuresOf(s: string, language: Language): Figure[] {
  const dates = datesOf(s);
  const dated: ReadonlySet<Figure> = new Set(dates.flatMap((date) => date.figures));
  const figures = [...dated, ...digitFigures(s, dates.map((date) => date.span))];
  const multipliers: Multiplier[] = [];
  for (const match of s.matchAll(LETTERS)) {
    const figure = wordFigure(s, match, language);
    if (figure !== undefined) figures.push(figure);
    const factor = MULTIPLIERS.get(match[0].toLowerCase());
    if (factor !== undefined) multipliers.push({ index: match.index, end: match.index + match[0].length, factor });
  }
  figures.sort((left, right) => left.index - right.index);
  return multiplied(s, withHalves(s, figures, dated), multipliers, dated);
}

/**
 * What a quote may not cut in a normalised fragment: its numbers („7 500”, „03.2021”, „5,5”), each run of them joined
 * by „–” with no space („20–40”, „2001–2004”) as one, and its addresses.
 */
function wholeSpans(s: string): Span[] {
  const dates = datesOf(s).map((date) => date.span);
  const numbers = digitFigures(s, dates).map((figure) => ({
    start: figure.index,
    end: figure.index + figure.written.length,
  }));
  const ranges: Span[] = [];
  for (const number of [...dates, ...numbers].sort((left, right) => left.start - right.start)) {
    const last = ranges.at(-1);
    if (last !== undefined && last.end + 1 === number.start && s[last.end] === DASH) last.end = number.end;
    else ranges.push({ start: number.start, end: number.end });
  }
  const addresses = [...s.matchAll(WORD)]
    .filter((match) => match[0].split("/").some((part, at, parts) => isAddress(part, at < parts.length - 1)))
    .map((match) => ({ start: match.index, end: match.index + match[0].length }));
  return [...ranges, ...addresses];
}

/**
 * Where a normalised quote first stands in a normalised fragment with clean edges — neither edge inside a run of
 * letters and digits nor inside a `wholeSpans` span — or -1.
 */
function cleanIndex(fragment: string, quote: string): number {
  const whole = wholeSpans(fragment);
  const cuts = (at: number): boolean =>
    (WORD_CHARACTER.test(fragment.charAt(at - 1)) && WORD_CHARACTER.test(fragment.charAt(at))) ||
    whole.some((span) => span.start < at && at < span.end);
  for (let at = fragment.indexOf(quote); at >= 0; at = fragment.indexOf(quote, at + 1)) {
    if (!cuts(at) && !cuts(at + quote.length)) return at;
  }
  return -1;
}

interface Word {
  word: string;
  /** Where it starts in its line. */
  start: number;
  sentenceStart: boolean;
  /** An e-mail address or a domain, its path included: carried only word for word. */
  address: boolean;
}

/**
 * A word holding „@”, or a dotted one whose last part is letters — no abbreviation such as „m.in” — that comes before a
 * path, ends in a top-level domain, or ends in two letters or more after more than one character („example.software”).
 */
function isAddress(word: string, beforePath: boolean): boolean {
  if (word.includes("@")) return true;
  const dotted = DOTTED.exec(word);
  if (dotted === null || ABBREVIATIONS.has(word.toLowerCase())) return false;
  const last = dotted[1];
  const head = lengthOf(word) - lengthOf(last) - 1;
  return beforePath || TOP_LEVEL_DOMAINS.has(last.toLowerCase()) || (lengthOf(last) >= 2 && head > 1);
}

/** Whether the full stop that opens `between` closes the abbreviation `word` but not the sentence. */
function closesAbbreviationOnly(word: string, between: string): boolean {
  const lowered = word.toLowerCase();
  if (!between.startsWith(".") || !ABBREVIATIONS.has(lowered)) return false;
  return !(SENTENCE_CLOSING.has(lowered) && between === ". ");
}

/**
 * A normalised line's words, split on „/” — but an address followed by „/” and a path is one address with it. A
 * sentence starts the line and follows „.”, „!”, „?” or „: „” — never „:” alone, nor a full stop that only closes an
 * abbreviation.
 */
function wordsOf(line: string): Word[] {
  const words: Word[] = [];
  let previous: { end: number; word: string } | undefined;
  for (const match of line.matchAll(WORD)) {
    const between = previous === undefined ? "" : line.slice(previous.end, match.index);
    const closing = previous !== undefined && closesAbbreviationOnly(previous.word, between);
    const sentenceStart = previous === undefined || SENTENCE_OPENS.test(closing ? between.slice(1) : between);
    const parts = match[0].split("/");
    if (parts.length > 1 && isAddress(parts[0], true) && PATH_START.test(parts[1])) {
      words.push({ word: match[0], start: match.index, sentenceStart, address: true });
    } else {
      let start = match.index;
      for (const [at, word] of parts.entries()) {
        const address = isAddress(word, at < parts.length - 1);
        words.push({ word, start, sentenceStart: sentenceStart && at === 0, address });
        start += word.length + 1;
      }
    }
    previous = { end: match.index + match[0].length, word: parts[parts.length - 1] };
  }
  return words;
}

function isName({ word, sentenceStart }: Word): boolean {
  return INNER_UPPER.test(word) || (!sentenceStart && INITIAL_UPPER.test(word));
}

/**
 * What a Polish case puts at the end of a name, folded: of a noun („Radom” → „Radomiu”, „Cursor” → „Cursorze”), of an
 * adjective („Polna” → „Polnej”), and nothing.
 */
const CASE_ENDINGS: ReadonlySet<string> = new Set(
  `a e i o u y ia ie io iu em iem owi ow om iom ami iami ach iach ze zie zy
ej iej ego iego emu iemu ym im ych ich ymi imi`
    .split(/\s+/)
    .concat(""),
);
/** Endings that change the last consonant of the name: „Polska” → „Polsce”, „Sopot” → „Sopocie”, „Linux” → „Linuksa”. */
const SHIFTED_ENDINGS: readonly (readonly [RegExp, RegExp])[] = [
  [/^k(?:a|e|i|o|om|ach|ami)$/, /^ce$/],
  [/^ek$/, /^k(?:a|i|u|iem|owi|ow|om|ach|ami)$/],
  [/^ec$/, /^c(?:a|e|u|em|owi|ow|om|ach|ami)$/],
  [/^el$/, /^l(?:a|u|em|owi|e)$/],
  [/^t(?:a|u|em|owi|y|ow)?$/, /^cie$/],
  [/^x$/, /^ks(?:a|u|em|ie|owi|y|ow)$/],
];
/** What two forms of one name share at least, or all of a shorter name but its last letter. */
const STEM_MIN_CHARS = 4;
/** The same where the last consonant changes, for such endings are met by chance less often: „Marek” → „Marka”. */
const SHIFTED_STEM_MIN_CHARS = 3;

/** Whether two folded words are one name in two cases: a common stem, and after it an ending of a case in both. */
function isSameNoun(left: string, right: string): boolean {
  let common = 0;
  while (common < left.length && left[common] === right[common]) common += 1;
  const minStem = Math.min(STEM_MIN_CHARS, Math.min(left.length, right.length) - 1);
  // A vowel both forms have may belong to the ending: „Claude” ~ „Claudem”, „Zakopane” ~ „Zakopanego”.
  for (const stem of [common, common - 1]) {
    if (stem >= minStem && [left, right].every((word) => CASE_ENDINGS.has(word.slice(stem)))) return true;
  }
  if (common < SHIFTED_STEM_MIN_CHARS) return false;
  const ends = [left.slice(common), right.slice(common)] as const;
  return SHIFTED_ENDINGS.some(
    ([one, other]) => (one.test(ends[0]) && other.test(ends[1])) || (one.test(ends[1]) && other.test(ends[0])),
  );
}

function splitAtDash(word: string): [string, string] {
  const at = word.indexOf(DASH);
  return at < 0 ? [word, ""] : [word.slice(0, at), word.slice(at + 1)];
}

/**
 * Whether a folded word of the text is a folded word of a carrier in another form. Hyphenated: the parts before the
 * first „–” equal, and the rests two endings („SMS–ami” ~ „SMS–ów”, „SMS” ~ „SMS–ów”) or one name. Holding „.”, „+” or
 * „#”: never. Else both of at least four letters and the same noun.
 */
function sameName(word: string, carried: string): boolean {
  if (word.includes(DASH) || carried.includes(DASH)) {
    const [head, rest] = splitAtDash(word);
    const [carriedHead, carriedRest] = splitAtDash(carried);
    if (head !== carriedHead) return false;
    return (CASE_ENDINGS.has(rest) && CASE_ENDINGS.has(carriedRest)) || isInflected(rest, carriedRest);
  }
  if (EXACT_ONLY.test(word) || EXACT_ONLY.test(carried)) return false;
  return isInflected(word, carried);
}

function isInflected(word: string, carried: string): boolean {
  return LONG_ENOUGH.test(word) && LONG_ENOUGH.test(carried) && isSameNoun(word, carried);
}

/** What the carriers hold: numbers by value, months by number, words folded and words lower-cased. */
interface Carried {
  numbers: Set<string>;
  months: Set<string>;
  words: Set<string>;
  lowered: Set<string>;
}

function linesOf(text: string): string[] {
  return text.split(LINE_BREAK).map(norm);
}

function carriedBy({ carriers, nameCarriers }: Carriers): Carried {
  const carried: Carried = { numbers: new Set(), months: new Set(), words: new Set(), lowered: new Set() };
  for (const { text, language } of carriers) {
    for (const figure of linesOf(text).flatMap((line) => figuresOf(line, language))) {
      (figure.month ? carried.months : carried.numbers).add(figure.value);
    }
  }
  for (const text of [...carriers.map((carrier) => carrier.text), ...nameCarriers]) {
    for (const { word } of linesOf(text).flatMap(wordsOf)) {
      carried.words.add(folded(word));
      carried.lowered.add(word.toLowerCase());
    }
  }
  return carried;
}

function carriesName(carried: Carried, name: string): boolean {
  const word = folded(name);
  if (carried.words.has(word)) return true;
  for (const other of carried.words) if (sameName(word, other)) return true;
  return false;
}

/** The exempt forms, folded: the words, and the phrases of several words. */
interface Exempt {
  words: ReadonlySet<string>;
  phrases: readonly string[];
}

function exemptOf(forms: readonly string[]): Exempt {
  const all = forms.map((form) => folded(norm(form)));
  return {
    words: new Set([...ALWAYS_EXEMPT, ...all.filter((form) => !form.includes(" "))]),
    phrases: all.filter((form) => form.includes(" ")),
  };
}

/** Where the phrases stand in a normalised line, neither edge inside a word. */
function phraseSpans(line: string, phrases: readonly string[]): Span[] {
  const text = folded(line);
  const spans: Span[] = [];
  for (const phrase of phrases) {
    for (let start = text.indexOf(phrase); start >= 0; start = text.indexOf(phrase, start + 1)) {
      const end = start + phrase.length;
      if (WORD_CHARACTER.test(text.charAt(start - 1)) || WORD_CHARACTER.test(text.charAt(end))) continue;
      spans.push({ start, end });
    }
  }
  return spans;
}

/**
 * Whether a word of a line may stand there: an exempt one, or one inside an exempt phrase, always; an address when it is
 * carried word for word, lower-cased; a name when it is carried; a name joined by „–” that is not carried whole, part by
 * part, a part after the first never opening a sentence; any other word always.
 */
function isCarried(word: Word, carried: Carried, exempt: ReadonlySet<string>, phrases: readonly Span[]): boolean {
  const end = word.start + word.word.length;
  if (exempt.has(folded(word.word)) || phrases.some((span) => span.start <= word.start && end <= span.end)) return true;
  if (word.address) return carried.lowered.has(word.word.toLowerCase());
  if (!isName(word) || carriesName(carried, word.word)) return true;
  const parts = word.word.split(DASH);
  if (parts.length === 1) return false;
  let start = word.start;
  return parts.every((part, at) => {
    const sentenceStart = word.sentenceStart && at === 0;
    const own: Word = { word: part, start, sentenceStart, address: isAddress(part, false) };
    start += part.length + 1;
    return isCarried(own, carried, exempt, phrases);
  });
}

function described(figure: Figure): string {
  const written = `„${shown(figure.written)}”`;
  if (figure.month) return `${written} (month ${figure.value})`;
  return figure.written === figure.value ? written : `${written} (${shown(figure.value)})`;
}

/** The failures with each said once. */
function distinct(failures: readonly TextFailure[]): TextFailure[] {
  return [...new Map(failures.map((failure) => [`${failure.kind}\n${failure.detail}`, failure])).values()];
}

/** The figures, months, names and addresses of `text`, its number words read in `language`, that no carrier holds. */
export function unbound(text: string, language: Language, carriers: Carriers): TextFailure[] {
  const carried = carriedBy(carriers);
  const exempt = exemptOf(carriers.exempt);
  const lines = linesOf(text);
  const figures = lines
    .flatMap((line) => figuresOf(line, language))
    .filter((figure) => !(figure.month ? carried.months : carried.numbers).has(figure.value))
    .map((figure): TextFailure => ({ kind: "unbound_figure", detail: `${described(figure)} is in none of the texts it may come from` }));
  const names = lines
    .flatMap((line) => {
      const phrases = phraseSpans(line, exempt.phrases);
      return wordsOf(line).filter((word) => !isCarried(word, carried, exempt.words, phrases));
    })
    .map(({ word }): TextFailure => ({ kind: "unbound_name", detail: `„${shown(word)}” is in none of the texts it may come from` }));
  return distinct([...figures, ...names]);
}

/** The links and the markup of `text`, which is to be plain prose. */
export function markup(text: string): TextFailure[] {
  const inline = INLINE_MARKUP.flatMap((pattern) => norm(text).match(pattern) ?? []).map(
    (found): TextFailure => ({ kind: "link_or_markup", detail: `„${found}” in the text` }),
  );
  const opening = linesOf(text)
    .flatMap((line) => line.match(LINE_MARKUP)?.[1] ?? [])
    .map((found): TextFailure => ({ kind: "link_or_markup", detail: `a line starts with „${found}”` }));
  return distinct([...inline, ...opening]);
}

/** The first span of a fragment whose `norm` is `wanted` and whose edges cut no word, number or address. */
function locateIn(fragment: Fragment, wanted: string): LocatedQuote | null {
  const { id, text } = fragment;
  if (text !== text.normalize("NFC")) throw new Error(`fragment ${id} is not NFC`);
  // The fragment as `norm` reads it before the trim, and where each of its characters starts in the fragment.
  let normalised = "";
  const origins: number[] = [];
  for (const match of text.matchAll(/\s+|\S/g)) {
    normalised += /^\s/.test(match[0]) ? " " : match[0].replace(DASHES, DASH);
    origins.push(match.index);
  }
  const at = cleanIndex(normalised, wanted);
  if (at < 0) return null;
  const start = origins[at];
  const end = origins[at + wanted.length - 1] + 1;
  const lineEnd = text.indexOf("\n", end);
  return {
    id,
    quote: text.slice(start, end),
    line: text.slice(text.lastIndexOf("\n", start) + 1, lineEnd < 0 ? text.length : lineEnd),
  };
}

/** Finds a quote in the fragment it names, else in the first other one that holds it; null when none does. */
export function locateQuote(fragments: readonly Fragment[], { fragment, quote }: Quote): LocatedQuote | null {
  const wanted = norm(quote);
  if (wanted === "") return null;
  const named = fragments.filter((candidate) => candidate.id === fragment);
  const others = fragments.filter((candidate) => candidate.id !== fragment);
  for (const candidate of [...named, ...others]) {
    const located = locateIn(candidate, wanted);
    if (located !== null) return located;
  }
  return null;
}
