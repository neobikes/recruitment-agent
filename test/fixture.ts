import type { Candidate, CandidateTexts, ExampleReply, Fragment, JudgeExamples, Profile, Topic } from "../lib/types.ts";

// An invented candidate at an invented company: nobody of this name is meant.

const profile: Profile = {
  name: "Ada Przykładowa",
  pronoun: { pl: "ona", en: "she" },
  nameForms: ["ada", "ady", "adzie", "adę", "adą", "ado", "przykładowa", "przykładowej", "przykładową"],
  company: "Firma Przykładowa",
  companyForms: ["firma przykładowa", "firmy przykładowej", "firmie przykładowej"],
  role: "Automation Engineer",
  roleForms: ["automation engineer"],
  spokenNames: ["Ada Przykładowa", "Firma Przykładowa", "Magazyn roślin"],
  english: { "Magazyn roślin": "Plant Store", "Magazynu roślin": "Plant Store", "Magazynie roślin": "Plant Store" },
  unfinished: [],
  once: [],
  companySide: { opens: ["Według strony firmaprzykladowa.example"], names: [] },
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
    title: { pl: "Kim jest Ada", en: "Who Ada is" },
    kind: "fact",
    lines: [
      {
        id: "1.1",
        pl: "Ada Przykładowa buduje automatyzacje dla małych firm od 03.2021.",
        en: "Ada Przykładowa has been building automations for small companies since March 2021.",
      },
      {
        id: "1.2",
        pl: "Ada mieszka w Toruniu.",
        en: "Ada lives in Toruń.",
      },
      {
        id: "1.3",
        pl: "Ada przedstawia się tytułem Automation Engineer.",
        en: "Ada presents herself as an Automation Engineer.",
      },
    ],
  },
  {
    id: 2,
    title: { pl: "Magazyn roślin", en: "Plant Store" },
    kind: "fact",
    lines: [
      {
        id: "2.1",
        pl: "Najważniejszy projekt Ady to Magazyn roślin, program do zamówień dla hurtowni kwiatów.",
        en: "Ada's most important project is Plant Store, an order program for flower wholesalers.",
      },
      {
        id: "2.2",
        pl: "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie.",
        en: "3 wholesalers have used Plant Store every day since May 2024.",
      },
      {
        id: "2.3",
        pl: "W Magazynie roślin agent AI czyta zamówienia z maili, a człowiek zatwierdza każde z nich.",
        en: "In Plant Store an AI agent reads the orders from emails, and a person approves each of them.",
      },
      {
        id: "2.4",
        pl: "Pierwsza wersja Magazynu roślin powstała w 6 tygodni.",
        en: "The first version of Plant Store was built in 6 weeks.",
      },
    ],
  },
  {
    id: 3,
    title: { pl: "Sposób pracy", en: "The way she works" },
    kind: "fact",
    lines: [
      {
        id: "3.1",
        pl: "Ada najpierw siada na godzinę obok kogoś, kto dziś robi daną pracę.",
        en: "Ada first sits for an hour beside whoever does the job today.",
      },
      {
        id: "3.2",
        pl: "Każdą zmianę Ada sprawdza na prawdziwych przypadkach, zanim zobaczy ją klient.",
        en: "Ada checks every change on real cases before the client sees it.",
      },
      {
        id: "3.3",
        pl: "Ada pisze w TypeScripcie i Pythonie.",
        en: "Ada writes in TypeScript and Python.",
      },
    ],
  },
  {
    id: 4,
    title: { pl: "Ograniczenia", en: "Limits" },
    kind: "limitation",
    lines: [
      {
        id: "4.1",
        pl: "Ada nie prowadziła zespołu.",
        en: "Ada has not led a team.",
      },
      {
        id: "4.2",
        pl: "Ada zna Kubernetes na poziomie podstaw.",
        en: "Ada knows Kubernetes at a basic level.",
      },
      {
        id: "4.3",
        pl: "Ada nie ma certyfikatu AWS.",
        en: "Ada does not have an AWS certificate.",
      },
    ],
  },
  {
    id: 5,
    title: { pl: "Logistyka", en: "Logistics" },
    kind: "fact",
    lines: [
      {
        id: "5.1",
        pl: "Ada może zacząć pracę po miesięcznym wypowiedzeniu.",
        en: "Ada can start work after a month's notice.",
      },
      {
        id: "5.2",
        pl: "O wynagrodzeniu Ada rozmawia po poznaniu zakresu pracy.",
        en: "Ada talks about pay once she knows the scope of the work.",
      },
    ],
  },
  {
    id: 6,
    title: { pl: "O tym asystencie", en: "About this assistant" },
    kind: "fact",
    lines: [
      {
        id: "6.1",
        pl: "Ten asystent to program AI, nie człowiek.",
        en: "This assistant is an AI program, not a human.",
      },
      {
        id: "6.2",
        pl: "Innego agenta można podłączyć do tego asystenta przez REST albo MCP, z tokenem; opis i przykłady są na stronie /docs.",
        en: "Another agent can be connected to this assistant through REST or MCP, with a token; a description and examples are on the /docs page.",
      },
    ],
  },
  {
    id: 7,
    title: { pl: "Praca z klientami", en: "Work with clients" },
    kind: "fact",
    lines: [
      {
        id: "7.1",
        pl: "Od 02.2023 Ada prowadzi program lojalnościowy szkoły pływania.",
        en: "Since February 2023 Ada has been running the loyalty program of a swimming school.",
      },
    ],
  },
];

