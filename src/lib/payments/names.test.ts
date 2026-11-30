import { describe, expect, it } from "vitest";
import { gatewayName, isGatewayId, trustGateway } from "./names";

describe("gateway names on the website", () => {
  it("names only PhonePe to clients; other gateways keep the generic words", () => {
    expect(trustGateway("phonepe")).toBe("phonepe");
    expect(trustGateway("cashfree")).toBeNull();
    expect(trustGateway("razorpay")).toBeNull();
    expect(trustGateway(null)).toBeNull();
  });

  it("knows each gateway's own name", () => {
    expect(gatewayName("phonepe")).toBe("PhonePe");
    expect(gatewayName("paypal")).toBe("paypal");
    expect(isGatewayId("cashfree")).toBe(true);
    expect(isGatewayId("paypal")).toBe(false);
  });
});
