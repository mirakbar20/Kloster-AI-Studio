/** Money is in micro-dollars: 1,000,000 is one dollar. */
export interface Account {
  email: string;
  /** Whether this server gives models. Without them, the rest of the numbers are zeros. */
  models: boolean;
  plan: string;
  plan_until: string | null;
  credits: { free: number; paid: number; pack: number };
  payments: boolean;
  /** The limit that the person set for paid credits, what is spent of it, and whether to write. */
  limit: { month: number | null; spent: number; mail: boolean };
  subscription: {
    plan: string;
    status: string;
    ends: boolean;
    next_payment: string | null;
  } | null;
  month: { model: string; requests: number; cost: number }[];
}

export interface Offers {
  plans: { id: string; name: string; price: number; credits: number }[];
  pack: { price: number; credits: number };
}

/** The days are those of the person. Days and models without requests are left out. */
export interface Usage {
  today: string;
  days: 7 | 30 | 90;
  rows: { day: string; model: string; requests: number; cost: number }[];
}

export interface RequestRow {
  created_at: string;
  model: string;
  counting: boolean;
  cost: number;
  input_tokens: number | null;
  output_tokens: number | null;
}

export interface Money {
  payments: {
    created_at: string;
    item: string;
    amount: number;
    currency: string;
    status: "paid" | "refunded" | "disputed";
  }[];
  credits: {
    created_at: string;
    kind: string;
    plan: string | null;
    amount: number;
    left: number;
    expires_at: string | null;
    ended: boolean;
  }[];
}

export interface Device {
  name: string;
  kind: "app" | "web";
  system: string;
  browser: string;
  created_at: string;
  last_day: string;
  current: boolean;
}

/** Companies that can say who a person is, instead of a code from an email. */
export const WAYS = ["google", "github"] as const;
export type Way = (typeof WAYS)[number];

export interface Ways {
  ways: Way[];
  /** Whether a code from an email works too. */
  email: boolean;
}

export interface Profile {
  /** Empty when nobody gave one. */
  name: string;
  /** The picture itself as a `data:` address, so that this page loads nothing from elsewhere. */
  picture: string | null;
  since: string;
  ways: Way[];
}

/** The name of a refusal of the server, or `offline` when it did not answer. */
export class Refused extends Error {}

/** The part of the server that is made for this page. The browser keeps the session in a cookie. */
export function accountServer(address: string) {
  const ask = async (method: string, path: string, body?: object): Promise<unknown> => {
    let response: Response;

    try {
      response = await fetch(`${address}/v1/web${path}`, {
        method,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Refused("offline");
    }

    if (response.status === 204) {
      return null;
    }

    const answer = (await response.json().catch(() => null)) as {
      error?: { name?: string };
    } | null;

    if (!response.ok || !answer) {
      throw new Refused(answer?.error?.name ?? "other");
    }

    return answer;
  };

  const paymentPage = async (path: string, body: object): Promise<string> => {
    const { url } = (await ask("POST", path, body)) as { url: string };
    const { protocol, hostname } = new URL(url);

    if (protocol !== "https:" || !/(^|\.)dodopayments\.com$/.test(hostname)) {
      throw new Refused("payment_failed");
    }

    return url;
  };

  return {
    /** The ones that this server is set up for. Without an answer, a code still works. */
    ways: async (): Promise<Ways> => {
      try {
        const offered = (await ask("GET", "/sign-in/ways")) as { ways: string[]; email: boolean };
        return { ways: WAYS.filter((way) => offered.ways.includes(way)), email: offered.email };
      } catch {
        return { ways: [], email: true };
      }
    },
    /** The browser goes there and comes back to this page with the cookie. */
    signInPage: (way: Way, language: string) =>
      `${address}/v1/sign-in/with/${way}?language=${encodeURIComponent(language)}`,
    sendCode: (email: string, language: string) =>
      ask("POST", "/sign-in/code", { email, language }),
    signIn: (email: string, code: string) => ask("POST", "/sign-in", { email, code }),
    signOut: () => ask("POST", "/sign-out"),
    account: () => ask("GET", "/account") as Promise<Account>,
    offers: () => ask("GET", "/plans") as Promise<Offers>,
    usage: (days: Usage["days"]) =>
      ask("GET", `/usage?days=${days}&offset=${-new Date().getTimezoneOffset()}`) as Promise<Usage>,
    requests: (before?: string) =>
      ask("GET", `/requests${before ? `?before=${encodeURIComponent(before)}` : ""}`) as Promise<{
        rows: RequestRow[];
        more: boolean;
      }>,
    money: () => ask("GET", "/money") as Promise<Money>,
    profile: () => ask("GET", "/profile") as Promise<Profile>,
    saveName: (name: string) => ask("POST", "/profile", { name }),
    removePicture: () => ask("DELETE", "/profile/picture"),
    /** The page of Google or GitHub that adds it to this account and leads back here. */
    connectPage: async (way: Way, language: string): Promise<string> => {
      const { url } = (await ask("POST", `/ways/${way}`, { language })) as { url: string };

      if (!/^https?:$/.test(new URL(url).protocol)) {
        throw new Refused("other");
      }

      return url;
    },
    disconnect: (way: Way) => ask("DELETE", `/ways/${way}`),
    /** What the server keeps about the person. */
    data: () => ask("GET", "/data"),
    devices: () => ask("GET", "/devices") as Promise<{ devices: Device[] }>,
    /** Without a name, it signs out every device but this one. */
    signOutDevice: (name?: string) =>
      ask("DELETE", `/devices${name ? `/${encodeURIComponent(name)}` : ""}`),
    saveSettings: (limit: number | null, mail: boolean, language: string) =>
      ask("POST", "/settings", { month_limit: limit, mail, language }),
    remove: () => ask("DELETE", "/account"),
    checkout: (item: string, language: string) => paymentPage("/checkout", { item, language }),
    portal: (language: string) => paymentPage("/portal", { language }),
  };
}

export type AccountServer = ReturnType<typeof accountServer>;

/** Dodo Payments leads back here and adds how the payment ended. */
export function paymentResult(search: string): "paid" | "notPaid" | null {
  const status = new URLSearchParams(search).get("status");

  if (!status) {
    return null;
  }

  return ["succeeded", "active", "processing"].includes(status) ? "paid" : "notPaid";
}

/** How signing in with Google or GitHub went wrong, as a name of our own errors. */
export function signInProblem(search: string): string | null {
  const result = new URLSearchParams(search).get("sign_in");
  return result && ["cancelled", "failed", "unverified", "taken"].includes(result)
    ? `sign_in_${result}`
    : null;
}
