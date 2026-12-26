export interface Service {
  name: string;
  address: string;
  /** Where to get the key, or the program itself when it needs no key. */
  page: string;
}

/** Services that work through the address of an OpenAI-like server. */
export const SERVICES: Service[] = [
  {
    name: "Alibaba Qwen",
    address: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    page: "modelstudio.console.alibabacloud.com",
  },
  {
    name: "DeepSeek",
    address: "https://api.deepseek.com",
    page: "platform.deepseek.com/api_keys",
  },
  {
    name: "Groq",
    address: "https://api.groq.com/openai/v1",
    page: "console.groq.com/keys",
  },
  {
    name: "Mistral",
    address: "https://api.mistral.ai/v1",
    page: "console.mistral.ai/api-keys",
  },
  {
    name: "Moonshot Kimi",
    address: "https://api.moonshot.ai/v1",
    page: "platform.kimi.ai/console/api-keys",
  },
  { name: "xAI Grok", address: "https://api.x.ai/v1", page: "console.x.ai" },
  {
    name: "Z.AI GLM",
    address: "https://api.z.ai/api/paas/v4",
    page: "z.ai/manage-apikey/apikey-list",
  },
];

/** A program on this computer: the same kind of address, but without a key. */
export const LM_STUDIO: Service = {
  name: "LM Studio",
  address: "http://localhost:1234/v1",
  page: "lmstudio.ai/download",
};

export function serviceAt(address: string): Service | null {
  const plain = address.trim().replace(/\/+$/, "");
  return [...SERVICES, LM_STUDIO].find((service) => service.address === plain) ?? null;
}
