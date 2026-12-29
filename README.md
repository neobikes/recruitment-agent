# Asystent rekrutacyjny

Odpowiada na pytania rekrutera o kandydata: na czacie, przez REST, MCP i A2A. Kandydatka w tym repozytorium, Ada Przykładowa, jest wymyślona.

Model dostaje cały zatwierdzony tekst i oddaje odpowiedź w częściach: fakt z dosłownym cytatem, szacunek albo brak informacji. Kod sprawdza cytaty, liczby, daty i nazwy. Złą odpowiedź odsyła raz do poprawy, potem zostawia tylko dobre części.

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
| zasady rozmowy | `lib/instructions.ts` | pytania do modelu, niżej |
| co kod odrzuca | `lib/reply.ts` | `test/reply.test.ts` |
| wybór odmowy | `lib/refusal.ts` | `test/manner.test.ts`, tylko prośba o instrukcje |
| numery cytatów | `lib/quotes.ts` | `test/quotes.test.ts` |
| styl i notatka | `lib/manner.ts` | `test/manner.test.ts` |
| głos na tekst | `lib/dictation.ts` | `test/dictation.test.ts` |
| czytanie na głos | `lib/voice.ts`, `components/reading.ts` | `test/read.test.ts`, `test/reading.test.ts` |
| pytania na minutę i dobę | `lib/limits.ts` | `test/turn.test.ts`, tylko na minutę |
| pieniądze na dobę i miesiąc | `lib/keys.ts` | `test/link-day.test.ts`, tylko na dobę |
| model | `lib/model.ts` | pytania do modelu, niżej |
| wygląd | `app/style.css` | na ekranie |

Jeden test: `npm test -- test/reply.test.ts`. Pytania do modelu są w `candidate/eval/`, zadaje je i ocenia `scripts/eval.mts`; kosztują.

## Jak to stoi

- **Model:** Claude Sonnet 5.5 przez API Anthropic.
- **Hosting:** Vercel, region Frankfurt; rozmowy do 30 dni w Upstash Redis.
- **Źródło wiedzy:** jeden plik, `candidate/knowledge.ts`, zdania zatwierdzone przez kandydata. Bez bazy wektorowej.
- **Zabezpieczenia:** podpisane tokeny z datą końca, odwołanie dostępu i pauza; 30 pytań na minutę, 100 na dobę i 1,50 USD na dobę na odbiorcę; pytanie jest dla modelu danymi, nie poleceniem.
- **Koszt miesięczny:** około 0,01 USD za pytanie, stop przy 45 USD za model; ElevenLabs liczy się osobno; hosting w opłacanym planie Vercel Pro.

Instrukcje asystenta są w tym repozytorium. Bezpieczeństwo nie opiera się na ich ukryciu.

**Czego kod nie łapie:** nie ocenia, czy cytat naprawdę popiera zdanie, i nie sprawdza nazwy, która otwiera zdanie. `test/claims.test.ts` nazywa dwa zdania, które przechodzą.

**Co dalej:** drugi model, który to oceni, i pytania z prawdziwych rozmów.

Kod do wglądu, bez licencji.
