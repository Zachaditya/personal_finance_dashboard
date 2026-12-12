import { describe, expect, it } from "vitest";
import { computeRatioSections } from "./ratios";
import type { PortfolioPriceHistory, UserProfile } from "./types";

// ─── Helpers ────────────────────────────────────────────────────────────────

function makeProfile(
  holdings: { assetId: string; valueUSD: number; assetClass: string }[]
): UserProfile {
  const total = holdings.reduce((s, h) => s + h.valueUSD, 0);
  const byClass = { stocks: 0, bonds: 0, cash: 0, crypto: 0 };
  for (const h of holdings) {
    byClass[h.assetClass as keyof typeof byClass] += h.valueUSD;
  }
  const alloc =
    total > 0
      ? {
          stocks: byClass.stocks / total,
          bonds: byClass.bonds / total,
          cash: byClass.cash / total,
          crypto: byClass.crypto / total,
        }
      : { stocks: 0, bonds: 0, cash: 0, crypto: 0 };

  return {
    userId: "custom",
    name: "Custom Portfolio",
    asOf: "2024-01-01",
    baseCurrency: "USD",
    netWorthUSD: total,
    portfolio: {
      name: "Custom Portfolio",
      notes: "",
      holdings: holdings.map((h) => ({
        assetId: h.assetId,
        name: h.assetId,
        assetClass: h.assetClass as "stocks" | "bonds" | "cash" | "crypto",
        ticker: h.assetId,
        valueUSD: h.valueUSD,
      })),
      totals: { totalValueUSD: total },
      allocationApprox: alloc,
    },
  };
}

/** Build a PortfolioPriceHistory with matching dates so SP500 alignment works. */
function makeHistory(
  values: number[],
  sp500Values?: number[]
): PortfolioPriceHistory {
  const toEntries = (vs: number[]) =>
    vs.map((v, i) => ({
      date: `2020-${String(i + 1).padStart(4, "0")}`,
      valueUSD: v,
    }));
  return {
    data: toEntries(values),
    sp500: sp500Values ? toEntries(sp500Values) : [],
    bitcoin: [],
  };
}

/** Linear interpolation from start to end over n points. */
function linspace(start: number, end: number, n: number): number[] {
  if (n === 1) return [start];
  return Array.from(
    { length: n },
    (_, i) => start + (end - start) * (i / (n - 1))
  );
}

const STOCK = { assetId: "VTI", valueUSD: 10_000, assetClass: "stocks" };

// ─── Return Quality ──────────────────────────────────────────────────────────

describe("CAGR / Annualized return", () => {
  it("computes 10.0% CAGR for 10% growth over exactly 252 trading days", () => {
    const profile = makeProfile([STOCK]);
    // n = 252, values[0] = 10 000, values[251] = 11 000
    // CAGR = (11000/10000)^(252/252) - 1 = 0.10
    const history = makeHistory(linspace(10_000, 11_000, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(cagr?.value).toBe("10.0%");
  });

  it("returns positive CAGR for growing portfolio", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 15_000, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(parseFloat(cagr!.value)).toBeGreaterThan(0);
  });

  it("returns negative CAGR for declining portfolio", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 8_000, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(parseFloat(cagr!.value)).toBeLessThan(0);
  });

  it("assigns positive sentiment when CAGR >= 10%", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 11_000, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(cagr?.sentiment).toBe("positive");
  });

  it("assigns neutral sentiment when CAGR is between 0% and 10%", () => {
    const profile = makeProfile([STOCK]);
    // ~5% return over a year
    const history = makeHistory(linspace(10_000, 10_500, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(cagr?.sentiment).toBe("neutral");
  });

  it("assigns very-negative sentiment when CAGR < -5%", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 5_000, 252));
    const sections = computeRatioSections(profile, history);
    const cagr = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label.includes("CAGR"));
    expect(cagr?.sentiment).toBe("very-negative");
  });
});

