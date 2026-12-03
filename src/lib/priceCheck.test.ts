/** Unit test "Murah atau Mahal?". Fixture DATA SINTETIS (TEST). */
import { describe, expect, it } from "vitest";
import { barPosition, priceCheck } from "./priceCheck";

const base = { roe: 15, sector: "Barang Konsumen Primer", subSector: "-", industry: "-", peRatio: 10 };
const vals = (median: number | null, values: number[]) =>
  ({ graham: null, peers: null, average: null, median, list: values.map((v, i) => ({ method: `M${i}`, detail: "-", value: v })) }) as never;

describe("priceCheck", () => {
  it("murah bila harga ≤ 90% nilai wajar", () => {
    const r = priceCheck({ ...base, price: 900 }, vals(1000, [950, 1000, 1050]));
    expect(r.status).toBe("murah");
    expect(r.cheapBelow).toBeCloseTo(900);
  });
  it("wajar di rentang 90%–110%", () => {
    expect(priceCheck({ ...base, price: 1100 }, vals(1000, [1000])).status).toBe("wajar");
    expect(priceCheck({ ...base, price: 901 }, vals(1000, [1000])).status).toBe("wajar");
  });
  it("mahal bila > 110%", () => {
    const r = priceCheck({ ...base, price: 1200 }, vals(1000, [1000, 1100]));
    expect(r.status).toBe("mahal");
    expect(r.sentence).toMatch(/di atas nilai wajar/);
  });
  it("menampilkan rentang antar metode & catatan bila metode berbeda jauh", () => {
    const r = priceCheck({ ...base, price: 1000 }, vals(1000, [500, 1000, 1500]));
    expect(r.low).toBe(500);
    expect(r.high).toBe(1500);
    expect(r.notes.some((n) => /berbeda jauh/.test(n))).toBe(true);
  });
  it("catatan ROE tinggi saat mahal", () => {
    const r = priceCheck({ ...base, roe: 25, price: 1300 }, vals(1000, [1000]));
    expect(r.notes.some((n) => /ROE tinggi/.test(n))).toBe(true);
  });
  it("tanpa nilai wajar → belum dapat dinilai", () => {
    const r = priceCheck({ ...base, peRatio: -3, price: 500 }, vals(null, []));
    expect(r.status).toBe("unavailable");
    expect(r.sentence).toMatch(/rugi/);
  });
  it("posisi bar dibatasi 2–98%", () => {
    expect(barPosition(100, 1000)).toBe(2);
    expect(barPosition(1000, 1000)).toBeCloseTo(50);
    expect(barPosition(5000, 1000)).toBe(98);
  });
});
