import { AgentCard, type AgentSkill } from "@a2a-js/sdk";
import { candidate } from "../../../candidate/index.ts";

// GET /.well-known/agent-card.json: what an A2A client reads first. Public: it holds no secret.

const { profile, texts } = candidate;

const skill: AgentSkill = {
  id: "ask_candidate",
  name: texts.mcp_tool.title,
  description: texts.a2a_skill,
  tags: ["candidate", "experience", "projects"],
  examples: [],
  // Empty: the modes and the token of the whole card hold.
  inputModes: [],
  outputModes: [],
  securityRequirements: [],
};

const card: AgentCard = {
  name: `${profile.slug}-recruitment-agent`,
  description: texts.openapi_description,
  supportedInterfaces: [
    { url: `${profile.siteUrl}/api/a2a`, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" },
  ],
  provider: undefined,
  version: "2.0.0",
  documentationUrl: `${profile.siteUrl}/docs?lang=en`,
  capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false, extensions: [] },
  securitySchemes: {
    bearer: {
      scheme: {
        $case: "httpAuthSecurityScheme",
        value: { scheme: "Bearer", description: "The token of a program.", bearerFormat: "" },
      },
    },
  },
  securityRequirements: [{ schemes: { bearer: { list: [] } } }],
  defaultInputModes: ["text/plain"],
  // Beside the text an answer carries the JSON of POST /api/chat.
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [skill],
  signatures: [],
};

export function GET(): Response {
  return Response.json(AgentCard.toJSON(card));
}
