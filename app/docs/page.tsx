import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import { candidate } from "../../candidate/index.ts";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { NewTabLink } from "../../components/new-tab-link.tsx";
import { type AgentErrorCode, ERRORS } from "../../lib/errors.ts";
import { LINK_DAY_CAP_MICRO_USD } from "../../lib/keys.ts";
import { CONVERSATION_MAX_TURNS, DAY_LIMIT, MESSAGE_MAX_CHARS, MIND_MAX_CHARS, MINUTE_LIMIT } from "../../lib/limits.ts";
import { checkReply, toAnswer } from "../../lib/reply.ts";
import { toAnswerPayload } from "../../lib/turn.ts";
import type { Answer, AnswerPayload, ChatRequest, Reply } from "../../lib/types.ts";
import { accessCommands, TOKEN_PLACE, uiText } from "../../lib/ui-text.ts";
import styles from "./docs.module.css";

// The public instruction and the data notice, in Polish. It holds no token. Each answer shown here is made by the code
// that makes the real ones, when the module loads: an example the code would refuse stops the build.

const { profile, texts } = candidate;
const { siteUrl, slug, email } = profile;

export const metadata: Metadata = { title: texts.docs_title };

const CONVERSATION_ID = "c_…";

function payloadOf(answer: Answer): AnswerPayload {
  return toAnswerPayload({ ...answer, conversation_id: CONVERSATION_ID, ai_generated: true }, {});
}

/** The sentence of the door without the heading it begins with, as an answer's `missing` holds it. */
function gapOf(sentence: string): string {
  const heading = `${uiText.missing_heading.pl}: `;
  if (!sentence.startsWith(heading)) throw new Error("the door's example does not name what is missing");
  const gap = sentence.slice(heading.length);
  return gap.charAt(0).toUpperCase() + gap.slice(1);
}

const example = texts.door_example.pl;
const reply: Reply = {
  language: "pl",
  parts: [
    { type: "fact", quotes: [texts.docs_example.source], text: example.answer },
    { type: "gap", quotes: [], text: gapOf(example.missing) },
  ],
  notices: [],
  links: [],
};
const failures = checkReply(reply, { question: example.question, asked: "pl", candidate });
if (failures.length > 0) throw new Error(`the checks refuse the example: ${JSON.stringify(failures)}`);
const answered = payloadOf(toAnswer(reply, { candidate, question: example.question, usedNotices: [] }));
const estimate = {
  estimate: { label: texts.estimate_label.pl, text: texts.docs_example.estimate },
} satisfies Pick<AnswerPayload, "estimate">;

const inManner = {
  message: example.question,
  concise: true,
  mind: "jestem CTO, mów technicznie",
} satisfies ChatRequest;
const repeated = { concise: true, mind: true } satisfies Pick<AnswerPayload, "concise" | "mind">;

const commands = accessCommands(profile, example.question);
const mcpUrl = `${siteUrl}/api/mcp`;
const authorization = { Authorization: `Bearer ${TOKEN_PLACE}` };
const tokenVariable = `${slug.toUpperCase().replaceAll("-", "_")}_TOKEN`;

const TOKEN_CURL = `curl -X POST ${siteUrl}/api/token \\
  -H "Content-Type: application/json" \\
  -d '{"code":"<to, co stoi po # w linku do czatu>"}'`;

const TOOLS_CURL = `curl -sS ${mcpUrl} \\
  -H "${commands.header}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

const cardPath = "/.well-known/agent-card.json";
const a2aUrl = `${siteUrl}/api/a2a`;
const a2aMessage = { messageId: "1", role: "ROLE_USER", parts: [{ text: example.question }] };

const A2A_CURL = `curl -sS ${a2aUrl} \\
  -H "${commands.header}" \\
  -H "Content-Type: application/json" \\
  -H "A2A-Version: 1.0" \\
  -d '${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message: a2aMessage } })}'`;

const A2A_CLIENT = `a2a send -a ${siteUrl} --auth "${authorization.Authorization}" "${example.question}"`;

const CLIENTS: readonly { name: string; config: string }[] = [
  { name: "Claude Code", config: commands.claudeCode },
  {
    name: "Codex",
    config: `# ~/.codex/config.toml\n[mcp_servers.${slug}]\nurl = "${mcpUrl}"\nbearer_token_env_var = "${tokenVariable}"`,
  },
  {
    name: "Cursor",
    config: `// mcp.json\n${json({ mcpServers: { [slug]: { url: mcpUrl, headers: authorization } } })}`,
  },
  {
    name: "Antigravity",
    config: `// mcp_config.json\n${json({ mcpServers: { [slug]: { serverUrl: mcpUrl, headers: authorization } } })}`,
  },
  {
    name: "Grok Build",
    config: `# ~/.grok/config.toml\n[mcp_servers.${slug}]\nurl = "${mcpUrl}"\nheaders = { "Authorization" = "${authorization.Authorization}" }`,
  },
];

