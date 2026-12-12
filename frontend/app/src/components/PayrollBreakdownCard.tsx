"use client";

import type { PayrollBreakdown } from "../lib/types";

type Props = {
  payrollBreakdown: PayrollBreakdown | null | undefined;
};

function fmt(n: number) {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

type DeductionRow = {
  label: string;
  value: number;
  show: boolean;
};

export function PayrollBreakdownCard({ payrollBreakdown: pb }: Props) {
  const isEmpty = !pb;

  const deductions: DeductionRow[] = pb
    ? [
        { label: "Income Tax", value: pb.incomeTax, show: pb.incomeTax > 0 },
        { label: "Health Insurance", value: pb.healthInsurance, show: pb.healthInsurance > 0 },
        { label: "Retirement (5%)", value: pb.retirementContribution, show: pb.retirementContribution > 0 },
        { label: "Union Dues", value: pb.unionDues, show: pb.unionDues > 0 },
      ]
    : [];

  return (
    <div className="flex flex-col rounded-xl border border-[#e5e7eb] bg-white shadow-sm p-4">
      <h2 className="text-base font-semibold text-ink-3 mb-4">Income Breakdown</h2>

      {isEmpty ? (
        <p className="text-sm text-ink-4">—</p>
      ) : (
        <div className="space-y-1 text-sm">
          {/* Gross */}
          <div className="flex items-center justify-between py-1.5">
            <span className="text-ink-2 font-medium">Gross Monthly</span>
            <span className="font-mono font-semibold text-ink-1 tabular-nums">
              {fmt(pb!.grossMonthly)}
            </span>
          </div>

          {/* Divider */}
          <div className="border-t border-[#e5e7eb] my-1" />

          {/* Deduction rows */}
          {deductions
            .filter((d) => d.show)
            .map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between py-1">
                <span className="text-ink-4">{label}</span>
                <span className="font-mono text-red-400 tabular-nums">−{fmt(value)}</span>
              </div>
            ))}

          {/* Divider */}
          <div className="border-t border-[#e5e7eb] my-1" />

          {/* Net */}
          <div className="flex items-center justify-between py-1.5">
            <span className="font-semibold text-ink-1">Net Monthly Pay</span>
            <span className="font-mono text-xl font-bold text-gold-400 tabular-nums">
              {fmt(pb!.netMonthly)}
            </span>
          </div>

          {/* Total deductions summary */}
          <p className="text-xs text-ink-4 pt-1">
            Total deductions: {fmt(pb!.totalDeductions)} / month
          </p>
        </div>
      )}
    </div>
  );
}
