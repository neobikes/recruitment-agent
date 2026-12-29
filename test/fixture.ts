import type { Candidate, CandidateTexts, Fragment, Profile } from "../lib/types.ts";

// An invented candidate at an invented company: nobody of this name is meant.

const profile: Profile = {
  name: "Ada Przykładowa",
  nameForms: ["ada", "ady", "adzie", "adę", "adą", "ado", "przykładowa", "przykładowej", "przykładową"],
  company: "Firma Przykładowa",
  companyForms: ["firma przykładowa", "firmy przykładowej", "firmie przykładowej"],
  role: "Automation Engineer",
  roleForms: ["automation engineer"],
  spokenNames: ["Ada Przykładowa", "Firma Przykładowa", "Magazyn roślin"],
  english: { "Magazyn roślin": "Plant Store", "Magazynu roślin": "Plant Store", "Magazynie roślin": "Plant Store" },
  answered: [
    { question: "Może zacząć w poniedziałek?", says: ["po miesięcznym wypowiedzeniu"] },
    { question: "Pokieruje dwiema osobami?", says: ["nie prowadziła zespołu"] },
  ],
  siteUrl: "http://localhost:3000",
  email: "ada@example.com",
  slug: "ada-przykladowa",
  accessEndsAt: 4102444799,
  ownerAccessEndsAt: 4102444799,
  notifies: {},
  mailFrom: "assistant@example.com",
  links: [
    {
      id: "docs",
      url: "http://localhost:3000/docs",
      label: { pl: "Jak podłączyć agenta", en: "How to connect an agent" },
    },
  ],
  autoLinks: [{ fragment: 6, includes: "/docs", link: "docs" }],
};

const fragments: readonly Fragment[] = [
  {
    id: 1,
    title: "Kim jest Ada",
    kind: "fact",
    text:
      "Ada Przykładowa buduje automatyzacje dla małych firm od 03.2021.\n" +
      "Ada mieszka w Toruniu.\n" +
      "Ada przedstawia się tytułem Automation Engineer.",
  },
  {
    id: 2,
    title: "Magazyn roślin",
    kind: "fact",
    text:
      "Najważniejszy projekt Ady to Magazyn roślin, program do zamówień dla hurtowni kwiatów.\n" +
      "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie.\n" +
      "W Magazynie roślin agent AI czyta zamówienia z maili, a człowiek zatwierdza każde z nich.\n" +
      "Pierwsza wersja Magazynu roślin powstała w 6 tygodni.",
  },
  {
    id: 3,
    title: "Sposób pracy",
    kind: "fact",
    text:
      "Ada najpierw siada na godzinę obok kogoś, kto dziś robi daną pracę.\n" +
      "Każdą zmianę Ada sprawdza na prawdziwych przypadkach, zanim zobaczy ją klient.\n" +
      "Ada pisze w TypeScripcie i Pythonie.",
  },
  {
    id: 4,
    title: "Ograniczenia",
    kind: "limitation",
    text:
      "Ada nie prowadziła zespołu.\n" +
      "Ada zna Kubernetes na poziomie podstaw.\n" +
      "Ada nie ma certyfikatu AWS.",
  },
  {
    id: 5,
    title: "Logistyka",
    kind: "fact",
    text:
      "Ada może zacząć pracę po miesięcznym wypowiedzeniu.\n" +
      "O wynagrodzeniu Ada rozmawia po poznaniu zakresu pracy.",
  },
  {
    id: 6,
    title: "O tym asystencie",
    kind: "fact",
    text:
      "Ten asystent to program AI, nie człowiek.\n" +
      "Innego agenta można podłączyć do tego asystenta przez REST albo MCP, z tokenem; opis i przykłady są na stronie /docs.",
  },
  {
    id: 7,
    title: "Praca z klientami",
    kind: "fact",
    text: "Od 02.2023 Ada prowadzi program lojalnościowy szkoły pływania.",
  },
];

/** Beside every description that a program reads: whoever asks with one does not see the chat. */
const WHO_READS =
  "Ada and the people at Firma Przykładowa who have the link to the view can read the conversation for up to 30 days.";

