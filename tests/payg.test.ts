/**
 * Step 8 (PAYG tax, super, net pay), worked out by hand from the ATO Schedule 1 coefficients in
 * server/payroll/tax-tables.ts (the Gross Pay Run Classic artifact, version 1796265854-168f).
 * Method: weekly earnings with the cents dropped; x = that + 99 cents; y = a × x − b to the nearest dollar;
 * fortnightly × 2, monthly × 13 ÷ 3 to the nearest dollar. No TFN: 47% (45% foreign) of the pay's own earnings,
 * cents ignored in the earnings and in the result (Schedule 1; Payroll addition 2026-12-04, the artifact goes through
 * weekly earnings). Super: OTE × 12% (11.5% before 1 July 2025), half up to the cent.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compute,
  defaultState,
  TAX_TABLES,
  payg,
  runTotals,
  taxScaleFor,
  upgradeState,
  type AppState,
  type Computation,
  type Employee,
  type PayFrequency,
  type Settings,
} from "../server/payroll/index.ts";

const settings = (pay: string, freq: PayFrequency = "weekly"): Settings => ({ ...defaultState().settings, pay, freq });

/** Only what payg reads from the gross pay computation. */
const gross = (amount: number, ote = amount, ppy = 52): Computation => ({ gross: amount, ote, all: [], ppy }) as unknown as Computation;

const sample = (id: string): Employee => defaultState().emps.find((e) => e.id === id)!;
const person = (over: Partial<Employee> = {}): Employee => ({ ...sample("E001"), ...over });

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("the sample run (fortnightly, paid Wed 2 Dec 2026, 1 July 2026 table)", () => {
  const s = defaultState().settings;
  const run = defaultState().emps.map((e) => {
    const c = compute(e, s);
    return { e, c, p: payg(e, c, s) };
  });
  const of = (id: string) => run.find((x) => x.e.id === id)!;

  it("Mia: Scale 2, taxable 3,093.30 (less meal 23 + vehicle 44), x = 1,546.99 → 313.3049 → $313 × 2 = $626", () => {
    const { c, p } = of("E001");
    assert.equal(c.gross, 3160.3);
    assert.equal(p.sc.num, 2);
    assert.equal(p.noWhAmt, 67); // overtime meal 1 x $23 + vehicle 50 km x $0.88
    assert.equal(p.taxable, 3093.3);
    assert.equal(p.wk, 1546); // 3,093.30 / 2 = 1,546.65, cents dropped
    assert.deepEqual([p.a, p.b], [3200, 1817319]); // row "less than $2,596": 0.3200, 181.7319
    assert.equal(p.y!.toFixed(4), "313.3049"); // 0.32 x 1,546.99 - 181.7319
    assert.equal(p.weekly, 313);
    assert.equal(p.tax, 626);
    assert.equal(p.net, 2534.3);
    assert.equal(p.sup, 344.74); // 2,872.80 x 12% = 344.736
  });

  it("Leo: Scale 2, x = 942.99 → 0.3227 × 942.99 − 185.1935 = 119.1094 → $119 × 2 = $238", () => {
    const { c, p } = of("E002");
    assert.equal(c.gross, 1885);
    assert.equal(p.sc.num, 2);
    assert.equal(p.wk, 942);
    assert.deepEqual([p.a, p.b], [3227, 1851935]);
    assert.equal(p.y!.toFixed(4), "119.1094");
    assert.equal(p.tax, 238);
    assert.equal(p.net, 1647);
    assert.equal(p.sup, 226.2); // 1,885 x 12%
  });

  it("Zara: no TFN, Scale 4 resident: 47% × $1,425 = 669.75 → $669 (the artifact's weekly route gave $668)", () => {
    const { p } = of("E003");
    assert.equal(p.sc.code, "4R");
    assert.equal(p.whole, 1425);
    assert.equal(p.tax, 669);
    assert.equal(p.net, 756);
    assert.equal(p.sup, 171); // 1,425 x 12%
  });

  it("Priya: TFN fails the check digit, so Scale 4: 47% × $2,108 = 990.76 → $990", () => {
    const { p } = of("E004");
    assert.equal(p.sc.num, 4);
    assert.equal(p.whole, 2108);
    assert.equal(p.tax, 990);
    assert.equal(p.net, 1118);
    assert.equal(p.sup, 252.96); // 2,108 x 12%
  });

  it("run totals: W1 $8,578.30, W2 $2,523.00, super $994.90, net $6,055.30", () => {
    assert.deepEqual(runTotals(run), { gross: 8578.3, w1: 8578.3, ote: 8290.8, tax: 2523, sup: 994.9, net: 6055.3 });
  });

  it("super is due 7 business days after Wed 2 Dec 2026: Fri 11 Dec 2026 (Payday Super)", () => {
    const { p } = of("E002");
    assert.equal(p.payday, true);
    assert.equal(ymd(p.superDue), "2026-12-11");
    assert.equal(p.superDue.getDay(), 5); // Friday
  });
});

