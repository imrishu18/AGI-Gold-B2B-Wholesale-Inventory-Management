import { createPaginationMeta, escapeRegExp, isLowStock, normalizePagination, normalizeSearch } from "../../utils/pagination";

describe("pagination and query normalization", () => {
  it("uses defaults and calculates skip", () => {
    expect(normalizePagination()).toEqual({ page: 1, limit: 20, skip: 0 });
  });

  it("uses custom values and calculates skip", () => {
    expect(normalizePagination({ page: 3, limit: 15 })).toEqual({ page: 3, limit: 15, skip: 30 });
  });

  it("falls back for invalid values and caps limit", () => {
    expect(normalizePagination({ page: 0, limit: -1 })).toEqual({ page: 1, limit: 20, skip: 0 });
    expect(normalizePagination({ page: 2, limit: 1000 })).toEqual({ page: 2, limit: 100, skip: 100 });
  });

  it("creates metadata including empty results", () => {
    expect(createPaginationMeta(1, 10, 21)).toEqual({ page: 1, limit: 10, total: 21, totalPages: 3 });
    expect(createPaginationMeta(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it("normalizes empty, null and trimmed searches", () => {
    expect(normalizeSearch("  bolts  ")).toBe("bolts");
    expect(normalizeSearch("   ")).toBeUndefined();
    expect(normalizeSearch(null)).toBeUndefined();
    expect(normalizeSearch()).toBeUndefined();
  });

  it("escapes regex metacharacters", () => {
    expect(escapeRegExp("a.*(b)[c]")).toBe("a\\.\\*\\(b\\)\\[c\\]");
  });

  it.each([[19, true], [20, false], [21, false], [-1, false]] as const)(
    "classifies quantity %i",
    (quantity, expected) => expect(isLowStock(quantity)).toBe(expected),
  );
});