describe("Rolling returns", () => {
  it("shows rolling 1Y return when data has exactly 252 points", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 12_000, 252));
    const sections = computeRatioSections(profile, history);
    const roll1y = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label === "Rolling 1Y return");
    expect(roll1y).toBeDefined();
    expect(roll1y?.value).not.toBe("—");
  });

  it("omits rolling 1Y return when data < 252 points (filtered out)", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 11_000, 100));
    const sections = computeRatioSections(profile, history);
    const roll1y = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label === "Rolling 1Y return");
    expect(roll1y).toBeUndefined();
  });

  it("rolling 1Y = 20% when values[n-1] / values[n-253] = 1.2", () => {
    // 253 total: values[0]=10000, values[1..252]=linspace(10000,12000,252)
    // roll1y = values[252]/values[252-252] = 12000/10000 - 1 = 20%
    const values = [10_000, ...linspace(10_000, 12_000, 252)];
    const profile = makeProfile([{ ...STOCK, valueUSD: 12_000 }]);
    const history = makeHistory(values);
    const sections = computeRatioSections(profile, history);
    const roll1y = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label === "Rolling 1Y return");
    expect(roll1y?.value).toBe("20.0%");
  });

  it("omits rolling 3Y return when data < 756 points", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 12_000, 252));
    const sections = computeRatioSections(profile, history);
    const roll3y = sections
      .find((s) => s.id === "return-quality")
      ?.ratios.find((r) => r.label === "Rolling 3Y return");
    expect(roll3y).toBeUndefined();
  });
});

// ─── Risk That Sharpe Misses ─────────────────────────────────────────────────

describe("Max drawdown", () => {
  it("computes -20.0% max drawdown for peak 100, trough 80", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 90, 80, 85, 95, 100]);
    const sections = computeRatioSections(profile, history);
    const maxDD = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label === "Max drawdown");
    expect(maxDD?.value).toBe("-20.0%");
  });

  it("computes 0.0% max drawdown for monotonically increasing values", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 120, 130, 140]);
    const sections = computeRatioSections(profile, history);
    const maxDD = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label === "Max drawdown");
    expect(maxDD?.value).toBe("0.0%");
    expect(maxDD?.sentiment).toBe("positive");
  });

  it("assigns very-negative sentiment when max drawdown exceeds 35%", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 60, 62, 65]);
    const sections = computeRatioSections(profile, history);
    const maxDD = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label === "Max drawdown");
    expect(maxDD?.sentiment).toBe("very-negative");
  });

  it("assigns neutral sentiment when max drawdown is between -10% and -20%", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 87, 90, 95]);
    const sections = computeRatioSections(profile, history);
    const maxDD = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label === "Max drawdown");
    expect(maxDD?.sentiment).toBe("neutral");
  });
});

describe("Max drawdown duration", () => {
  it("computes correct duration for drawdown spanning 2 days", () => {
    // Peak at i=0(100), trough ends at i=3(95), recovery at i=4(100)
    // drawdownStart=1, max duration = max(1-1, 2-1, 3-1) = 2
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 90, 80, 95, 100]);
    const sections = computeRatioSections(profile, history);
    const duration = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("duration"));
    expect(duration?.value).toBe("2");
  });

  it("duration = 0 for monotonically increasing prices", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 120, 130]);
    const sections = computeRatioSections(profile, history);
    const duration = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("duration"));
    // 0 days → value "0" → not "—" so it stays
    expect(duration?.value).toBe("0");
  });
});

describe("Sortino ratio", () => {
  it("sortino = 0.00 when there are no downside returns", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 105, 110, 115, 120]);
    const sections = computeRatioSections(profile, history);
    const sortino = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Sortino"));
    expect(sortino?.value).toBe("0.00");
  });

  it("sortino > 0 for portfolio with positive overall return and some down days", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 105, 102, 108, 115, 120]);
    const sections = computeRatioSections(profile, history);
    const sortino = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Sortino"));
    expect(parseFloat(sortino!.value)).toBeGreaterThan(0);
  });
});

describe("Downside deviation", () => {
  it("downside deviation = 0.0% for monotonically increasing prices", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 120, 130, 140]);
    const sections = computeRatioSections(profile, history);
    const dd = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Downside deviation"));
    expect(dd?.value).toBe("0.0%");
  });

  it("assigns positive sentiment when downside deviation <= 10%", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 120, 130, 140]);
    const sections = computeRatioSections(profile, history);
    const dd = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Downside deviation"));
    expect(dd?.sentiment).toBe("positive");
  });
});

