/** Money is in micro-dollars: 1,000,000 is one dollar. */
export interface Account {
  email: string;
  plan: string;
  plan_until: string | null;
  credits: { free: number; paid: number; pack: number };
  payments: boolean;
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
    sendCode: (email: string, language: string) =>
      ask("POST", "/sign-in/code", { email, language }),
    signIn: (email: string, code: string) => ask("POST", "/sign-in", { email, code }),
    signOut: () => ask("POST", "/sign-out"),
    account: () => ask("GET", "/account") as Promise<Account>,
    offers: () => ask("GET", "/plans") as Promise<Offers>,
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