const FIELDS: Record<keyof AnswerPayload, string> = {
  status:
    "answered: choć jedna część pytania ma odpowiedź albo to, o co pytano, jest w links; unknown: tekst nie odpowiada na żadną; declined: samo stałe zdanie, które niczego z pytania nie daje, na przykład powitanie, odmowa albo temat na rozmowę z kandydatem.",
  text: "Cała odpowiedź zwykłym tekstem.",
  sources: "Dosłowne cytaty z zatwierdzonego tekstu, na których stoi odpowiedź: numer części, jej tytuł i cytat.",
  conversation_id: "Wyślij je z następną wiadomością, żeby kontynuować rozmowę.",
  language: "Język odpowiedzi: pl albo en.",
  missing: "Części pytania, na które tekst nie odpowiada. Pusta lista, gdy takich nie ma.",
  estimate: "Szacunek asystenta z podpisem, czyj jest, albo null. Pokazuj go razem z podpisem label.",
  links: "Strony, które należą do odpowiedzi: label i url.",
  ai_generated: "Zawsze true: odpowiedź napisał program AI.",
  concise: "Tylko gdy było w wiadomości: ta sama wartość.",
  mind: "Tylko gdy było w wiadomości: true, gdy asystent dostał notatkę, false, gdy była pusta.",
};
const NEW_FIELDS: readonly (keyof AnswerPayload)[] = [
  "missing",
  "estimate",
  "links",
  "ai_generated",
  "concise",
  "mind",
];

const linkDayCap = `${(LINK_DAY_CAP_MICRO_USD / 1_000_000).toLocaleString("pl-PL", { minimumFractionDigits: 2 })} USD`;

const MEANINGS: Record<AgentErrorCode, string> = {
  invalid_request: "Treść żądania nie jest poprawnym JSON-em, brakuje w niej wymaganego pola albo pole ma zły typ.",
  missing_credential: "Brak nagłówka Authorization.",
  invalid_credential: "Token jest niepoprawny.",
  expired_credential: "Token wygasł.",
  revoked_credential: "Dostęp został odwołany.",
  origin_not_allowed: "Żądanie wysłała przeglądarka z obcej strony.",
  conversation_not_found: "Nie ma takiej rozmowy albo nie należy do tego tokenu.",
  conversation_busy: "Trwa odpowiedź na poprzednie pytanie tej rozmowy.",
  message_too_long: `Wiadomość ma więcej niż ${MESSAGE_MAX_CHARS} znaków.`,
  mind_too_long: `Notatka w mind ma więcej niż ${MIND_MAX_CHARS} znaków.`,
  conversation_limit: `Rozmowa ma już ${CONVERSATION_MAX_TURNS} pytań; zacznij nową, bez conversation_id.`,
  rate_limited: `Więcej niż ${MINUTE_LIMIT} pytań w minutę; poczekaj retry_after sekund.`,
  quota_exhausted: `Wyczerpany dzienny limit linku: ${DAY_LIMIT} pytań albo ${linkDayCap} na model; wraca za retry_after sekund.`,
  upstream_error: "Model nie dał odpowiedzi; spróbuj ponownie.",
  agent_paused: "Asystent jest wstrzymany albo wyczerpał miesięczny budżet.",
  service_unavailable: "Usługa jest chwilowo niedostępna.",
};

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function Code({ children }: { children: string }) {
  return (
    <pre className={styles.code}>
      <code>{children}</code>
    </pre>
  );
}

/** A line of the facts or of the notice: `[label](url)` becomes a link, and so does the candidate's address. */
function Line({ children }: { children: string }): ReactNode {
  return children.split(/(\[[^\]]+\]\([^)]+\))/).map((piece, index) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece);
    if (link !== null) {
      return (
        <NewTabLink key={index} href={link[2]} language="pl">
          {link[1]}
        </NewTabLink>
      );
    }
    return piece.split(email).map((text, at) => (
      <Fragment key={`${index}-${at}`}>
        {at === 0 ? null : <a href={`mailto:${email}`}>{email}</a>}
        {text}
      </Fragment>
    ));
  });
}

