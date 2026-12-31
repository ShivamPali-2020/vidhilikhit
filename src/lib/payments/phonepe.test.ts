import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckoutOptions } from "./checkout";

/**
 * PhonePe's window, with a stand-in for its script that behaves like the real
 * one: each loaded copy remembers the pages it opened and refuses one twice.
 */
type Script = { src: string; async: boolean; onload: () => void; onerror: () => void; remove: () => void };

let scripts: Script[];
let loads: number;
let offline: boolean;
let shown: string[];
let close: (outcome: string) => void;

const runScript = () => {
  const seen: string[] = [];
  window.PhonePeCheckout = {
    transact: ({ tokenUrl, callback }) => {
      if (seen.includes(tokenUrl)) throw new Error("Token URL should be unique each time!");
      seen.push(tokenUrl);
      shown.push(tokenUrl);
      close = callback;
    },
    closePage: () => undefined,
  };
};

beforeEach(() => {
  vi.resetModules();
  scripts = [];
  loads = 0;
  offline = false;
  shown = [];
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    createElement: () => {
      const script: Script = {
        src: "",
        async: false,
        onload: () => undefined,
        onerror: () => undefined,
        remove: () => {
          scripts = scripts.filter((item) => item !== script);
        },
      };
      return script;
    },
    querySelectorAll: () => [...scripts],
    head: {
      append: (script: Script) => {
        scripts.push(script);
        loads += 1;
        queueMicrotask(() => {
          if (offline) return script.onerror();
          runScript();
          script.onload();
        });
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const options = (tokenUrl = "https://mercury.phonepe.com/transact/pgv3?token=one"): CheckoutOptions => ({
  session: { provider: "phonepe", orderId: "VL-1-abc", tokenUrl },
  amountPaise: 100,
  name: "Vidhilikhit",
  description: "",
  prefill: { name: "", email: "", contact: "" },
  timeoutSeconds: 600,
});
/** Opens the window and ends it with `outcome`. */
const openAnd = async (outcome: string, tokenUrl?: string) => {
  const { openPhonePe } = await import("./phonepe");
  const before = shown.length;
  const result = openPhonePe(options(tokenUrl));
  await vi.waitFor(() => expect(shown.length).toBe(before + 1));
  close(outcome);
  return result;
};

describe("PhonePe's payment window", () => {
  it("opens the same page again and again after the client closes it", async () => {
    for (let round = 0; round < 4; round += 1) expect(await openAnd("USER_CANCEL")).toEqual({ kind: "dismissed", failure: null });
    expect(await openAnd("CONCLUDED")).toEqual({ kind: "paid", result: { order_id: "VL-1-abc" } });
    expect(new Set(shown).size).toBe(1);
    expect(shown).toHaveLength(5);
    expect(scripts).toHaveLength(1);
  });

  it("loads the script once for different pages", async () => {
    await openAnd("USER_CANCEL");
    await openAnd("USER_CANCEL", "https://mercury.phonepe.com/transact/pgv3?token=two");
    expect(loads).toBe(1);
  });

  it("can try again after the script failed to load while reopening", async () => {
    await openAnd("USER_CANCEL");
    offline = true;
    const { openPhonePe } = await import("./phonepe");
    await expect(openPhonePe(options())).rejects.toThrow("checkout_unavailable");
    offline = false;
    expect(await openAnd("CONCLUDED")).toMatchObject({ kind: "paid" });
  });
});
