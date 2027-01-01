import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import { docs } from "../../candidate/docs.ts";
import { candidate } from "../../candidate/index.ts";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { CopyBlock } from "../../components/copy-block.tsx";
import { LanguageSwitch } from "../../components/language-switch.tsx";
import { NewTabLink } from "../../components/new-tab-link.tsx";
import { screenLanguage } from "../../components/screen-language.ts";
import { type AgentErrorCode, ERRORS } from "../../lib/errors.ts";
import { groundOf } from "../../lib/lines.ts";
import { checkReply, toAnswer } from "../../lib/reply.ts";
import { toAnswerPayload } from "../../lib/turn.ts";
import type { Answer, AnswerPayload, ChatRequest, Language, PerLanguage, Reply } from "../../lib/types.ts";
import { accessCommands, TOKEN_PLACE, uiText } from "../../lib/ui-text.ts";
import styles from "./docs.module.css";
import { A2A_URL, MCP_URL, pageTexts, type SectionId, SECTIONS } from "./texts.ts";

// The public instruction and the data notice. It holds no token. Each answer shown here is made by the code that makes the
// real ones, when the module loads: an example the code would refuse stops the build.

const { profile, texts } = candidate;
const { siteUrl, slug, email } = profile;

const CONVERSATION_ID = "c_…";

function payloadOf(answer: Answer): AnswerPayload {
  return toAnswerPayload({ ...answer, conversation_id: CONVERSATION_ID, ai_generated: true }, {});
}

/** The sentence of the door without the heading it begins with, as an answer's `missing` holds it. */
function gapOf(sentence: string, language: Language): string {
  const heading = `${uiText.missing_heading[language]}: `;
  if (!sentence.startsWith(heading)) throw new Error("the door's example does not name what is missing");
  const gap = sentence.slice(heading.length);
  return gap.charAt(0).toUpperCase() + gap.slice(1);
}

function exampleIn(language: Language): AnswerPayload {
  const { question, answer, missing } = texts.door_example[language];
  const ground = groundOf(candidate.fragments, docs.example.line);
  if (ground === undefined) throw new Error(`no line ${docs.example.line}`);
  const reply: Reply = {
    language,
    parts: [
      { type: "fact", grounds: [ground], text: answer, answers: [0] },
      { type: "gap", grounds: [], text: gapOf(missing, language), answers: [0] },
    ],
    asks: [{ words: question, kind: "plain", label: null }],
    isOther: false,
    notices: [],
    noData: null,
    questionBack: null,
    links: [],
  };
  const failures = checkReply(reply, { question, asked: language, candidate });
  if (failures.length > 0) throw new Error(`the checks refuse the example: ${JSON.stringify(failures)}`);
  return payloadOf(toAnswer(reply, { candidate, question, usedNotices: [] }));
}
const EXAMPLES: PerLanguage<AnswerPayload> = { pl: exampleIn("pl"), en: exampleIn("en") };

const REPEATED = { concise: true, mind: true } satisfies Pick<AnswerPayload, "concise" | "mind">;
const NEW_FIELDS: readonly (keyof AnswerPayload)[] = [
  "missing",
  "estimate",
  "links",
  "talk",
  "ai_generated",
  "suggestions",
  "concise",
  "mind",
];

const authorization = { Authorization: `Bearer ${TOKEN_PLACE}` };
const tokenVariable = `${slug.toUpperCase().replaceAll("-", "_")}_TOKEN`;

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function tokenCurl(codePlace: string): string {
  return `curl -X POST ${siteUrl}/api/token \\
  -H "Content-Type: application/json" \\
  -d '{"code":"${codePlace}"}'`;
}

const HEADER = `Authorization: ${authorization.Authorization}`;
const TOOLS_CURL = `curl -sS ${MCP_URL} \\
  -H "${HEADER}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

function a2aCurl(question: string): string {
  const message = { messageId: "1", role: "ROLE_USER", parts: [{ text: question }] };
  return `curl -sS ${A2A_URL} \\
  -H "${HEADER}" \\
  -H "Content-Type: application/json" \\
  -H "A2A-Version: 1.0" \\
  -d '${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message } })}'`;
}

/** `file` is where the client reads `config`; of Claude Code it is a command. */
const CLIENTS: readonly { name: string; file: string | null; config: string }[] = [
  { name: "Claude Code", file: null, config: accessCommands(profile, "").claudeCode },
  {
    name: "Codex",
    file: "~/.codex/config.toml",
    config: `[mcp_servers.${slug}]\nurl = "${MCP_URL}"\nbearer_token_env_var = "${tokenVariable}"`,
  },
  {
    name: "Cursor",
    file: "mcp.json",
    config: json({ mcpServers: { [slug]: { url: MCP_URL, headers: authorization } } }),
  },
  {
    name: "Antigravity",
    file: "mcp_config.json",
    config: json({ mcpServers: { [slug]: { serverUrl: MCP_URL, headers: authorization } } }),
  },
  {
    name: "Grok Build",
    file: "~/.grok/config.toml",
    config: `[mcp_servers.${slug}]\nurl = "${MCP_URL}"\nheaders = { "Authorization" = "${authorization.Authorization}" }`,
  },
];

const MARKS = /(\[[^\]]+\]\([^)]+\)|`[^`]+`)/;

