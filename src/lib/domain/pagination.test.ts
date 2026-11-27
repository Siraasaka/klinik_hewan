import { describe, expect, it } from "vitest";
import { pageWindow, parsePage } from "./pagination";

describe("parsePage", () => {
  it("menjaga halaman tetap di rentang yang ada", () => {
    expect(parsePage(undefined, 5)).toBe(1);
    expect(parsePage("0", 5)).toBe(1);
    expect(parsePage("-2", 5)).toBe(1);
    expect(parsePage("abc", 5)).toBe(1);
    expect(parsePage("3", 5)).toBe(3);
    expect(parsePage("99", 5)).toBe(5);
    expect(parsePage("2", 0)).toBe(1);
  });
});

describe("pageWindow", () => {
  it("menampilkan semua halaman bila sedikit", () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 1)).toEqual([1]);
  });

  it("menambahkan elipsis saat halaman jauh", () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, "ellipsis", 20]);
    expect(pageWindow(10, 20)).toEqual([1, "ellipsis", 9, 10, 11, "ellipsis", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "ellipsis", 19, 20]);
  });
});
