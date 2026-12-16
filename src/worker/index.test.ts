import { describe, expect, it, vi } from "vitest";
import worker, { forwardOf } from "./index";

const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";

const beacon = (headers: Record<string, string>, cf: object = {}) => {
  const request = new Request("https://vidhilikhit.in/e", { method: "POST", headers, body: '{"v":"x"}' });
  Object.defineProperty(request, "cf", { value: cf });
  return request;
};

describe("the website's Worker at /e", () => {
  it("passes a beacon on with the user agent and the city, never the address", async () => {
    const sent = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", sent);
    const waits: Promise<unknown>[] = [];
    const response = await worker.fetch(
      beacon({ "user-agent": PHONE, "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "203.0.113.7" }, { city: "Pune", region: "Maharashtra", country: "IN", asOrganization: "Reliance Jio Infocomm Limited" }),
      { ASSETS: { fetch: async () => new Response("asset") }, EVENTS_URL: "https://backend.example/functions/v1/api/e" },
      { waitUntil: (promise) => waits.push(promise) },
    );
    await Promise.all(waits);
    expect(response.status).toBe(204);
    expect(sent).toHaveBeenCalledOnce();
    const [url, init] = sent.mock.calls[0]!;
    expect(url).toBe("https://backend.example/functions/v1/api/e");
    expect(init.body).toBe('{"v":"x"}');
    const headers = init.headers as Record<string, string>;
    expect(headers["user-agent"]).toBe(PHONE);
    expect(JSON.parse(decodeURIComponent(headers["x-vl-geo"]!))).toEqual({ city: "Pune", region: "Maharashtra", country: "IN" });
    expect(JSON.stringify(init)).not.toContain("203.0.113.7");
    vi.unstubAllGlobals();
  });

  it("drops robots and data centres, and leaves every other path to the static files", async () => {
    expect(forwardOf(beacon({ "user-agent": "Googlebot/2.1" }))).toBeNull();
    expect(forwardOf(beacon({ "user-agent": PHONE }, { asOrganization: "Amazon.com, Inc." }))).toBeNull();
    expect(forwardOf(beacon({ "user-agent": PHONE }, { asOrganization: "Bharti Airtel Ltd." }))).not.toBeNull();
    expect(forwardOf(beacon({ "user-agent": PHONE }, { asOrganization: "Cloudflare, Inc." }))).not.toBeNull(); // the 1.1.1.1 app

    const assets = vi.fn(async () => new Response("page"));
    const page = await worker.fetch(new Request("https://vidhilikhit.in/en/"), { ASSETS: { fetch: assets }, EVENTS_URL: "" }, { waitUntil: () => undefined });
    expect(await page.text()).toBe("page");
    const wrong = await worker.fetch(new Request("https://vidhilikhit.in/e"), { ASSETS: { fetch: assets }, EVENTS_URL: "" }, { waitUntil: () => undefined });
    expect(wrong.status).toBe(405);
  });
});
