# Asystent rekrutacyjny

Odpowiada na pytania rekrutera o kandydata: na czacie, przez REST, MCP i A2A. Każdy fakt ma cytat. Kandydatka, Ada Przykładowa, jest wymyślona.

- **Model:** Claude Opus 5.6 pisze odpowiedź; Claude Sonnet 5.6 porównuje ją z cytatami; Claude Haiku 5.5 sprawdza każde „nie mam informacji”.
- **Hosting:** Vercel, Frankfurt; rozmowy do 30 dni w Upstash Redis.
- **Źródło wiedzy:** jeden plik, `candidate/knowledge.ts`, ze zdaniami zatwierdzonymi przez kandydata.
- **Dostęp:** podpisany token z datą końca, który można odwołać; limity pytań i pieniędzy.
- **Koszt miesięczny:** około 40 USD przy 300 pytaniach: 20 za Vercel Pro i około 20 za model. Baza mieści się w darmowym planie. Czytanie na głos wymaga płatnego planu ElevenLabs, osobno. Przy 45 USD za model asystent się zatrzymuje.
- **Co dalej:** pytania prawdziwych rekruterów w testach; mniej niepotrzebnych „nie mam informacji”.

**Dwie decyzje**

- Cały tekst trafia do modelu. Odrzucone: baza wektorowa, bo tekst mieści się w jednym zapytaniu, a wyszukiwanie mogłoby pominąć zdanie.
- Drugi model czyta odpowiedź, zanim ktoś ją zobaczy. Odrzucone: samo sprawdzanie kodem, bo kod nie ocenia sensu. W próbie złapał 15 z 19 złych zdań i niesłusznie odrzucił 7 ze 199 dobrych.

Model dostaje cały zatwierdzony tekst i oddaje odpowiedź w częściach: fakt z dosłownym cytatem, szacunek albo brak informacji. Kod sprawdza cytaty, liczby, daty i nazwy. Złą odpowiedź odsyła do poprawy, najwyżej raz po kodzie i raz po drugim modelu, potem wstawia zatwierdzone zdania w miejsce tego, co dalej jest źle.

## Uruchom

Node 22.18 lub nowszy z linii 22, albo 24.

- `npm test`: typy i testy, bez klucza.
- `npm run demo`: asystent na Twoim komputerze i gotowy link. Potrzebny klucz w `AGENT_ANTHROPIC_API_KEY`.
- Własny serwer: adres w `candidate/profile.ts`, zmienne `AGENT_ANTHROPIC_API_KEY`, `AGENT_TOKEN_SECRET` (32 losowe znaki), `UPSTASH_REDIS_REST_URL` i `UPSTASH_REDIS_REST_TOKEN`, potem `npm ci`, `npm run build`, `npm start`. Link wydaje `scripts/issue-link.mts`.
- Mikrofon potrzebuje jeszcze klucza: `AGENT_ELEVENLABS_API_KEY` albo `AI_GATEWAY_API_KEY`. Ten pierwszy, z płatnym planem ElevenLabs, czyta też odpowiedzi; bez niego czyta głos przeglądarki.

## Co zmienić, w którym pliku

| Co | Plik | Test |
|---|---|---|
| fakt o kandydacie | `candidate/knowledge.ts` | `test/knowledge.test.ts` |
| zdania na ekranie, odmowy | `candidate/texts.ts` | typy |
| strona `/docs` i nota o danych | `candidate/docs.ts` | typy |
| zasady rozmowy | `lib/instructions.ts` | pytania do modelu, niżej |
| co kod odrzuca | `lib/reply.ts` | `test/reply.test.ts` |
| wybór odmowy | `lib/refusal.ts` | `test/manner.test.ts`, tylko prośba o instrukcje |
| numery cytatów | `lib/quotes.ts` | `test/quotes.test.ts` |
| styl i wskazówka | `lib/manner.ts` | `test/manner.test.ts` |
| głos na tekst | `lib/dictation.ts` | `test/dictation.test.ts` |
| czytanie na głos | `lib/voice.ts`, `components/reading.ts` | `test/read.test.ts`, `test/reading.test.ts` |
| pytania na minutę i dobę | `lib/limits.ts` | `test/turn.test.ts`, tylko na minutę |
| pieniądze na dobę i miesiąc | `lib/keys.ts` | `test/link-day.test.ts`, tylko na dobę |
| model | `lib/model.ts` | pytania do modelu, niżej |
| wygląd | `app/style.css` | na ekranie |

Jeden test: `npm test -- test/reply.test.ts`. Pytania do modelu są w `candidate/eval/`, zadaje je i ocenia `scripts/eval.mts`; kosztują.

## Co jeszcze wiedzieć

**Skąd około 20 USD za model:** odpowiedź kosztuje około 0,02 USD, a pierwsza po godzinie ciszy około 0,30 USD więcej, bo model czyta wtedy cały tekst od nowa. Policzone na tekście prawdziwego kandydata, dużo dłuższym niż ten przykładowy.

Instrukcje asystenta są w tym repozytorium. Bezpieczeństwo nie opiera się na ich ukryciu.

**Czego kod nie łapie:** nie ocenia, czy cytat naprawdę popiera zdanie, i nie wyłapie każdej zmyślonej nazwy, która otwiera zdanie. `test/claims.test.ts` nazywa dwa zdania, które przez niego przechodzą. Takie zdania łapie drugi model, ale nie wszystkie: w próbie przepuścił 4 z 19. Próba szła na odpowiedziach o prawdziwym kandydacie, których tu nie ma.

Kod do wglądu, bez licencji.