describe("tax scale from the TFN declaration", () => {
  const scale = (over: Partial<Employee>) => taxScaleFor(person(over)).code;
  it("valid TFN, resident, threshold → 2; no threshold → 1", () => {
    assert.equal(scale({}), "2");
    assert.equal(scale({ tft: false }), "1");
  });
  it("foreign resident → 3, even when claiming the threshold", () => assert.equal(scale({ resident: false, tft: true }), "3"));
  it("threshold + full / half Medicare exemption → 5 / 6", () => {
    assert.equal(scale({ medicare: "full" }), "5");
    assert.equal(scale({ medicare: "half" }), "6");
  });
  it("a Medicare exemption without the threshold stays on Scale 1", () => assert.equal(scale({ tft: false, medicare: "full" }), "1"));
  it("no TFN or a bad one → 4, resident or foreign; the Medicare exemption isn't used", () => {
    assert.equal(scale({ tfn: "" }), "4R");
    assert.equal(scale({ tfn: "123456789", medicare: "full" }), "4R");
    assert.equal(scale({ tfn: "", resident: false }), "4F");
  });
});

describe("Schedule 1 on $1,000 a week (1 July 2026 table)", () => {
  const s = settings("2026-12-02");
  const weekTax = (over: Partial<Employee>) => payg(person(over), gross(1000), s);

  it("Scale 2: 0.3227 × 1,000.99 − 185.1935 = 137.8260 → $138", () => assert.equal(weekTax({}).tax, 138));
  it("Scale 1: 0.3200 × 1,000.99 − 71.6508 = 248.6660 → $249", () => assert.equal(weekTax({ tft: false }).tax, 249));
  it("Scale 3: 0.3000 × 1,000.99 − 0.3000 = 299.9970 → $300", () => assert.equal(weekTax({ resident: false }).tax, 300));
  it("Scale 5: 0.3027 × 1,000.99 − 185.1923 = 117.8074 → $118", () => assert.equal(weekTax({ medicare: "full" }).tax, 118));
  it("Scale 6: 0.3527 × 1,000.99 − 230.6135 = 122.4357 → $122", () => assert.equal(weekTax({ medicare: "half" }).tax, 122));
  it("Scale 4 foreign: 45% × $1,000 = $450", () => assert.equal(weekTax({ tfn: "", resident: false }).tax, 450));
  it("Scale 2 under $362 a week: no tax", () => {
    const p = payg(person(), gross(350), s);
    assert.equal(p.nil, true);
    assert.equal(p.tax, 0);
  });
});

describe("pay periods", () => {
  it("fortnightly $2,000 with no TFN (foreign): 45% × $2,000 = $900", () => {
    assert.equal(payg(person({ tfn: "", resident: false }), gross(2000, 2000, 26), settings("2026-12-02", "fortnightly")).tax, 900);
  });

  it("monthly $4,333.33 with no TFN: 47% × $4,333 = 2,036.51 → $2,036 (no 33c rule or weekly route; that gave $2,037)", () => {
    const p = payg(person({ tfn: "" }), gross(4333.33, 4333.33, 12), settings("2026-12-02", "monthly"));
    assert.equal(p.whole, 4333);
    assert.equal(p.tax, 2036);
    assert.equal(p.net, 2297.33);
  });

  it("monthly $4,333.33 ends in 33c, so 1 cent is added: 4,333.34 × 3 ÷ 13 = 1,000.00 → $138 a week × 13 ÷ 3 = $598", () => {
    const p = payg(person(), gross(4333.33, 4333.33, 12), settings("2026-12-02", "monthly"));
    assert.equal(p.adj33, true);
    assert.equal(p.wk, 1000); // without the extra cent: 999.999 → 999
    assert.equal(p.weekly, 138);
    assert.equal(p.tax, 598);
    assert.equal(p.convText, "$4,333.34 × 3 ÷ 13 = $1,000.00 a week → drop the cents (1 cent added: pay ends in 33c)");
  });

  it("monthly × 13 ÷ 3 rounds to the nearest dollar: $139 a week → 602.33 → $602; $140 → 606.67 → $607", () => {
    // Scale 2 weekly tax 139 and 140 come from weekly earnings 1,003 and 1,006 (0.3227 x 1,003.99 - 185.1935 = 138.79; x 1,006.99 = 139.76)
    const monthly = (wk: number) => payg(person(), gross(Math.ceil((wk * 13) / 3) + 1, 0, 12), settings("2026-12-02", "monthly"));
    const a = monthly(1003);
    const b = monthly(1006);
    assert.deepEqual([a.wk, a.weekly, a.tax], [1003, 139, 602]);
    assert.deepEqual([b.wk, b.weekly, b.tax], [1006, 140, 607]);
  });
});

