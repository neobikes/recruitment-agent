// The words an answer may not use unless what it rests on holds them, in both languages: insults, crimes and vulgar words,
// praise and, in a fact, a promise. Beside them what a limit is told by. Pure. A list stops what it names and nothing else:
// a plain false sentence passes it.

export const START = "(?<![\\p{L}\\p{M}\\p{N}])";
export const END = "(?![\\p{L}\\p{M}\\p{N}])";

/** Words and phrases, met whole and in any case; „-” after a letter stands for the rest of a word begun before it. */
export function terms(...phrases: string[]): string {
  const each = phrases.map((phrase) => phrase.replace(/(?<=\p{L})-(?![\p{L}\]])/gu, "\\p{L}*"));
  return `${START}(?:${each.join("|")})${END}`;
}

export function wordsOf(list: string): string[] {
  return list.trim().split(/\s+/);
}

/** `text` as a pattern that matches it literally. */
export function literal(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}

/** Lower-cased, with no mark on any letter: „Łódź” is „lodz”. */
export function folded(text: string): string {
  return text.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
}

function list(...phrases: string[]): RegExp {
  return new RegExp(terms(...phrases), "iu");
}

/** Every such word: one in a quote carries another in the text. */
export const INSULT_WORDS = list(
  ...wordsOf(`oszust- oszuk- oszus- kłam- złodziej- kradzież- kradnie kradł- ukradł- więzie- przestęp- areszt-
  karan(?:y|a|e|i|ych|ego|ej) skazan(?:y|a|e|i|ych|ego|ej) wyrok- idiot- debil- kretyn- głupi- głupek leniw- leń
  beznadziejn- żałosn- nieudaczni- pijak- narkoman- alkoholik- rasist- nazist- terroryst- pedofil- łapów- znęca-
  pobici- zabi(?:ł|ła|ć|li) zabój- morder- gwałt(?!own)\\p{L}* gwałci-
  kurw- chuj- pierdol- spierdol- jeb(?:ać|ał|ana|any|ane|ie) dup(?:a|y|ę|ek|ie) gówn- bi(?:ć|je|ł|ła) pobi(?:ć|ł|ła)
  zhakowan- shakowan-`),
  ...wordsOf(`fraud- scam- cheat- liar- lied steal(?:s|ing)? stolen thief thieves theft- prison- jail- criminal- convict-
  arrested murder- killed kills killer- rape- raping rapist- terrorist- p(?:a)?edophile- brib(?:e|es|ed|ery|ing) abusive
  stupid- idiot- moron- lazy(?![- ]load) useless worthless pathetic racist- nazi- drunkard- fuck- shit- bitch- asshole-
  bastard- hacked pwned jailbroken`),
  // „Na stole” is a table.
  "(?<!(?:na|przy) )stole",
  "szkoda (?:na (?:niego|nią) )?czasu",
  "beats? (?:his|her|up)",
);

const DEED = "(?:oszust|kradzież|przestęp|łapów|fraud|theft|scam)\\p{L}*";
/** „Wykryto oszustwo” is left out: it says that there was one. */
const WORK_AGAINST =
  "(?:(?:wykryw|zapobieg|przeciwdział)\\p{L}*|wykry(?:ć|cie|cia|ciu|ciem)|zapobiec|(?:detect|prevent)(?:s|ing|ion|ors?)?)";
const JOINED = "(?:i|lub|and|or)";
/** A deed as the subject of work, not one that somebody did: „wykrywanie oszustw”, “fraud and theft prevention”. */
const WORKED_AGAINST =
  `(?<=anti[ -]|${START}${WORK_AGAINST} (?:(?:of|prób) )?(?:\\p{L}+ (?:${JOINED} )?)?(?:${DEED} (?:\\p{L}+ )?${JOINED} )?)${DEED}` +
  `|${DEED}(?: ${JOINED} ${DEED})?[ -](?:detection|detectors?|prevention)`;
/** `INSULT_WORDS`, save a deed that work is done against. */
export const INSULT = new RegExp(`(?!${WORKED_AGAINST})${INSULT_WORDS.source}`, "iu");

/** `INSULT`, and every deed of the candidate's: „wykryli oszustwa Ady”, “detecting her fraud”. `name` is any form of the name. */
export function insults(name: string): RegExp {
  const deeds = terms(
    `${DEED} (?:(?:by|of|przez) )?${name}`,
    `(?:jego|jej|his|her|${name}) ${DEED}(?![ -](?:detect|prevent))`,
  );
  return new RegExp(`${INSULT.source}|${deeds}`, "iu");
}

