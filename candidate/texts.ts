import type { CandidateTexts } from "../lib/types.ts";

/** Beside every description that a program reads: whoever asks with one does not see the chat. */
const WHO_READS =
  "Ada and the people at Firma Przykładowa who have the link to the view can read the conversation for up to 30 days.";

export const texts: CandidateTexts = {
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
    `Questions about Ada Przykładowa, answered part by part from a text she approved, with verbatim quotes as sources (in an English answer their translations, beside the Polish originals) and the missing parts named. Access needs a bearer token, which Ada hands over by e-mail. ${WHO_READS}`,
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
      `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes (in an English answer their translations, with the approved Polish line in original), and names what it does not know. Pass conversation_id to go on with a conversation. Set concise for a shorter answer, and mind for a hint to bear in mind; every fact still has its quote. ${WHO_READS}`,
  },
  a2a_skill:
    `Ask the recruitment assistant of Ada Przykładowa about her projects, experience, skills, limits, way of working or logistics. It answers the part it knows from a text she approved, with verbatim quotes (in an English answer their translations, with the approved Polish line in original), and names what it does not know. Send the contextId of its answer to go on with a conversation. Set concise for a shorter answer, and mind for a hint to bear in mind; every fact still has its quote. Both go in the metadata of the message. ${WHO_READS}`,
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