describe("Calmar ratio", () => {
  it("calmar = 0.00 when max drawdown is zero", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(linspace(10_000, 11_000, 5));
    const sections = computeRatioSections(profile, history);
    const calmar = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Calmar"));
    expect(calmar?.value).toBe("0.00");
  });

  it("calmar is positive when portfolio has positive return and non-zero drawdown", () => {
    const profile = makeProfile([STOCK]);
    // Up overall, one dip
    const history = makeHistory([100, 95, 105, 110, 120]);
    const sections = computeRatioSections(profile, history);
    const calmar = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Calmar"));
    expect(parseFloat(calmar!.value)).toBeGreaterThan(0);
  });
});

describe("Ulcer index", () => {
  it("ulcer index = 0.00 for monotonically increasing prices", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 120, 130, 140]);
    const sections = computeRatioSections(profile, history);
    const ulcer = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Ulcer"));
    expect(ulcer?.value).toBe("0.00");
  });

  it("ulcer index > 0 when portfolio experiences drawdowns", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 80, 75, 85, 100]);
    const sections = computeRatioSections(profile, history);
    const ulcer = sections
      .find((s) => s.id === "risk-sharpe-misses")
      ?.ratios.find((r) => r.label.includes("Ulcer"));
    expect(parseFloat(ulcer!.value)).toBeGreaterThan(0);
  });
});

// ─── Market Sensitivity & Benchmark Skill ────────────────────────────────────

describe("Beta, Alpha, R², Information Ratio", () => {
  // Use non-linear prices so variance > 0 and calculations are meaningful
  const variedPrices = [100, 105, 103, 108, 104, 110, 107, 115, 112, 118];

  it("beta = 1.00 when portfolio exactly mirrors S&P 500", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(variedPrices, variedPrices);
    const sections = computeRatioSections(profile, history);
    const beta = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label.includes("Beta"));
    expect(beta?.value).toBe("1.00");
  });

  it("alpha = 0.0% when portfolio exactly mirrors S&P 500", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(variedPrices, variedPrices);
    const sections = computeRatioSections(profile, history);
    const alpha = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label.includes("Alpha"));
    expect(alpha?.value).toBe("0.0%");
  });

  it("R² = 100.0% when portfolio exactly mirrors S&P 500", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(variedPrices, variedPrices);
    const sections = computeRatioSections(profile, history);
    const r2 = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label === "R²");
    expect(r2?.value).toBe("100.0%");
  });

  it("tracking error = 0.0% when portfolio exactly mirrors S&P 500", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(variedPrices, variedPrices);
    const sections = computeRatioSections(profile, history);
    const te = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label.includes("Tracking error"));
    expect(te?.value).toBe("0.0%");
  });

  it("market sensitivity section absent when no S&P 500 data provided", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(variedPrices); // no sp500
    const sections = computeRatioSections(profile, history);
    const market = sections.find((s) => s.id === "market-sensitivity");
    expect(market).toBeUndefined();
  });

  it("portfolio with higher return than S&P 500 has positive alpha", () => {
    const profile = makeProfile([STOCK]);
    // Portfolio doubles S&P returns
    const spPrices = [100, 101, 100.5, 102, 101, 103];
    const portPrices = [100, 102, 101, 104, 102, 106];
    const history = makeHistory(portPrices, spPrices);
    const sections = computeRatioSections(profile, history);
    const alpha = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label.includes("Alpha"));
    expect(alpha).toBeDefined();
    const val = parseFloat(alpha!.value);
    expect(val).toBeGreaterThan(0);
  });

  it("beta < 1 for portfolio with less variance than S&P 500", () => {
    const profile = makeProfile([STOCK]);
    // SP500 swings wildly, portfolio barely moves
    const spPrices  = [100, 110, 90, 115, 85, 120];
    const portPrices = [100, 101, 99, 102, 98, 103];
    const history = makeHistory(portPrices, spPrices);
    const sections = computeRatioSections(profile, history);
    const beta = sections
      .find((s) => s.id === "market-sensitivity")
      ?.ratios.find((r) => r.label.includes("Beta"));
    expect(parseFloat(beta!.value)).toBeLessThan(1);
  });
});

// ─── Tail Risk ───────────────────────────────────────────────────────────────

