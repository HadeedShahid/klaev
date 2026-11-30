import { describe, expect, test } from "vitest";

import { formatPKR, linePrice } from "./money";

describe("linePrice", () => {
  test("names the one price a line's jackets share, or the lowest when they differ", () => {
    expect(linePrice([14999, 14999])).toBe("PKR 14,999");
    expect(linePrice([18999])).toBe("PKR 18,999");
    expect(linePrice([16999, 14999])).toBe("from PKR 14,999");
  });
});

describe("formatPKR", () => {
  test("groups thousands and prefixes the currency", () => {
    expect(formatPKR(17999)).toBe("PKR 17,999");
    expect(formatPKR(2500)).toBe("PKR 2,500");
    expect(formatPKR(118999)).toBe("PKR 118,999");
  });

  test("formats zero", () => {
    expect(formatPKR(0)).toBe("PKR 0");
  });

  test("rejects non-integer amounts, since money is whole rupees", () => {
    expect(() => formatPKR(17999.5)).toThrow();
  });
});
