import { describe, expect, it } from "vitest";
import { auditLabel, isProductStep, productSteps } from "./products";

describe("product steps", () => {
  it("offers only what the product's status allows", () => {
    expect(productSteps("PUBLISHED")).toEqual(["unpublish", "archive"]);
    expect(productSteps("DRAFT")).toEqual(["publish", "archive"]);
    expect(productSteps("ARCHIVED")).toEqual(["restore"]);
  });

  it("refuses anything else a form may send: the step becomes part of the API path", () => {
    expect(isProductStep("unpublish")).toBe(true);
    for (const step of ["", "variants", "../users", "toString", "__proto__"]) expect(isProductStep(step)).toBe(false);
  });
});

describe("auditLabel", () => {
  it("names known actions and shows unknown ones as they are", () => {
    expect(auditLabel("APPROVE_PRODUCT")).toBe("Duyệt và đưa lên sàn");
    expect(auditLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });
});