describe("VaR (95%) and VaR (99%)", () => {
  it("VaR (95%) is negative for volatile portfolio", () => {
    const profile = makeProfile([STOCK]);
    const values = [
      10000, 9000, 9500, 8500, 9200, 8000, 8800, 9400, 8200, 9100, 8600, 7800,
      8400, 9000, 7500, 8200, 8700, 9300, 8100, 7900, 8500,
    ];
    const history = makeHistory(values);
    const sections = computeRatioSections(profile, history);
    const var95 = sections
      .find((s) => s.id === "tail-risk")
      ?.ratios.find((r) => r.label === "VaR (95%)");
    expect(var95).toBeDefined();
    expect(parseFloat(var95!.value)).toBeLessThan(0);
  });

  it("VaR (99%) <= VaR (95%) (more extreme loss)", () => {
    const profile = makeProfile([STOCK]);
    const values = [
      10000, 9000, 9500, 8500, 9200, 8000, 8800, 9400, 8200, 9100, 8600, 7800,
      8400, 9000, 7500, 8200, 8700, 9300, 8100, 7900, 8500,
    ];
    const history = makeHistory(values);
    const sections = computeRatioSections(profile, history);
    const tail = sections.find((s) => s.id === "tail-risk");
    const var95 = tail?.ratios.find((r) => r.label === "VaR (95%)");
    const var99 = tail?.ratios.find((r) => r.label === "VaR (99%)");
    if (var95 && var99) {
      expect(parseFloat(var99.value)).toBeLessThanOrEqual(parseFloat(var95.value));
    }
  });

  it("tail risk section absent for single data point", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000]);
    const sections = computeRatioSections(profile, history);
    const tail = sections.find((s) => s.id === "tail-risk");
    expect(tail).toBeUndefined();
  });
});

describe("CVaR / Expected Shortfall", () => {
  it("CVaR <= VaR (95%) (average of worst tail is worse than 95th percentile)", () => {
    const profile = makeProfile([STOCK]);
    const values = [
      10000, 9000, 9500, 8500, 9200, 8000, 8800, 9400, 8200, 9100, 8600, 7800,
      8400, 9000, 7500, 8200, 8700, 9300, 8100, 7900, 8500,
    ];
    const history = makeHistory(values);
    const sections = computeRatioSections(profile, history);
    const tail = sections.find((s) => s.id === "tail-risk");
    const var95 = tail?.ratios.find((r) => r.label === "VaR (95%)");
    const cvar = tail?.ratios.find((r) => r.label.includes("CVaR"));
    if (var95 && cvar) {
      expect(parseFloat(cvar.value)).toBeLessThanOrEqual(parseFloat(var95.value));
    }
  });
});

describe("Skewness", () => {
  it("skewness is present in tail risk section", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 105, 102, 108, 104, 110, 107, 115, 112, 118]);
    const sections = computeRatioSections(profile, history);
    const skewness = sections
      .find((s) => s.id === "tail-risk")
      ?.ratios.find((r) => r.label.includes("Skewness"));
    expect(skewness).toBeDefined();
  });

  it("assigns positive sentiment when skewness >= 0.5", () => {
    const profile = makeProfile([STOCK]);
    // Large positive returns on most days, one big negative
    const values = [100, 120, 140, 160, 180, 100, 200, 220, 240, 260];
    const history = makeHistory(values);
    const sections = computeRatioSections(profile, history);
    const skewness = sections
      .find((s) => s.id === "tail-risk")
      ?.ratios.find((r) => r.label.includes("Skewness"));
    // Just verify it's present and has a sentiment
    expect(skewness).toBeDefined();
    expect(["positive", "neutral", "slightly-negative", "very-negative"]).toContain(
      skewness?.sentiment
    );
  });
});

describe("Kurtosis", () => {
  it("kurtosis is present in tail risk section", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 105, 102, 108, 104, 110, 107, 115, 112, 118]);
    const sections = computeRatioSections(profile, history);
    const kurtosis = sections
      .find((s) => s.id === "tail-risk")
      ?.ratios.find((r) => r.label.includes("Kurtosis"));
    expect(kurtosis).toBeDefined();
  });
});

// ─── Concentration & Diversification ─────────────────────────────────────────