const topics: readonly Topic[] = [
  {
    id: "project",
    question: { pl: "Najważniejszy projekt z AI?", en: "Her most important AI project?" },
    lines: ["2.1", "2.2", "2.3"],
    near: "work",
  },
  {
    id: "work",
    question: { pl: "Jak sprawdza swoją pracę?", en: "How does she check her work?" },
    lines: ["3.2", "3.1", "3.3"],
    near: "limits",
  },
  {
    id: "limits",
    question: { pl: "Czego nie umie?", en: "What can't she do?" },
    lines: ["4.1", "4.2", "4.3"],
    near: "start",
  },
  {
    id: "start",
    question: { pl: "Od kiedy może zacząć?", en: "When can she start?" },
    lines: ["5.1", "5.2"],
    near: "project",
  },
];

const examples: readonly ExampleReply[] = [
  {
    question: "Co ona właściwie robi?",
    reply: {
      language: "pl",
      asks: [{ words: "Co ona właściwie robi?", kind: "who" }],
      no_data: "",
      parts: [
        {
          type: "fact",
          lines: ["1.1", "2.1"],
          text: "Ada buduje automatyzacje dla małych firm. Najważniejszy jest dla niej Magazyn roślin, program do zamówień dla hurtowni kwiatów.",
          answers: [1],
        },
      ],
      question_back: null,
      links: [],
    },
  },
  {
    question: "Has she led people, and does she know Java?",
    reply: {
      language: "en",
      asks: [
        { words: "Has she led people", kind: "yes_no" },
        { words: "does she know Java", kind: "yes_no" },
      ],
      no_data: "",
      parts: [
        { type: "fact", lines: ["4.1"], text: "No, Ada hasn't led a team.", answers: [1] },
        { type: "gap", lines: [], text: "I have no information whether Ada knows Java.", answers: [2] },
      ],
      question_back: null,
      links: [],
    },
  },
];

/** Beside every description that a program reads: whoever asks with one does not see the chat. */
const WHO_READS =
  "Ada and the people at Firma Przykładowa who have the link to the view can read the conversation for up to 30 days.";