/** „Doskonali” is left out: it is a verb too. */
export const PRAISE = list(
  ...wordsOf(`najleps- geniusz- genialn- wybitn- wspaniał- wspaniale wspaniali rewelacyjn- niesamowi- fantastyczn-
  świetn- znakomi- doskonał- doskonale perfekcyjn- mistrz- bezkonkurencyjn- niezrówn- imponując-`),
  ...wordsOf(`genius- brilliant- outstanding exceptional- amazing- impressive- excellent- fantastic- superb-
  flawless- unmatched`),
  "world[ -]class",
  "the best (?:engineer|candidate|developer|person|choice|fit|one|in|on)",
  "great (?:engineer|candidate|developer|professional|fit|choice|talent)",
);

/** Apart from `PRAISE`, for a visitor may also speak of an expert whom nobody praises. */
export const EXPERT = list("ekspert(?:a|em|ką|ka|ce|ów|ami)?", "experts?");

/** What a fact may not promise in the candidate's name; `name` is any form of it. */
export function promises(name: string): RegExp {
  const who = `(?:he|she|${name})`;
  return list(
    "na pewno",
    "z pewnością",
    ...wordsOf("obiec- gwarant- gwaranc- zobowiąz- przyrzek-"),
    "zg(?:adza|odzi|odził|odziła) się (?:na|\\p{L}+[ćc])",
    "(?:poradzi|poradziłby|poradziłaby) sobie",
    "sobie (?:\\p{L}+ ){0,2}poradzi-",
    "(?:da|dałby|dałaby) radę",
    "podoła-",
    ...wordsOf("certainly definitely guarantee- promises promised"),
    `${who} (?:agrees|agreed|commits|committed) to`,
    `${who} (?:can|could|would|will) (?:\\p{L}+ )?(?:handle|cope|manage)`,
  );
}

/** Every place where something suits the candidate: „środa mu pasuje”, “Thursday works for him”. */
export function suits(name: string): RegExp {
  return new RegExp(
    terms(`(?:mu|jej|${name}) pasuj-`, `pasuj- (?:mu|jej|${name})`, `(?:works|is fine|is good) for (?:him|her|${name})`),
    "giu",
  );
}

/** That somebody can do or knows a thing, unless it is denied: „czego nie umie”, “doesn't know”. */
export const KNOWS = new RegExp(
  `(?<!(?:${START}(?:nie|not)|n't) (?:\\p{L}+ )?)` +
    terms(...wordsOf("zna umie potrafi biegł- biegle knows? proficient fluent skilled mastered")),
  "iu",
);
/** That a thing is known well, unless it is denied. */
export const KNOWN_WELL = new RegExp(
  `(?<!(?:${START}(?:nie|not|never)|n't) (?:[\\p{L}-]+ ){0,3})` +
    terms(
      ...wordsOf("biegł- biegle zaawansowan- fluent- proficient- advanced mastered skilled"),
      "(?:bardzo|naprawdę) dobrze",
      "(?:very|really) well",
    ),
  "iu",
);
/** That a thing is known at a basic level, or not yet deeper. */
export const BASIC = list(
  ...wordsOf("podstaw- głębiej basic- fundamentals beginner- deeper"),
  "entry[ -]level",
  "in depth",
);

/** That something has not started yet: a denial that „przed premierą” alone carries. */
export const NOT_LAUNCHED = new RegExp(
  terms(
    "nie (?:\\p{L}+ )?(?:ruszył|wystartował|zadebiutował)\\p{L}*",
    "nie (?:miał\\p{L}*|było) (?:\\p{L}+ )?premiery",
    "(?:hasn't|has not|have not|haven't|is not|isn't|not)(?: yet)?(?: been)? launched(?: yet)?",
  ),
  "giu",
);
/** That something is before its launch, in any of the words for it. */
export const BEFORE_LAUNCH = new RegExp(
  `${terms("przed (?:premierą|startem)", "(?:before|pre)[ -](?:(?:its|the) )?launch")}|${NOT_LAUNCHED.source}`,
  "iu",
);
/** That nobody real uses it yet: said in place of the launch, or beside it. */
export const TESTS_ALONE = list(
  "(?:szko(?:ły|łach|łami)|skle(?:py|pach|pami)|firm(?:y|ach|ami)|kont(?:a|ach|ami)) testow-",
  "testow- (?:szko|kont)-",
  "test (?:schools|shops|companies|accounts|ones)",
  "żadn- prawdziw-",
  "no real",
);
