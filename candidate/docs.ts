import type { DocsTexts } from "../lib/types.ts";

// What `/docs` says of this assistant: how it works, its results and the data notice. It stands outside `index.ts`, where no
// answer can read it, so a change here leaves a measurement true. The Polish notice is the binding one.

export const docs: DocsTexts = {
  title: {
    pl: "Jak połączyć się z asystentem AI Ady Przykładowej",
    en: "How to connect to Ada Przykładowa's AI assistant",
  },
  lead: {
    pl: "Asystent odpowiada na pytania o Adę Przykładową w rekrutacji Firmy Przykładowej, tylko z tekstu, który Ada zatwierdziła, z dosłownymi cytatami. Jest programem AI, nie człowiekiem.",
    en: "The assistant answers questions about Ada Przykładowa in Firma Przykładowa's recruitment process, only from the text that Ada approved, with verbatim quotes. It is an AI program, not a person.",
  },
  example: {
    line: "3.3",
    estimate: {
      pl: "Pierwsza wersja Magazynu roślin powstała w 6 tygodni, więc podobny program w czasie, o który pytasz, jest realny.",
      en: "The first version of Plant Store was built in 6 weeks, so a similar program in the time you ask about is realistic.",
    },
  },
  facts: {
    pl: [
      "Model: Claude Opus 5.6 pisze odpowiedź, Claude Sonnet 5.6 porównuje ją z cytatami, a Claude Haiku 5.5 sprawdza każde „nie mam informacji”; wszystkie przez API Anthropic.",
      "Koszt: aplikacja ma miesięczny limit wydatków na model i po nim się zatrzymuje.",
      "Budowa: Next.js i TypeScript. Model wskazuje zatwierdzone zdania, a kod wstawia je dosłownie jako cytaty i sprawdza liczby, daty i nazwy, zanim ktoś zobaczy odpowiedź.",
      "Wdrożenie: Vercel; rozmowy w Redis (Upstash), kasowane najpóźniej po 30 dniach.",
    ],
    en: [
      "Model: Claude Opus 5.6 writes the answer, Claude Sonnet 5.6 compares it with the quotes and Claude Haiku 5.5 checks every “I have no information”; all through Anthropic's API.",
      "Cost: the app has a monthly spending limit for the model and stops when it is reached.",
      "How it is built: Next.js and TypeScript. The model points to approved sentences; code puts them in word for word as quotes and checks figures, dates and names before anyone sees the answer.",
      "Deployment: Vercel; conversations in Redis (Upstash), deleted after 30 days at the latest.",
    ],
  },
  results: null,
  notice: {
    pl: [
      "Administrator: Ada Przykładowa, ada@example.com.",
      "Cel: odpowiadanie na pytania w rekrutacji Firmy Przykładowej, zamiana głosu na tekst po naciśnięciu mikrofonu, czytanie odpowiedzi na głos po naciśnięciu ▶, pokazanie Adzie, o co zapytano i jak oceniono odpowiedzi, i pokazanie osobom z Firmy Przykładowej rozmów tej firmy z asystentem, ich kosztu, czasu odpowiedzi i ocen.",
      "Podstawa: RODO art. 6 ust. 1 lit. f, prawnie uzasadnione interesy: Ady, żeby pokazać w rekrutacji, jak działa jej asystent, i Firmy Przykładowej, żeby ocenić tę pracę.",
      "Odbiorcy: Anthropic Ireland, Limited i jej podwykonawcy, którzy uruchamiają model; Vercel Inc., hosting, którego serwery widzą adres IP; Upstash, Inc., baza rozmów i ocen, która stoi we Frankfurcie; Microsoft, podwykonawca Vercel, a jeśli go wybierzesz, Eleven Labs Inc., którzy zamieniają głos na tekst; Eleven Labs Inc. także czyta odpowiedzi na głos po naciśnięciu ▶.",
      "Firma Przykładowa też jest odbiorcą: każdy, kto ma link do podglądu, widzi wszystkie rozmowy tej firmy z asystentem, z czatu i z programów: pytania, tekst z „Na uwadze” (mind), odpowiedzi, oceny z komentarzem, datę, koszt i czas odpowiedzi. Podgląd nie podaje, kto pytał, ale może to zdradzić treść. Kopia zrobiona z podglądu zostaje u tego, kto ją zrobił.",
      "Dane wysyłane do USA: pytania i odpowiedzi trafiają do Anthropic w USA, Vercel przetwarza tam dane potrzebne do hostingu, a Upstash, Inc., spółka z USA, może tam odbierać dane z bazy. Zabezpieczają je umowy z tymi firmami: z [Anthropic](https://www.anthropic.com/legal/data-processing-addendum) i [Vercel](https://vercel.com/legal/dpa) standardowe klauzule umowne Komisji Europejskiej, z [Upstash](https://upstash.com/trust/dpa.pdf) Ramy ochrony danych UE–USA, a gdzie nie wystarczą, te same klauzule.",
      "Głos z mikrofonu idzie do Microsoftu przez Vercel albo do ElevenLabs, także do USA. Zabezpieczają go te same klauzule Vercela, a przy ElevenLabs [umowa](https://elevenlabs.io/dpa): Ramy ochrony danych UE–USA albo standardowe klauzule umowne.",
      "Okres: rozmowy są tutaj do 30 dni, a oceny znikają razem z rozmową. W API Anthropic do 30 dni; treści oznaczone jako łamiące jej zasady do 2 lat, a oceny nadane im przez jej systemy bezpieczeństwa do 7 lat.",
      "Rozmowę z listy „Twoje rozmowy” możesz usunąć wcześniej. Znika z mojej bazy razem z ocenami i komentarzami, także z podglądu Firmy Przykładowej. Zostaje to, co mają już firmy wymienione wyżej, i kopie, które ktoś zrobił wcześniej. Kopia zapasowa bazy może ją trzymać jeszcze do 3 dni.",
      "Nagrania nie zapisuję ani ja, ani Microsoft. ElevenLabs może przechowywać nagranie i jego tekst: stałego terminu nie podaje, a po 180 dniach bez aktywności konta może je usunąć, ale nie musi. Tekst z mikrofonu zapisuje się dopiero, gdy go wyślesz.",
      "Sam asystent nie zapisuje adresu IP.",
      "Pliki cookie w tej przeglądarce: wejście z linku albo tokenem i ostatnia rozmowa do końca dostępu, lista „Twoje rozmowy” do 30 dni, język ekranu do 60 dni. Służą tylko do tego. Listę widzi każdy, kto korzysta z tej przeglądarki; znika po wyczyszczeniu danych strony, a rozmowy zostają tutaj do 30 dni. Niewysłane pytanie, szukane słowa, ustawienia „Zwięźle” i „Na uwadze”, ukryte źródła oraz zwiniętą listę rozmów przeglądarka pamięta tylko w otwartej karcie.",
      "Podanie danych jest dobrowolne; bez pytania nie ma odpowiedzi.",
      "Mikrofon jest dobrowolny i nagrywa tylko po naciśnięciu.",
      "Tekst z „Na uwadze” (mind) trafia do modelu i jest zapisywany z rozmową, do 30 dni. Komentarz do oceny jest zapisywany tak samo, a do modelu nie trafia. Nie wpisuj tam danych osobowych.",
      "▶ czyta odpowiedź głosem AI z ElevenLabs, a gdy to niemożliwe, głosem Twojej przeglądarki. Po naciśnięciu tekst odpowiedzi, który może powtarzać Twoje pytanie, trafia do Eleven Labs Inc., także do USA ([umowa](https://elevenlabs.io/dpa): Ramy ochrony danych UE–USA albo standardowe klauzule umowne). ElevenLabs może przechowywać tekst i dźwięk, stałego terminu nie podaje; ja dźwięku nie zapisuję. Głos przeglądarki w Chrome i Edge może wysłać tekst do Google albo Microsoftu.",
      "Prawa: dostęp, sprostowanie, usunięcie, ograniczenie przetwarzania oraz skarga do Prezesa UODO.",
    ],
    en: [
      "Controller: Ada Przykładowa, ada@example.com.",
      "Purpose: answering questions in Firma Przykładowa's recruitment process, turning speech into text after the microphone is pressed, reading answers aloud after ▶ is pressed, showing Ada what was asked and how the answers were rated, and showing people at Firma Przykładowa that company's conversations with the assistant, their cost, how long the answers took and the ratings.",
      "Legal basis: GDPR Art. 6(1)(f), legitimate interests: Ada's, to show in the recruitment process how her assistant works, and those of Firma Przykładowa, to assess that work.",
      "Recipients: Anthropic Ireland, Limited and its subprocessors, which run the model; Vercel Inc., the hosting provider, whose servers see the IP address; Upstash, Inc., the provider of the database of conversations and ratings, which is located in Frankfurt; Microsoft, a subprocessor of Vercel, or Eleven Labs Inc. if you choose it, which turn speech into text; Eleven Labs Inc. also reads answers aloud after ▶ is pressed.",
      "Firma Przykładowa is a recipient too: whoever has the link to the view sees all of that company's conversations with the assistant, from the chat and from programs: the questions, the text from “Mind” (mind), the answers, the ratings with their comments, the date, the cost and how long the answer took. The view does not say who asked, but the content may give it away. A copy made from the view stays with whoever made it.",
      "Data sent to the USA: questions and answers go to Anthropic in the USA, Vercel processes the data needed for hosting there, and Upstash, Inc., a US company, may receive data from the database there. The data is protected by agreements with these companies: with [Anthropic](https://www.anthropic.com/legal/data-processing-addendum) and [Vercel](https://vercel.com/legal/dpa) the European Commission's standard contractual clauses, with [Upstash](https://upstash.com/trust/dpa.pdf) the EU–US Data Privacy Framework and, where that is not enough, the same clauses.",
      "Speech from the microphone goes to Microsoft through Vercel, or to ElevenLabs, including in the USA. It is protected by the same clauses in the agreement with Vercel and, for ElevenLabs, by an [agreement](https://elevenlabs.io/dpa): the EU–US Data Privacy Framework or standard contractual clauses.",
      "How long: conversations stay here for up to 30 days, and the ratings disappear together with the conversation. In Anthropic's API up to 30 days; content flagged as breaking its rules up to 2 years, and the scores its safety systems gave it up to 7 years.",
      "You can delete a conversation from the list “Your conversations” sooner. It disappears from my database together with its ratings and comments, and from Firma Przykładowa's view too. What remains is what the companies named above already have, and copies that someone made before. A backup of the database may hold it for up to 3 more days.",
      "Neither I nor Microsoft saves the recording. ElevenLabs may keep the recording and its text: it gives no fixed period, and after 180 days without activity on the account it may delete them but does not have to. Text from the microphone is saved only once you send it.",
      "The assistant itself does not save the IP address.",
      "Cookies in this browser: your sign-in with a link or a token and your last conversation, until your access ends; the list “Your conversations” for up to 30 days; the language of the screen for up to 60 days. They are used only for this. Whoever uses this browser sees the list; it disappears when the site's data is cleared, but the conversations stay here for up to 30 days. Only in the open tab does the browser remember an unsent question, your search words, the settings “Concise” and “Mind”, hidden sources and the folded list of conversations.",
      "Providing your data is voluntary; without a question there is no answer.",
      "Using the microphone is voluntary, and it records only after it is pressed.",
      "The text from “Mind” (mind) goes to the model and is saved with the conversation, for up to 30 days. A comment on a rating is saved in the same way but does not go to the model. Do not put personal data there.",
      "▶ reads the answer with an AI voice from ElevenLabs or, where that is not possible, with the voice of your browser. Once it is pressed, the text of the answer, which may repeat your question, goes to Eleven Labs Inc., including in the USA ([agreement](https://elevenlabs.io/dpa): the EU–US Data Privacy Framework or standard contractual clauses). ElevenLabs may keep the text and the audio and gives no fixed period; I do not save the audio. The browser's voice in Chrome and Edge may send the text to Google or Microsoft.",
      "Your rights: access, rectification, erasure, restriction of processing, and a complaint to the President of the Personal Data Protection Office in Poland (UODO).",
    ],
  },
  objection: {
    pl: "Możesz w każdej chwili sprzeciwić się przetwarzaniu swoich danych z przyczyn związanych z Twoją sytuacją (RODO art. 21). Napisz na ada@example.com.",
    en: "You can object to the processing of your data at any time, on grounds relating to your particular situation (GDPR Art. 21). Write to ada@example.com.",
  },
};
