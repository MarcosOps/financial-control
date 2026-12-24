import { describe, expect, it } from "vitest";
import { formsCatalogService } from "./forms-catalog-service";

describe("forms catalog", () => {
  it("recognizes the configured payment sources", () => {
    expect(formsCatalogService.hasPaymentMethod("WS_VISA")).toBe(true);
    expect(formsCatalogService.hasPaymentMethod("UNKNOWN_CARD")).toBe(false);
  });
});
