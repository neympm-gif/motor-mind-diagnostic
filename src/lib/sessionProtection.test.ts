import { describe, expect, it } from "vitest";
import { validSessionPin } from "./sessionProtection";

describe("PIN temporário de encerramento", () => {
  it("autoriza somente 1234", () => {
    expect(validSessionPin("1234")).toBe(true);
    for (const pin of ["", "123", "1235", "01234", "1234 "]) expect(validSessionPin(pin)).toBe(false);
  });
});