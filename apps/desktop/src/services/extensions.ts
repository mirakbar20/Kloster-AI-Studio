import { invokeDesktop } from "@/services/tauri";

export interface McpTool {
  name: string;
  description: string;
  inputSchema: unknown;
}

/** Values of secrets never come back from the host, only their names. */
export interface McpServer {
  id: string;
  name: string;
  /** Empty for a server with an address. */
  command: string;
  arguments: string[];
  /** Empty for a program. */
  url: string;
  secretNames: string[];
  enabled: boolean;
  tools: McpTool[];
  checkedAt: number | null;
}

export interface McpServerInput {
  id?: string;
  name: string;
  command: string;
  arguments: string[];
  url: string;
  /** A value of null keeps the saved one. */
  secrets: { name: string; value: string | null }[];
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  files: string[];
  updatedAt: number;
}

export interface SkillInput {
  id?: string;
  name: string;
  description: string;
  instructions: string;
}

export interface SkillImport {
  added: string[];
  replaced: string[];
  refused: string[];
  skippedFiles: number;
}

export async function listMcpServers(): Promise<McpServer[]> {
  return invokeDesktop<McpServer[]>("list_mcp_servers");
}

/** The system asks first when the server is a program that runs on this computer. */
export async function saveMcpServer(input: McpServerInput): Promise<McpServer> {
  return invokeDesktop<McpServer>("save_mcp_server", { input });
}

/** Connects to the server and reads its tools. */
export async function checkMcpServer(id: string): Promise<McpServer> {
  return invokeDesktop<McpServer>("check_mcp_server", { id });
}

export async function setMcpServerEnabled(id: string, enabled: boolean): Promise<void> {
  return invokeDesktop<void>("set_mcp_server_enabled", { id, enabled });
}

export async function removeMcpServer(id: string): Promise<void> {
  return invokeDesktop<void>("remove_mcp_server", { id });
}

export async function listSkills(): Promise<Skill[]> {
  return invokeDesktop<Skill[]>("list_skills");
}

export async function getSkillInstructions(id: string): Promise<string> {
  return invokeDesktop<string>("get_skill_instructions", { id });
}

export async function saveSkill(input: SkillInput): Promise<Skill> {
  return invokeDesktop<Skill>("save_skill", { input });
}

/** Opens the system's folder dialog. Null means that it was closed without a choice. */
export async function importSkills(): Promise<SkillImport | null> {
  return invokeDesktop<SkillImport | null>("import_skills");
}

export async function setSkillEnabled(id: string, enabled: boolean): Promise<void> {
  return invokeDesktop<void>("set_skill_enabled", { id, enabled });
}

export async function removeSkill(id: string): Promise<void> {
  return invokeDesktop<void>("remove_skill", { id });
}