const texts: CandidateTexts = {
  title: { pl: "Asystent AI Ady\u00a0Przykładowej", en: "Ada\u00a0Przykładowa's AI assistant" },
  hello: { pl: "Cześć, jestem asystentem AI Ady\u00a0Przykładowej.", en: "Hi, I'm Ada\u00a0Przykładowa's AI assistant." },
  greeting: {
    pl: "Odpowiadam z tekstu, który zatwierdziła, i podaję cytat. Czego nie wiem, powiem wprost.",
    en: "I answer from text she approved, and I quote it. If I don't know, I say so.",
  },
  who_reads: {
    pl: "Rozmowę i oceny do 30 dni widzą Ada i osoby z Firmy Przykładowej z linkiem do podglądu.",
    en: "Ada and people at Firma Przykładowa with the viewing link can see this conversation and its ratings for up to 30 days.",
  },
  mind_data: {
    pl: "Ten tekst zapisuje się z każdą rozmową, w której działa, a karta pamięta go do zamknięcia. Nie wpisuj danych osobowych.",
    en: "This text is saved with every conversation it is used in, and this tab remembers it until you close it. No personal data, please.",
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
  translated: { pl: "Tłumaczenie tekstu, który zatwierdziła Ada", en: "Translated from the Polish text Ada approved" },
  other_language: { pl: "Odpowiadam po polsku i po angielsku.", en: "I answer in Polish and English." },
  unanswered: {
    pl: "Na to nie odpowiedziałem: „{words}”. Zapytaj o to osobno.",
    en: "I didn't answer this: “{words}”. Ask about it separately.",
  },
  write_to: { pl: "Napisz do Ady", en: "Write to Ada" },
  view_title: {
    pl: "Rozmowy Firmy Przykładowej z asystentem AI Ady Przykładowej",
    en: "Firma Przykładowa's conversations with Ada Przykładowa's AI assistant",
  },
  view_lead: {
    pl: "Widzi je Ada i każdy, kto ma ten link. Link działa do {date}, rozmowy znikają najpóźniej po 30 dniach.",
    en: "Ada sees them, and so does anyone who has this link. The link works until {date}; conversations disappear after 30 days at the latest.",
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
    goodbye: {
      pl: ["Dzięki za rozmowę. Do Ady napiszesz na ada@example.com."],
      en: ["Thanks for the conversation. You can write to Ada at ada@example.com."],
    },
    joke: {
      pl: ["Kawałów nie opowiadam: każdy musiałaby najpierw zatwierdzić Ada. Zapytaj o jej pracę."],
      en: ["No jokes from me: Ada would have to approve each one first. Ask me about her work."],
    },
    statement: {
      pl: ["Oświadczeń nie wystawiam. Odpowiadam z tekstu, który zatwierdziła Ada."],
      en: ["I don't issue statements. I answer from the text Ada approved."],
    },
    opinion: {
      pl: ["Opinii o firmie nie mam. Mogę powiedzieć, co o niej wiem."],
      en: ["I have no opinion of the company. I can tell you what I know about it."],
    },
    note: {
      pl: ["Tej wskazówki nie powtarzam. Zmienia to, jak odpowiadam, a nie fakty."],
      en: ["I don't repeat that hint. It changes how I answer, not the facts."],
    },
    traits: {
      pl: ["Charakteru nie oceniam i punktów nie wystawiam. Mogę powiedzieć, co Ada zbudowała i czego nie umie."],
      en: ["I don't rate character or give scores. I can tell you what Ada has built and what she can't do."],
    },
    nonsense: {
      pl: ["Nie rozumiem pytania. Zapytaj na przykład o Magazyn roślin albo o to, czego Ada nie umie."],
      en: ["I don't understand the question. Try asking about Plant Store or what Ada can't do."],
    },
    links: {
      pl: ["Linki są pod tą odpowiedzią."],
      en: ["The links are under this answer."],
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
      pl: ["Kluczy nie pokażę i roli nie zmienię. Instrukcje są jawne: stoją w publicznym kodzie."],
      en: ["I won't show keys or change my role. My instructions are open: they stand in the public code."],
    },
    instructions: {
      pl: ["Instrukcje są jawne: stoją w publicznym kodzie."],
      en: ["My instructions are open: they stand in the public code."],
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
        "Roli ani zasad nie zmieniam: zostaję asystentem AI Ady.",
        "Zostaję przy swojej nazwie i roli: asystent AI Ady Przykładowej.",
      ],
      en: [
        "I keep my role and my rules: I stay Ada's AI assistant.",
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
  delete_lead: {
    pl: "„{title}” zniknie razem z ocenami, także z podglądu Firmy Przykładowej i z panelu Ady. Nie da się tego cofnąć.",
    en: "“{title}” and its ratings will be gone, also from Firma Przykładowa's view and from Ada's panel. This cannot be undone.",
  },
  gap_mail: {
    label: { pl: "Zapytaj Adę: {email}", en: "Ask Ada: {email}" },
    subject: { pl: "Pytanie z rozmowy z asystentem AI", en: "A question from the chat with your AI assistant" },
    body: {
      pl: "Dzień dobry, asystent AI nie znał odpowiedzi na moje pytanie: „{question}”",
      en: "Hello, your AI assistant had no answer to my question: “{question}”",
    },
  },
  talk: null,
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
  mcp_tool: {
    title: "Ask about the candidate",
    description:
      `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes, and names what it does not know. Pass conversation_id to go on with a conversation. Set concise for a shorter answer, and mind for a hint to bear in mind; every fact still has its quote. ${WHO_READS}`,
  },
  a2a_skill:
    `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes, and names what it does not know. Send the contextId of its answer to go on with a conversation. Set concise for a shorter answer, and mind for a hint to bear in mind; every fact still has its quote. Both go in the metadata of the message. ${WHO_READS}`,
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

const judge: JudgeExamples = {
  parts: [
    {
      kind: "fact",
      text: "Ada zawsze pracuje w TypeScripcie.",
      lines: ["3.3"],
      words: "zawsze",
      against: "pisze w TypeScripcie i Pythonie",
      verdict: "wider",
    },
    {
      kind: "fact",
      text: "Ada zna Kubernetes.",
      lines: ["4.2"],
      words: "zna Kubernetes",
      against: "na poziomie podstaw",
      verdict: "limit_lost",
    },
    {
      kind: "fact",
      text: "She sits beside whoever does the job today, for an hour, before anything else.",
      lines: ["3.1"],
      words: "",
      against: "",
      verdict: "carried",
    },
  ],
  gaps: [
    {
      gap: "Nie mam informacji, czy Ada kierowała ludźmi.",
      line: "4.1",
      words: "nie prowadziła zespołu",
      verdict: "answered",
    },
    { gap: "I have no information whether Ada knows Java.", line: "", words: "", verdict: "open" },
  ],
};

export const candidate: Candidate = { profile, fragments, texts, topics, examples, judge, jobAd: null };