/** A line of a text: `[label](url)` becomes a link, what stands between two ` is code, and the candidate's address a link too. */
function Line({ language, children }: { language: Language; children: string }): ReactNode {
  return children.split(MARKS).map((piece, index) => {
    const [, label, url] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece) ?? [];
    if (url?.startsWith("/")) {
      return (
        <a key={index} href={url}>
          {label}
        </a>
      );
    }
    if (url !== undefined) {
      return (
        <NewTabLink key={index} href={url} language={language}>
          {label}
        </NewTabLink>
      );
    }
    if (piece.startsWith("`")) return <code key={index}>{piece.slice(1, -1)}</code>;
    return piece.split(email).map((text, at) => (
      <Fragment key={`${index}-${at}`}>
        {at === 0 ? null : <a href={`mailto:${email}`}>{email}</a>}
        {text}
      </Fragment>
    ));
  });
}

interface InLanguage {
  language: Language;
}

function Lines({ language, lines }: InLanguage & { lines: readonly string[] }) {
  return (
    <ul>
      {lines.map((line) => (
        <li key={line}>
          <Line language={language}>{line}</Line>
        </li>
      ))}
    </ul>
  );
}

function Paragraph({ language, children }: InLanguage & { children: string }) {
  return (
    <p>
      <Line language={language}>{children}</Line>
    </p>
  );
}

function Code({ language, name, children }: InLanguage & { name: string; children: string }) {
  return <CopyBlock className={styles.code} language={language} name={name} text={children} />;
}

function Section({ id, language, children }: InLanguage & { id: SectionId; children: ReactNode }) {
  return (
    <section id={id} className={styles.section}>
      <h2>{pageTexts[language].headings[id]}</h2>
      {children}
    </section>
  );
}

function Contents({ language }: InLanguage) {
  const { contents, headings } = pageTexts[language];
  return (
    <nav className={styles.contents} aria-label={contents}>
      {SECTIONS.filter((id) => id !== "wyniki" || docs.results !== null).map((id) => (
        <a key={id} href={`#${id}`}>
          {headings[id]}
        </a>
      ))}
    </nav>
  );
}

function Results({ language }: InLanguage) {
  if (docs.results === null) return null;
  const { measured, faults } = docs.results;
  return (
    <Section id="wyniki" language={language}>
      {measured[language].map((line) => (
        <Paragraph key={line} language={language}>
          {line}
        </Paragraph>
      ))}
      <h3>{pageTexts[language].faults}</h3>
      <ol>
        {faults[language].map((fault) => (
          <li key={fault}>{fault}</li>
        ))}
      </ol>
    </Section>
  );
}

function Access({ language }: InLanguage) {
  const { access, access_by_code, code_place, access_states, access_header, headings } = pageTexts[language];
  return (
    <Section id="dostep" language={language}>
      <Lines language={language} lines={[...access, access_by_code]} />
      <Code language={language} name={headings.dostep}>{tokenCurl(code_place)}</Code>
      <Paragraph language={language}>{access_states}</Paragraph>
      <Paragraph language={language}>{access_header}</Paragraph>
    </Section>
  );
}