describe("2024–26 table cells that follow the instruments (Payroll addition 2026-12-04)", () => {
  const t2024 = TAX_TABLES.find((t) => t.from === "2024-07-01")!;
  it("Scale 3 '3,653 and over' b = 474.0385; Scale 6 b = 106.4962 (< 865) and 222.1981 (< 1,053)", () => {
    assert.deepEqual(t2024.scales["3"][2], [null, 4500, 4740385]);
    assert.deepEqual(t2024.scales["6"][3], [865, 2190, 1064962]);
    assert.deepEqual(t2024.scales["6"][4], [1053, 3527, 2221981]);
  });
  it("Scale 6, $862 a week paid 1 Mar 2026: 0.2190 × 862.99 − 106.4962 = 82.4986 → $82 (the artifact's b gave $83)", () => {
    assert.equal(payg(person({ medicare: "half" }), gross(862), settings("2026-03-01")).tax, 82);
  });
  it("Scale 3, $3,669 a week paid 1 Mar 2026: 0.4500 × 3,669.99 − 474.0385 = 1,177.4570 → $1,177 (the artifact's b gave $1,178)", () => {
    assert.equal(payg(person({ resident: false }), gross(3669), settings("2026-03-01")).tax, 1177);
  });
});

describe("tables by payment date", () => {
  it("30 June 2026 uses the 2024 table ($143 on $1,000 a week, Scale 2); 1 July 2026 the new one ($138)", () => {
    assert.equal(payg(person(), gross(1000), settings("2026-06-30")).tax, 143); // 0.3227 x 1,000.99 - 180.0385 = 142.98
    assert.equal(payg(person(), gross(1000), settings("2026-07-01")).tax, 138);
  });

  it("before 1 July 2024 there is no table: no tax is worked out and net pay is the gross", () => {
    const p = payg(person(), gross(1000), settings("2024-06-30"));
    assert.equal(p.ok, false);
    assert.equal(p.tax, 0);
    assert.equal(p.net, 1000);
  });
});

describe("super", () => {
  it("11.5% before 1 July 2025, 12% from it", () => {
    assert.equal(payg(person(), gross(1000), settings("2025-06-30")).sup, 115);
    assert.equal(payg(person(), gross(1000), settings("2025-07-01")).sup, 120);
  });

  it("half a cent rounds up: $1,001.00 × 11.5% = 115.115 → $115.12", () => {
    assert.equal(payg(person(), gross(1001), settings("2025-06-30")).sup, 115.12);
  });

  it("only OTE gets super: gross $1,200 with $1,000 OTE → $120", () => {
    assert.equal(payg(person(), gross(1200, 1000), settings("2026-12-02")).sup, 120);
  });

  it("quarterly due date before Payday Super: paid 15 May 2026 → Tue 28 Jul 2026", () => {
    const p = payg(person(), gross(1000), settings("2026-05-15"));
    assert.equal(p.payday, false);
    assert.equal(ymd(p.superDue), "2026-07-28");
  });

  it("a 28th on a weekend moves to the Monday: Sun 28 Jul 2024 → 29 Jul; Sat 28 Jan 2023 → 30 Jan", () => {
    assert.equal(ymd(payg(person(), gross(1000), settings("2024-05-15")).superDue), "2024-07-29");
    assert.equal(ymd(payg(person(), gross(1000), settings("2022-11-15")).superDue), "2023-01-30");
  });
});

describe("saved documents", () => {
  it("upgradeState gives employees saved before step 8 no Medicare exemption, and keeps one that is set", () => {
    const doc = defaultState();
    const old = doc.emps[0] as Partial<Employee>;
    delete old.medicare;
    doc.emps[1].medicare = "half";
    const up = upgradeState(JSON.parse(JSON.stringify(doc)) as AppState);
    assert.equal(up.emps[0].medicare, "none");
    assert.equal(up.emps[1].medicare, "half");
    assert.equal(up.emps.length, doc.emps.length);
  });
});