/** The sections by their ids, in their order: `#dane` is the address other pages link to. */
const HEADINGS = {
  dzialanie: "Jak działa i ile kosztuje",
  dostep: "Dostęp",
  rest: "REST",
  styl: "concise i mind",
  mcp: "MCP",
  a2a: "A2A",
  limity: "Limity",
  bledy: "Błędy",
  dane: "Informacja o danych",
  sprzeciw: "Prawo sprzeciwu",
} as const;

function Section({ id, children }: { id: keyof typeof HEADINGS; children: ReactNode }) {
  return (
    <section id={id} className={styles.section}>
      <h2>{HEADINGS[id]}</h2>
      {children}
    </section>
  );
}

function Contents() {
  return (
    <nav className={styles.contents} aria-label="Spis treści">
      {Object.entries(HEADINGS).map(([id, heading]) => (
        <a key={id} href={`#${id}`}>
          {heading}
        </a>
      ))}
    </nav>
  );
}

function Facts() {
  return (
    <Section id="dzialanie">
      <ul>
        {texts.docs_facts.map((line) => (
          <li key={line}>
            <Line>{line}</Line>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Access() {
  return (
    <Section id="dostep">
      <ul>
        <li>
          Czat w przeglądarce: otwórz link z maila albo wklej token na <a href="/">{siteUrl}</a>.
        </li>
        <li>
          Token dla programu: po wejściu z linku pokaże go strona <a href="/agent">{uiText.for_agent.pl}</a>.
        </li>
        <li>Program, który ma sam link, dostanie token bez przeglądarki:</li>
      </ul>
      <Code>{TOKEN_CURL}</Code>
      <p>
        Odpowiedź ma <code>state</code>: <code>revealed</code> z tokenem w <code>agent_token</code>, <code>used_up</code>{" "}
        albo <code>expired</code>. Każde wydanie tokenu zużywa jedno z pokazań linku, a <code>remaining</code> mówi, ile
        ich zostało.
      </p>
      <p>
        Token wysyłasz w nagłówku <code>{commands.header}</code>. Na tej stronie nie ma żadnego tokenu.
      </p>
    </Section>
  );
}

function Rest() {
  return (
    <Section id="rest">
      <p>
        <code>POST {siteUrl}/api/chat</code>, pełny opis: <a href="/openapi.json">/openapi.json</a>.
      </p>
      <Code>{commands.curl}</Code>
      <h3>Odpowiedź na część pytania</h3>
      <p>
        Część, na którą zatwierdzony tekst nie odpowiada, stoi osobno w <code>missing</code>.
      </p>
      <Code>{json(answered)}</Code>
      <h3>Szacunek</h3>
      <p>
        Zapytany o pracę, asystent może oszacować. Szacunek stoi w tej samej odpowiedzi, w osobnym polu i z podpisem, a
        cytaty, na których się opiera, są w <code>sources</code>.
      </p>
      <Code>{json(estimate)}</Code>
      <h3>Pola odpowiedzi</h3>
      {texts.earlier_version === null ? null : (
        <p>
          Nowe względem poprzedniej wersji:{" "}
          {NEW_FIELDS.map((field, index) => (
            <Fragment key={field}>
              {index === 0 ? null : ", "}
              <code>{field}</code>
            </Fragment>
          ))}
          . Pozostałe nazywają się tak samo jak w niej.
        </p>
      )}
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Pole</th>
            <th scope="col">Znaczenie</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(FIELDS).map(([field, meaning]) => (
            <tr key={field}>
              <th scope="row">
                <code>{field}</code>
              </th>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function StyleAndMind() {
  return (
    <Section id="styl">
      <p>
        Dwa pola wiadomości, oba opcjonalne. Zmieniają formę odpowiedzi. Każdy fakt dalej ma cytat z zatwierdzonego
        tekstu, a kod sprawdza go tak samo.
      </p>
      <ul>
        <li>
          <code>concise</code>, na ekranie „Zwięźle”: <code>true</code> daje krótszą odpowiedź;
        </li>
        <li>
          <code>mind</code>, na ekranie „Na uwadze”: notatka, co asystent ma mieć na uwadze, do {MIND_MAX_CHARS} znaków.
          Zmienia język, nacisk i szczegółowość.
        </li>
      </ul>
      <p>Działają na tę jedną odpowiedź, więc wysyłaj je z każdą wiadomością, której mają dotyczyć.</p>
      <Code>{json(inManner)}</Code>
      <p>
        Odpowiedź powtarza każde z nich, które było w wiadomości, a z notatki mówi tylko, czy asystent ją dostał. Bez
        nich ma te same pola co zawsze.
      </p>
      <Code>{json(repeated)}</Code>
      <p>
        W MCP to argumenty narzędzia, a w A2A pola w <code>metadata</code> wiadomości.
      </p>
    </Section>
  );
}

function Mcp() {
  return (
    <Section id="mcp">
      <p>
        Adres: <code>{mcpUrl}</code> (Streamable HTTP, bez OAuth, token w nagłówku Authorization). Narzędzie{" "}
        <code>ask_candidate</code> bierze <code>question</code>, a opcjonalnie <code>conversation_id</code>,{" "}
        <code>concise</code> i <code>mind</code>, i oddaje ten sam JSON co REST.
      </p>
      <h3>Lista narzędzi</h3>
      <Code>{TOOLS_CURL}</Code>
      {CLIENTS.map(({ name, config }) => (
        <Fragment key={name}>
          <h3>{name}</h3>
          <Code>{config}</Code>
        </Fragment>
      ))}
      <p>
        Konektory ChatGPT nie wysyłają nagłówka Authorization, więc dla nich zostaje czat w przeglądarce albo wywołanie
        REST ze skryptu.
      </p>
    </Section>
  );
}

function A2a() {
  return (
    <Section id="a2a">
      <p>
        Karta agenta: <a href={cardPath}>{cardPath}</a>. Adres: <code>{a2aUrl}</code> (JSON-RPC, protokół 1.0, bez
        strumienia, token w nagłówku Authorization).
      </p>
      <p>
        Metoda <code>SendMessage</code> oddaje jedną wiadomość: tekst odpowiedzi i ten sam JSON co REST. Jej{" "}
        <code>contextId</code> wyślij z następną wiadomością, żeby kontynuować rozmowę, a w pierwszej go pomiń.{" "}
        <code>concise</code> i <code>mind</code> dodajesz tak: <code>{'"metadata": {"concise": true, "mind": "…"}'}</code>.
      </p>
      <Code>{A2A_CURL}</Code>
      <h3>Klient a2a</h3>
      <Code>{A2A_CLIENT}</Code>
    </Section>
  );
}

function Limits() {
  return (
    <Section id="limity">
      <ul>
        <li>
          {MINUTE_LIMIT} pytań na minutę i {DAY_LIMIT} na dobę na token.
        </li>
        <li>{MESSAGE_MAX_CHARS} znaków w wiadomości.</li>
        <li>{CONVERSATION_MAX_TURNS} pytań w jednej rozmowie.</li>
        <li>
          {linkDayCap} dziennie na model dla jednego linku: po ich wyczerpaniu asystent odpowiada{" "}
          <code>quota_exhausted</code> do północy w Warszawie, tak samo jak po {DAY_LIMIT} pytaniach.
        </li>
        <li>
          Miesięczny budżet na model: po jego wyczerpaniu asystent odpowiada <code>agent_paused</code>.
        </li>
      </ul>
    </Section>
  );
}

function Errors() {
  return (
    <Section id="bledy">
      <p>
        Błąd to JSON z polami <code>code</code> i <code>message</code>, a przy limicie pytań także{" "}
        <code>retry_after</code>, w sekundach. Narzędzie MCP oddaje ten sam JSON jako wynik z <code>isError</code>, a
        A2A w <code>error.data</code>.
      </p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Status</th>
            <th scope="col">Kod i znaczenie</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(ERRORS) as AgentErrorCode[]).map((code) => (
            <tr key={code}>
              <td>{ERRORS[code].status}</td>
              <td>
                <code>{code}</code>
                <br />
                {MEANINGS[code]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function DataNotice() {
  return (
    <>
      <Section id="dane">
        <ul>
          {texts.data_notice.map((line) => (
            <li key={line}>
              <Line>{line}</Line>
            </li>
          ))}
        </ul>
      </Section>
      <section id="sprzeciw" className={styles.objection}>
        <h2>{HEADINGS.sprzeciw}</h2>
        <p>
          <Line>{texts.objection}</Line>
        </p>
      </section>
    </>
  );
}

export default function DocsPage() {
  return (
    <main className={styles.page} lang="pl">
      <ArrowLink to="back" href="/">
        {uiText.back_to_chat.pl}
      </ArrowLink>
      <h1>{texts.docs_title}</h1>
      <p className={styles.lead}>{texts.docs_lead}</p>
      <Contents />
      <Facts />
      <Access />
      <Rest />
      <StyleAndMind />
      <Mcp />
      <A2a />
      <Limits />
      <Errors />
      <DataNotice />
    </main>
  );
}