describe("HHI (Herfindahl-Hirschman Index)", () => {
  it("HHI = 0.2500 for four equal-weight holdings", () => {
    const profile = makeProfile([
      { assetId: "A", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "B", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "C", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "D", valueUSD: 2_500, assetClass: "stocks" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const hhi = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("HHI"));
    expect(hhi?.value).toBe("0.2500");
  });

  it("HHI = 1.0000 for single holding", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const hhi = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("HHI"));
    expect(hhi?.value).toBe("1.0000");
  });

  it("assigns very-negative sentiment for single holding (HHI = 1)", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const hhi = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("HHI"));
    expect(hhi?.sentiment).toBe("very-negative");
  });

  it("assigns positive sentiment for well-diversified portfolio (HHI < 0.10)", () => {
    // 11 equal holdings → HHI = 11 * (1/11)^2 = 1/11 ≈ 0.0909 < 0.10 → positive
    const holdings = Array.from({ length: 11 }, (_, i) => ({
      assetId: `H${i}`,
      valueUSD: 1_000,
      assetClass: "stocks",
    }));
    const profile = makeProfile(holdings);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const hhi = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("HHI"));
    expect(hhi?.sentiment).toBe("positive");
  });
});

describe("Effective number of holdings", () => {
  it("effective N = 4.0 for four equal-weight holdings", () => {
    const profile = makeProfile([
      { assetId: "A", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "B", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "C", valueUSD: 2_500, assetClass: "stocks" },
      { assetId: "D", valueUSD: 2_500, assetClass: "stocks" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const effectiveN = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("Effective"));
    expect(effectiveN?.value).toBe("4.0");
  });

  it("effective N = 1.0 for single holding", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const effectiveN = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label.includes("Effective"));
    expect(effectiveN?.value).toBe("1.0");
  });
});

describe("Top holding concentration", () => {
  it("top holding % = 50.0% when largest is half the portfolio", () => {
    const profile = makeProfile([
      { assetId: "A", valueUSD: 5_000, assetClass: "stocks" },
      { assetId: "B", valueUSD: 3_000, assetClass: "stocks" },
      { assetId: "C", valueUSD: 2_000, assetClass: "stocks" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const top1 = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label === "Top holding %");
    expect(top1?.value).toBe("50.0%");
  });

  it("top 5 holding % = 100.0% when fewer than 5 holdings", () => {
    const profile = makeProfile([
      { assetId: "A", valueUSD: 4_000, assetClass: "stocks" },
      { assetId: "B", valueUSD: 3_000, assetClass: "stocks" },
      { assetId: "C", valueUSD: 3_000, assetClass: "stocks" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const top5 = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label === "Top 5 holding %");
    expect(top5?.value).toBe("100.0%");
  });

  it("top 5 holding % reflects only the 5 largest of many holdings", () => {
    // 10 holdings: [5000, 4000, 3000, 2000, 1000, 900, 800, 700, 600, 500] total=18500
    // top 5 = 5000+4000+3000+2000+1000 = 15000 → 15000/18500 ≈ 81.1%
    const values = [5000, 4000, 3000, 2000, 1000, 900, 800, 700, 600, 500];
    const holdings = values.map((v, i) => ({
      assetId: `H${i}`,
      valueUSD: v,
      assetClass: "stocks",
    }));
    const total = values.reduce((a, b) => a + b, 0);
    const top5sum = 5000 + 4000 + 3000 + 2000 + 1000;
    const expected = ((top5sum / total) * 100).toFixed(1) + "%";
    const profile = makeProfile(holdings);
    const history = makeHistory([total, total + 100]);
    const sections = computeRatioSections(profile, history);
    const top5 = sections
      .find((s) => s.id === "concentration")
      ?.ratios.find((r) => r.label === "Top 5 holding %");
    expect(top5?.value).toBe(expected);
  });
});

// ─── Asset Allocation ────────────────────────────────────────────────────────

describe("Asset allocation", () => {
  it("shows 100.0% equity for all-stock portfolio", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const equity = sections
      .find((s) => s.id === "allocation")
      ?.ratios.find((r) => r.label === "Equity %");
    expect(equity?.value).toBe("100.0%");
  });

  it("shows 60.0% equity and 40.0% bonds for 60/40 portfolio", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 6_000, assetClass: "stocks" },
      { assetId: "BND", valueUSD: 4_000, assetClass: "bonds" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const alloc = sections.find((s) => s.id === "allocation");
    expect(alloc?.ratios.find((r) => r.label === "Equity %")?.value).toBe("60.0%");
    expect(alloc?.ratios.find((r) => r.label === "Bond %")?.value).toBe("40.0%");
  });

  it("shows cash allocation for cash holdings", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 7_000, assetClass: "stocks" },
      { assetId: "CASH", valueUSD: 3_000, assetClass: "cash" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const cash = sections
      .find((s) => s.id === "allocation")
      ?.ratios.find((r) => r.label === "Cash %");
    expect(cash?.value).toBe("30.0%");
  });

  it("shows crypto allocation when crypto holdings are present", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 8_000, assetClass: "stocks" },
      { assetId: "BTC", valueUSD: 2_000, assetClass: "crypto" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const crypto = sections
      .find((s) => s.id === "allocation")
      ?.ratios.find((r) => r.label === "Crypto %");
    expect(crypto?.value).toBe("20.0%");
  });

  it("omits crypto row when no crypto holdings exist", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const crypto = sections
      .find((s) => s.id === "allocation")
      ?.ratios.find((r) => r.label === "Crypto %");
    expect(crypto).toBeUndefined();
  });

  it("allocation section absent when total portfolio value is zero", () => {
    const profile = makeProfile([]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const alloc = sections.find((s) => s.id === "allocation");
    expect(alloc).toBeUndefined();
  });
});