function Rest({ language }: InLanguage) {
  const page = pageTexts[language];
  const estimate = {
    estimate: { label: texts.estimate_label[language], text: docs.example.estimate[language] },
  } satisfies Pick<AnswerPayload, "estimate">;
  return (
    <Section id="rest" language={language}>
      <Paragraph language={language}>{page.rest}</Paragraph>
      <Code language={language} name={page.headings.rest}>
        {accessCommands(profile, texts.door_example[language].question).curl}
      </Code>
      <h3>{page.part_heading}</h3>
      <Paragraph language={language}>{page.part}</Paragraph>
      <Code language={language} name={page.part_heading}>{json(EXAMPLES[language])}</Code>
      <h3>{page.estimate_heading}</h3>
      <Paragraph language={language}>{page.estimate}</Paragraph>
      <Code language={language} name={page.estimate_heading}>{json(estimate)}</Code>
      <h3>{page.fields_heading}</h3>
      {texts.earlier_version === null ? null : (
        <Paragraph language={language}>
          {page.new_fields.replace("{fields}", NEW_FIELDS.map((field) => `\`${field}\``).join(", "))}
        </Paragraph>
      )}
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{page.field}</th>
            <th scope="col">{page.meaning}</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(page.fields).map(([field, meaning]) => (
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

function Manner({ language }: InLanguage) {
  const page = pageTexts[language];
  const inManner = {
    message: texts.door_example[language].question,
    concise: true,
    mind: page.manner_example,
  } satisfies ChatRequest;
  return (
    <Section id="styl" language={language}>
      <Paragraph language={language}>{page.manner}</Paragraph>
      <Lines language={language} lines={page.manner_fields} />
      <Paragraph language={language}>{page.manner_once}</Paragraph>
      <Code language={language} name={page.headings.styl}>{json(inManner)}</Code>
      <Paragraph language={language}>{page.manner_repeated}</Paragraph>
      <Code language={language} name={Object.keys(REPEATED).join(", ")}>{json(REPEATED)}</Code>
      <Paragraph language={language}>{page.manner_elsewhere}</Paragraph>
    </Section>
  );
}

function Mcp({ language }: InLanguage) {
  const { mcp, tools_heading, mcp_last } = pageTexts[language];
  return (
    <Section id="mcp" language={language}>
      <Paragraph language={language}>{mcp}</Paragraph>
      <h3>{tools_heading}</h3>
      <Code language={language} name={tools_heading}>{TOOLS_CURL}</Code>
      {CLIENTS.map(({ name, file, config }) => (
        <Fragment key={name}>
          <h3>
            {name}
            {file === null ? null : (
              <>
                , <code>{file}</code>
              </>
            )}
          </h3>
          <Code language={language} name={name}>
            {config}
          </Code>
        </Fragment>
      ))}
      <Paragraph language={language}>{mcp_last}</Paragraph>
    </Section>
  );
}

function A2a({ language }: InLanguage) {
  const { a2a, a2a_method, a2a_client, headings } = pageTexts[language];
  const { question } = texts.door_example[language];
  return (
    <Section id="a2a" language={language}>
      <Paragraph language={language}>{a2a}</Paragraph>
      <Paragraph language={language}>{a2a_method}</Paragraph>
      <Code language={language} name={headings.a2a}>{a2aCurl(question)}</Code>
      <h3>{a2a_client}</h3>
      <Code language={language} name={a2a_client}>
        {`a2a send -a ${siteUrl} --auth "${authorization.Authorization}" "${question}"`}
      </Code>
    </Section>
  );
}

function Errors({ language }: InLanguage) {
  const { errors, errors_of_protocol, status, error, error_meanings } = pageTexts[language];
  return (
    <Section id="bledy" language={language}>
      <Paragraph language={language}>{errors}</Paragraph>
      <Paragraph language={language}>{errors_of_protocol}</Paragraph>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{status}</th>
            <th scope="col">{error}</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(ERRORS) as AgentErrorCode[]).map((code) => (
            <tr key={code}>
              <td>{ERRORS[code].status}</td>
              <td>
                <code>{code}</code>
                <br />
                {error_meanings[code]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function DataNotice({ language }: InLanguage) {
  const { binding, headings } = pageTexts[language];
  return (
    <>
      <Section id="dane" language={language}>
        {binding === null ? null : <p>{binding}</p>}
        <Lines language={language} lines={docs.notice[language]} />
      </Section>
      <section id="sprzeciw" className={styles.objection}>
        <h2>{headings.sprzeciw}</h2>
        <Paragraph language={language}>{docs.objection[language]}</Paragraph>
      </section>
    </>
  );
}

/** What the visitor chose, then what the address asks for: a program and its author come with no choice. */
async function languageFor(searchParams: PageProps<"/docs">["searchParams"]): Promise<Language> {
  return screenLanguage((await searchParams).lang);
}

export async function generateMetadata({ searchParams }: PageProps<"/docs">): Promise<Metadata> {
  return { title: docs.title[await languageFor(searchParams)] };
}

export default async function DocsPage({ searchParams }: PageProps<"/docs">) {
  const language = await languageFor(searchParams);
  return (
    <main className={styles.page} lang={language}>
      <header className="view-top">
        <ArrowLink to="back" href="/">
          {uiText.back_to_chat[language]}
        </ArrowLink>
        <LanguageSwitch language={language} />
      </header>
      <h1>{docs.title[language]}</h1>
      <p className={styles.lead}>{docs.lead[language]}</p>
      <Contents language={language} />
      <Results language={language} />
      <Section id="dzialanie" language={language}>
        <Lines language={language} lines={docs.facts[language]} />
      </Section>
      <Access language={language} />
      <Rest language={language} />
      <Manner language={language} />
      <Mcp language={language} />
      <A2a language={language} />
      <Section id="limity" language={language}>
        <Lines language={language} lines={pageTexts[language].limits} />
      </Section>
      <Errors language={language} />
      <DataNotice language={language} />
    </main>
  );
}