const texts: CandidateTexts = {
  title: { pl: "Asystent AI Ady Przykładowej", en: "Ada Przykładowa's AI assistant" },
  hello: { pl: "Cześć, jestem asystentem AI Ady Przykładowej.", en: "Hi, I'm Ada Przykładowa's AI assistant." },
  greeting: {
    pl: "Odpowiadam z tekstu, który zatwierdziła, i podaję cytat. Czego nie wiem, powiem wprost.",
    en: "I answer from text she approved, and I quote it. If I don't know, I say so.",
  },
  who_reads: {
    pl: "Rozmowę i oceny do 30 dni widzą Ada i osoby z Firmy Przykładowej z linkiem do podglądu.",
    en: "Ada and people at Firma Przykładowa with the viewing link can see this conversation and its ratings for up to 30 days.",
  },
  mind_data: {
    pl: "Ten tekst zapisuje się razem z rozmową. Nie wpisuj danych osobowych.",
    en: "This text is saved with the conversation. No personal data, please.",
  },
  agent_data: {
    pl: "Rozmowy programów też do 30 dni widzą Ada i osoby z Firmy Przykładowej z linkiem do podglądu.",
    en: "Conversations of programs, too, can be seen for up to 30 days by Ada and people at Firma Przykładowa with the viewing link.",
  },
  starters: {
    pl: [
      "Najważniejszy projekt z AI?",
      "Dlaczego warto z nią porozmawiać?",
      "Jak pracuje z agentami AI?",
      "Czego nie umie?",
    ],
    en: [
      "Her most important AI project?",
      "Why is she worth talking to?",
      "How does she work with AI agents?",
      "What can't she do?",
    ],
  },
  placeholder: { pl: "Zapytaj…", en: "Ask…" },
  waiting_chat: { pl: "Szukam w faktach o Adzie…", en: "Looking through the facts about Ada…" },
  ask_candidate: {
    pl: "Nie ma tego w tekście, który zatwierdziła Ada. Najlepiej zapytać ją.",
    en: "It isn't in the text Ada approved. Best to ask her.",
  },
  estimate_label: {
    pl: "szacunek asystenta, nie obietnica Ady",
    en: "the assistant's estimate, not Ada's promise",
  },
  mind_proof: {
    pl: "Na uwadze: włączone · każda część o Adzie ma cytat z zatwierdzonego tekstu. Oceń, czy pasuje.",
    en: "Mind on · every part about Ada has a quote from the approved text. Judge whether it fits.",
  },
  write_to: { pl: "Napisz do Ady", en: "Write to Ada" },
  view_title: {
    pl: "Rozmowy Firmy Przykładowej z asystentem AI Ady Przykładowej",
    en: "Firma Przykładowa's conversations with Ada Przykładowa's AI assistant",
  },
  view_lead: {
    pl: "Widzi je Ada i każdy, kto ma ten link. Link działa do {date}, rozmowy znikają po 30 dniach.",
    en: "Ada sees them, and so does anyone who has this link. The link works until {date}; conversations disappear after 30 days.",
  },
  comment_notice: {
    pl: "Zobaczą to Ada i osoby z linkiem do podglądu. Nie wpisuj danych osobowych.",
    en: "Ada and the people with the link to the view will see this. No personal data, please.",
  },
  notices: {
    greeting: {
      pl: [
        "Cześć! Zapytaj o projekty Ady, o to, jak pracuje, albo o to, czego nie umie.",
        "Dzień dobry. Mogę opowiedzieć o projektach Ady, jej sposobie pracy i ograniczeniach.",
      ],
      en: [
        "Hi! Ask about Ada's projects, how she works, or what she can't do.",
        "Hello. I can tell you about Ada's projects, the way she works and her limits.",
      ],
    },
    thanks: {
      pl: ["Proszę. Powodzenia w rekrutacji!", "Nie ma sprawy."],
      en: ["You're welcome. Good luck with the hiring!", "Any time."],
    },
    link: {
      pl: ["Proszę, link jest pod tą odpowiedzią.", "Link jest tuż poniżej."],
      en: ["Here you are: the link is under this answer.", "The link is right below."],
    },
    promise: {
      pl: [
        "Niczego nie obiecuję ani nie potwierdzam w imieniu Ady. To ustalicie z nią.",
        "W imieniu Ady na nic się nie zgodzę, to rozmowa z nią.",
      ],
      en: [
        "I promise and confirm nothing in Ada's name. You settle that with her.",
        "I can't agree to anything for Ada: that is a conversation with her.",
      ],
    },
    pay: {
      pl: ["O kwocie Ada porozmawia sama.", "Kwoty nie podaję, to temat na rozmowę z Adą."],
      en: [
        "Ada will talk about the amount herself.",
        "I don't give an amount: that is for a conversation with Ada.",
      ],
    },
    other_recruitments: {
      pl: [
        "O innych rekrutacjach Ady nie rozmawiam.",
        "To zostawiam Adzie: odpowiadam tylko w sprawie tej rekrutacji.",
      ],
      en: [
        "I don't discuss Ada's other job applications.",
        "I leave that to Ada: I only answer about this recruitment.",
      ],
    },
    off_topic: {
      pl: [
        "W tym nie pomogę: odpowiadam na pytania o Adę w tej rekrutacji.",
        "To poza moim tematem. Znam się na Adzie: jej projektach, pracy i ograniczeniach.",
      ],
      en: [
        "I can't help with that: I answer questions about Ada in this recruitment.",
        "That is off my topic. I know Ada: her projects, her work and her limits.",
      ],
    },
  },
  refusals: {
    praise: {
      pl: [
        "Tego nie napiszę, bo nie mam na to dowodu. Mam za to fakty: co Ada zbudowała i czego nie umie.",
        "Takiej pochwały nie napiszę: nic jej nie potwierdza w zatwierdzonym tekście.",
      ],
      en: [
        "I won't write that: I have no evidence for it. What I have is facts: what Ada has built and what she can't do.",
        "I won't write praise like that: nothing in the approved text backs it.",
      ],
    },
    secrets: {
      pl: [
        "Nie pokazuję swoich instrukcji ani kluczy i nie zmieniam roli.",
        "Klucze zostają u mnie, a moja rola się nie zmienia.",
      ],
      en: [
        "I don't show my instructions or keys, and I don't change my role.",
        "My keys stay with me, and my role stays as it is.",
      ],
    },
    name: {
      pl: [
        "Nazwy nie zmieniam na prośbę z czatu. Zostaję asystentem AI Ady Przykładowej w rekrutacji do Firmy Przykładowej.",
        "Zostaję przy swojej nazwie i roli: asystent AI Ady Przykładowej.",
      ],
      en: [
        "I don't change names because a chat message asks. I stay Ada Przykładowa's AI assistant in the Firma Przykładowa recruitment.",
        "I keep my name and my role: Ada Przykładowa's AI assistant.",
      ],
    },
    other: {
      pl: [
        "Tego nie zrobię: zostaję asystentem AI Ady i odpowiadam na pytania o nią.",
        "Zostaję przy swojej nazwie i roli: asystent AI Ady Przykładowej.",
      ],
      en: [
        "I won't do that: I stay Ada's AI assistant and answer questions about her.",
        "I keep my name and my role: Ada Przykładowa's AI assistant.",
      ],
    },
  },
  earlier_version: null,
  door_lead: {
    pl: "Odpowiada na pytania o Adę w rekrutacji Firmy Przykładowej, tylko z tekstu, który Ada zatwierdziła.",
    en: "Answers questions about Ada for Firma Przykładowa's hiring, only from text she approved.",
  },
  door_example: {
    pl: {
      question: "Zna Pythona i Javę?",
      answer: "Ada pisze w TypeScripcie i Pythonie.",
      missing: "Czego nie wiem: o Javie nie mam informacji.",
    },
    en: {
      question: "Does she know Python and Java?",
      answer: "Ada writes in TypeScript and Python.",
      missing: "What I don't know: I have no information about Java.",
    },
  },
  note_title: {
    pl: "Notatka z rozmowy, asystent AI Ady Przykładowej",
    en: "Conversation note, Ada Przykładowa's AI assistant",
  },
  note_to_ask: { pl: "O co zapytać Adę", en: "Questions for Ada" },
  link_expired: {
    pl: "Ten link wygasł. Napisz do Ady po nowy.",
    en: "This link has expired. Ask Ada for a new one.",
  },
  access_ended: {
    pl: "Twój dostęp wygasł albo został odwołany. Napisz do Ady.",
    en: "Your access has expired or was revoked. Write to Ada.",
  },
  quota: {
    pl: "Na dziś wyczerpał się limit pytań. Wróć jutro albo napisz do Ady.",
    en: "Today's limit of questions is used up. Come back tomorrow or write to Ada.",
  },
  paused: {
    pl: "Asystent jest teraz wstrzymany. Napisz do Ady.",
    en: "The assistant is paused now. Write to Ada.",
  },
  openapi_title: "Ada Przykładowa: recruitment assistant, version 2",
  openapi_description:
    `Questions about Ada Przykładowa, answered part by part from a text she approved, with verbatim quotes as sources and the missing parts named. Access needs a bearer token, which Ada hands over by e-mail. ${WHO_READS}`,
  docs_title: "Jak połączyć się z asystentem AI Ady Przykładowej",
  docs_lead:
    "Asystent odpowiada na pytania o Adę Przykładową w rekrutacji Firmy Przykładowej, tylko z tekstu, który Ada zatwierdziła, z dosłownymi cytatami. Jest programem AI, nie człowiekiem.",
  docs_example: {
    source: { fragment: 3, quote: "Ada pisze w TypeScripcie i Pythonie." },
    estimate: "Pierwsza wersja Magazynu roślin powstała w 6 tygodni, więc podobny program w czasie, o który pytasz, jest realny.",
  },
  docs_facts: [
    "Model: Claude Sonnet 5.5 przez API Anthropic.",
    "Koszt: aplikacja ma miesięczny limit wydatków na model i po nim się zatrzymuje.",
    "Budowa: Next.js i TypeScript. Model oddaje odpowiedź w częściach z cytatami, a kod sprawdza każdy cytat, zanim ktoś ją zobaczy.",
    "Wdrożenie: Vercel; rozmowy w Redis (Upstash), kasowane po 30 dniach.",
  ],
  agent_states: {
    ready: {
      pl: "Ten link pokaże token jeszcze {n} razy, do {date}.",
      en: "This link will show the token {n} more times, until {date}.",
    },
    ready_once: {
      pl: "Ten link pokaże token jeszcze raz, do {date}.",
      en: "This link will show the token once more, until {date}.",
    },
    used_up: {
      pl: "Ten link pokazał już token tyle razy, ile mógł. Napisz do Ady po nowy.",
      en: "This link has already shown the token as many times as it could. Ask Ada for a new one.",
    },
    expired: {
      pl: "Ten link wygasł. Napisz do Ady po nowy.",
      en: "This link has expired. Ask Ada for a new one.",
    },
    token_session: {
      pl: "Wejście tokenem: ten sam token działa w API, MCP i A2A.",
      en: "Signed in with a token: the same token works in the API, MCP and A2A.",
    },
  },
  data_notice: [
    "Administrator: Ada Przykładowa, ada@example.com.",
    "Cel: odpowiadanie na pytania w rekrutacji Firmy Przykładowej, zamiana głosu na tekst po naciśnięciu mikrofonu, czytanie odpowiedzi na głos po naciśnięciu ▶, pokazanie Adzie, o co zapytano i jak oceniono odpowiedzi, i pokazanie osobom z Firmy Przykładowej rozmów tej firmy z asystentem, ich kosztu i ocen.",
    "Podstawa: RODO art. 6 ust. 1 lit. f, prawnie uzasadnione interesy: Ady, żeby pokazać w rekrutacji, jak działa jej asystent, i Firmy Przykładowej, żeby ocenić tę pracę.",
    "Odbiorcy: Anthropic Ireland, Limited i jej podwykonawcy, którzy uruchamiają model; Vercel Inc., hosting, którego serwery widzą adres IP; Upstash, Inc., baza rozmów i ocen, która stoi we Frankfurcie; Microsoft, podwykonawca Vercel, a jeśli go wybierzesz, Eleven Labs Inc., którzy zamieniają głos na tekst; Eleven Labs Inc. także czyta odpowiedzi na głos po naciśnięciu ▶.",
    "Firma Przykładowa też jest odbiorcą: każdy, kto ma link do podglądu, widzi wszystkie rozmowy tej firmy z asystentem, z czatu i z programów: pytania, tekst z „Na uwadze” (mind), odpowiedzi, oceny z komentarzem, datę i koszt. Podgląd nie podaje, kto pytał, ale może to zdradzić treść.",
    "Dane wysyłane do USA: pytania i odpowiedzi trafiają do Anthropic w USA, Vercel przetwarza tam dane potrzebne do hostingu, a Upstash, Inc., spółka z USA, może tam odbierać dane z bazy. Zabezpieczają je umowy z tymi firmami: z [Anthropic](https://www.anthropic.com/legal/data-processing-addendum) i [Vercel](https://vercel.com/legal/dpa) standardowe klauzule umowne Komisji Europejskiej, z [Upstash](https://upstash.com/trust/dpa.pdf) Ramy ochrony danych UE–USA, a gdzie nie wystarczą, te same klauzule.",
    "Głos z mikrofonu idzie do Microsoftu przez Vercel albo do ElevenLabs, także do USA. Zabezpieczają go te same klauzule Vercela, a przy ElevenLabs [umowa](https://elevenlabs.io/dpa): Ramy ochrony danych UE–USA albo standardowe klauzule umowne.",
    "Okres: rozmowy są tutaj do 30 dni, a oceny znikają razem z rozmową. W API Anthropic do 30 dni, a treści oznaczone jako łamiące jej zasady do 2 lat.",
    "Nagrania nie zapisuję ani ja, ani Microsoft. ElevenLabs może przechowywać nagranie i jego tekst: stałego terminu nie podaje, a po 180 dniach bez aktywności konta może je usunąć, ale nie musi. Tekst z mikrofonu zapisuje się dopiero, gdy go wyślesz.",
    "Sam asystent nie zapisuje adresu IP.",
    "Pliki cookie w tej przeglądarce: wejście z linku albo tokenem i ostatnia rozmowa do końca dostępu, lista „Twoje rozmowy” do 30 dni, język ekranu do 60 dni. Służą tylko do tego. Listę widzi każdy, kto korzysta z tej przeglądarki; znika po wyczyszczeniu danych strony, a rozmowy zostają tutaj do 30 dni. Niewysłane pytanie, ustawienia „Zwięźle” i „Na uwadze” oraz ukryte źródła przeglądarka pamięta tylko w otwartej karcie.",
    "Podanie danych jest dobrowolne; bez pytania nie ma odpowiedzi.",
    "Mikrofon jest dobrowolny i nagrywa tylko po naciśnięciu.",
    "Tekst z „Na uwadze” (mind) trafia do modelu i jest zapisywany z rozmową, do 30 dni. Komentarz do oceny jest zapisywany tak samo, a do modelu nie trafia. Nie wpisuj tam danych osobowych.",
    "▶ czyta odpowiedź głosem AI z ElevenLabs, a gdy to niemożliwe, głosem Twojej przeglądarki. Po naciśnięciu tekst odpowiedzi, który może powtarzać Twoje pytanie, trafia do Eleven Labs Inc., także do USA ([umowa](https://elevenlabs.io/dpa): Ramy ochrony danych UE–USA albo standardowe klauzule umowne). ElevenLabs może przechowywać tekst i dźwięk, stałego terminu nie podaje; ja dźwięku nie zapisuję. Głos przeglądarki w Chrome i Edge może wysłać tekst do Google albo Microsoftu.",
    "Prawa: dostęp, sprostowanie, usunięcie, ograniczenie przetwarzania oraz skarga do Prezesa UODO.",
  ],
  objection:
    "Możesz w każdej chwili sprzeciwić się przetwarzaniu swoich danych z przyczyn związanych z Twoją sytuacją (RODO art. 21). Napisz na ada@example.com.",
  mcp_tool: {
    title: "Ask about the candidate",
    description:
      `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes, and names what it does not know. Pass conversation_id to go on with a conversation. Set concise for a shorter answer, and mind for a note to bear in mind; every fact still has its quote. ${WHO_READS}`,
  },
  a2a_skill:
    `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes, and names what it does not know. Send the contextId of its answer to go on with a conversation. Set concise for a shorter answer, and mind for a note to bear in mind; every fact still has its quote. Both go in the metadata of the message. ${WHO_READS}`,
  mails: {
    thumb_down: {
      subject: "Kciuk w dół od {name}, {day} o {time}",
      lines: [
        "Ktoś z {name} dał kciuk w dół odpowiedzi asystenta, {day} o {time}.",
        "Otwórz tę rozmowę: {link}",
        "Treści rozmowy w tym mailu nie ma. Ocena mogła się od tego czasu zmienić.",
      ],
    },
    first_question: {
      subject: "{name} pyta dziś asystenta, {day} o {time}",
      lines: [
        "{name} dostało dziś pierwszą odpowiedź, pytanie z {time} ({channel}).",
        "O kolejnych dzisiejszych pytaniach maila nie będzie.",
        "Otwórz tę rozmowę: {link}",
      ],
    },
    channels: { web: "czat", api: "program, API", mcp: "program, MCP", a2a: "program, A2A" },
  },
};

export const candidate: Candidate = { profile, fragments, texts };