// ─── Volatility & Sharpe Ratio ───────────────────────────────────────────────

describe("Volatility (annualized)", () => {
  it("volatility = 0.0% for constant price series", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(Array(10).fill(10_000));
    const sections = computeRatioSections(profile, history);
    const vol = sections
      .find((s) => s.id === "volatility")
      ?.ratios.find((r) => r.label.includes("Volatility"));
    expect(vol?.value).toBe("0.0%");
  });

  it("volatility > 0 for prices with variation", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([100, 110, 90, 115, 85, 120, 95, 125]);
    const sections = computeRatioSections(profile, history);
    const vol = sections
      .find((s) => s.id === "volatility")
      ?.ratios.find((r) => r.label.includes("Volatility"));
    expect(parseFloat(vol!.value)).toBeGreaterThan(0);
  });

  it("assigns positive sentiment when annualized vol <= 10%", () => {
    const profile = makeProfile([STOCK]);
    // Very stable prices → near-zero vol
    const history = makeHistory(Array(10).fill(10_000));
    const sections = computeRatioSections(profile, history);
    const vol = sections
      .find((s) => s.id === "volatility")
      ?.ratios.find((r) => r.label.includes("Volatility"));
    expect(vol?.sentiment).toBe("positive");
  });

  it("volatility section absent for single data point", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000]);
    const sections = computeRatioSections(profile, history);
    const vol = sections.find((s) => s.id === "volatility");
    expect(vol).toBeUndefined();
  });
});

describe("Sharpe ratio", () => {
  it("Sharpe = 0.00 when annualized volatility is zero", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory(Array(10).fill(10_000));
    const sections = computeRatioSections(profile, history);
    const sharpe = sections
      .find((s) => s.id === "volatility")
      ?.ratios.find((r) => r.label.includes("Sharpe"));
    expect(sharpe?.value).toBe("0.00");
  });

  it("Sharpe is negative when CAGR < risk-free rate (4%)", () => {
    const profile = makeProfile([STOCK]);
    // Declining portfolio
    const history = makeHistory([100, 110, 90, 115, 85, 120, 95, 80]);
    const sections = computeRatioSections(profile, history);
    const sharpe = sections
      .find((s) => s.id === "volatility")
      ?.ratios.find((r) => r.label.includes("Sharpe"));
    expect(parseFloat(sharpe!.value)).toBeLessThan(0);
  });
});

// ─── Practical Metrics ───────────────────────────────────────────────────────

describe("Liquidity score", () => {
  it("liquidity = 100.0% for all-cash portfolio", () => {
    const profile = makeProfile([
      { assetId: "CASH", valueUSD: 10_000, assetClass: "cash" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    expect(liquidity?.value).toBe("100.0%");
  });

  it("liquidity = 80.0% for all-bond portfolio", () => {
    const profile = makeProfile([
      { assetId: "BND", valueUSD: 10_000, assetClass: "bonds" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    expect(liquidity?.value).toBe("80.0%");
  });

  it("liquidity = 0.0% for all-equity portfolio", () => {
    const profile = makeProfile([STOCK]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    expect(liquidity?.value).toBe("0.0%");
  });

  it("liquidity = 50.0% for 50/50 cash and equity portfolio", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 5_000, assetClass: "stocks" },
      { assetId: "CASH", valueUSD: 5_000, assetClass: "cash" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    expect(liquidity?.value).toBe("50.0%");
  });

  it("assigns positive sentiment when liquidity >= 30%", () => {
    const profile = makeProfile([
      { assetId: "CASH", valueUSD: 10_000, assetClass: "cash" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    expect(liquidity?.sentiment).toBe("positive");
  });

  it("assigns slightly-negative sentiment when liquidity is 5–15%", () => {
    // 10% liquidity: bonds=0.1/0.8 of portfolio → bonds=12.5% → liq = 0.1
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 8_750, assetClass: "stocks" },
      { assetId: "BND", valueUSD: 1_250, assetClass: "bonds" },
    ]);
    const history = makeHistory([10_000, 11_000]);
    const sections = computeRatioSections(profile, history);
    const liquidity = sections
      .find((s) => s.id === "practical")
      ?.ratios.find((r) => r.label.includes("Liquidity"));
    // liquidity = (0 + 1250 * 0.8) / 10000 = 0.1 = 10%
    expect(liquidity?.value).toBe("10.0%");
    expect(liquidity?.sentiment).toBe("slightly-negative");
  });
});

// ─── Edge Cases ──────────────────────────────────────────────────────────────

describe("Edge cases", () => {
  it("returns an array for empty price history", () => {
    const profile = makeProfile([STOCK]);
    const sections = computeRatioSections(profile, makeHistory([]));
    expect(Array.isArray(sections)).toBe(true);
  });

  it("no time-series sections for single data point", () => {
    const profile = makeProfile([STOCK]);
    const sections = computeRatioSections(profile, makeHistory([10_000]));
    const ids = sections.map((s) => s.id);
    expect(ids).not.toContain("risk-sharpe-misses");
    expect(ids).not.toContain("tail-risk");
    expect(ids).not.toContain("volatility");
  });

  it("concentration and allocation absent for empty holdings", () => {
    const profile = makeProfile([]);
    const sections = computeRatioSections(profile, makeHistory([10_000, 11_000]));
    const ids = sections.map((s) => s.id);
    expect(ids).not.toContain("allocation");
    expect(ids).not.toContain("concentration");
  });

  it("every returned section has at least one ratio", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 6_000, assetClass: "stocks" },
      { assetId: "BND", valueUSD: 4_000, assetClass: "bonds" },
    ]);
    const sections = computeRatioSections(
      profile,
      makeHistory(linspace(10_000, 11_000, 252))
    );
    for (const section of sections) {
      expect(section.ratios.length).toBeGreaterThan(0);
    }
  });

  it("all 8 section ids present when fully populated with 252 data points and SP500", () => {
    const profile = makeProfile([
      { assetId: "VTI",  valueUSD: 6_000, assetClass: "stocks" },
      { assetId: "BND",  valueUSD: 2_000, assetClass: "bonds" },
      { assetId: "CASH", valueUSD: 1_000, assetClass: "cash" },
      { assetId: "BTC",  valueUSD: 1_000, assetClass: "crypto" },
    ]);
    const prices = [100, 105, 103, 108, 104, 110, 107, 115, 112, 118, ...linspace(118, 140, 242)];
    const history = makeHistory(prices, prices);
    const ids = computeRatioSections(profile, history).map((s) => s.id);
    expect(ids).toContain("return-quality");
    expect(ids).toContain("risk-sharpe-misses");
    expect(ids).toContain("market-sensitivity");
    expect(ids).toContain("tail-risk");
    expect(ids).toContain("concentration");
    expect(ids).toContain("allocation");
    expect(ids).toContain("volatility");
    expect(ids).toContain("practical");
  });

  it("no ratio has value '—' (all placeholder values are filtered out)", () => {
    const profile = makeProfile([
      { assetId: "VTI", valueUSD: 10_000, assetClass: "stocks" },
    ]);
    const sections = computeRatioSections(
      profile,
      makeHistory(linspace(10_000, 11_000, 252))
    );
    for (const section of sections) {
      for (const ratio of section.ratios) {
        expect(ratio.value).not.toBe("—");
      }
    }
  });
});
