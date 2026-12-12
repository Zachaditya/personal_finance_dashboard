"use client";

import type { EmploymentType } from "../../lib/types";

type EmploymentTypeStepProps = {
  employmentType: EmploymentType;
  hourlyRate: number | null;
  hoursWorked: number | null;
  dailyRate: number | null;
  daysWorked: number | null;
  onChangeType: (type: EmploymentType) => void;
  onChangeHourlyRate: (v: number | null) => void;
  onChangeHoursWorked: (v: number | null) => void;
  onChangeDailyRate: (v: number | null) => void;
  onChangeDaysWorked: (v: number | null) => void;
  onNext: () => void;
  onBack: () => void;
};

const TYPES: { value: EmploymentType; label: string; description: string }[] = [
  { value: "FULL_TIME", label: "Full-Time", description: "Fixed monthly salary" },
  { value: "PART_TIME", label: "Part-Time", description: "Hourly rate, up to 120 hrs/mo" },
  { value: "CONTRACTOR", label: "Contractor", description: "Daily rate × days worked" },
];

function NumberInput({
  label,
  prefix,
  value,
  max,
  onChange,
  placeholder,
}: {
  label: string;
  prefix?: string;
  value: number | null;
  max?: number;
  onChange: (v: number | null) => void;
  placeholder?: string;
}) {
  const handleChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    if (cleaned === "") { onChange(null); return; }
    let num = parseFloat(cleaned);
    if (isNaN(num)) { onChange(null); return; }
    if (max !== undefined) num = Math.min(num, max);
    onChange(num);
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-ink-3">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-navy-800 px-4 py-3 focus-within:border-gold-400 focus-within:ring-1 focus-within:ring-gold-400/30">
        {prefix && <span className="text-ink-4 font-medium">{prefix}</span>}
        <input
          type="text"
          inputMode="decimal"
          value={value !== null && value > 0 ? value.toLocaleString("en-US") : ""}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={placeholder ?? "0"}
          className="flex-1 bg-transparent font-mono text-base font-semibold text-ink-1 placeholder-ink-4 focus:outline-none"
        />
      </div>
      {max !== undefined && (
        <p className="text-xs text-ink-4">Maximum {max} hours/month</p>
      )}
    </div>
  );
}

function isNextDisabled(
  type: EmploymentType,
  hourlyRate: number | null,
  hoursWorked: number | null,
  dailyRate: number | null,
  daysWorked: number | null,
): boolean {
  if (type === "PART_TIME") return !hourlyRate || hourlyRate <= 0 || !hoursWorked || hoursWorked <= 0;
  if (type === "CONTRACTOR") return !dailyRate || dailyRate <= 0 || !daysWorked || daysWorked <= 0;
  return false;
}

export function EmploymentTypeStep({
  employmentType,
  hourlyRate,
  hoursWorked,
  dailyRate,
  daysWorked,
  onChangeType,
  onChangeHourlyRate,
  onChangeHoursWorked,
  onChangeDailyRate,
  onChangeDaysWorked,
  onNext,
  onBack,
}: EmploymentTypeStepProps) {
  const disabled = isNextDisabled(employmentType, hourlyRate, hoursWorked, dailyRate, daysWorked);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink-1 tracking-tight mb-2">
          What type of employee are you?
        </h2>
        <p className="text-sm text-ink-3">
          This determines how your monthly pay is calculated.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {TYPES.map(({ value, label, description }) => (
          <button
            key={value}
            type="button"
            onClick={() => onChangeType(value)}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
              employmentType === value
                ? "border-gold-400 bg-gold-400/10 ring-1 ring-gold-400/30"
                : "border-[#e5e7eb] bg-navy-800 hover:border-gold-400/50"
            }`}
          >
            <div>
              <p className={`text-sm font-semibold ${employmentType === value ? "text-gold-400" : "text-ink-1"}`}>
                {label}
              </p>
              <p className="text-xs text-ink-4 mt-0.5">{description}</p>
            </div>
            {employmentType === value && (
              <span className="text-gold-400 text-lg leading-none">✓</span>
            )}
          </button>
        ))}
      </div>

      {employmentType === "PART_TIME" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberInput
            label="Hourly Rate"
            prefix="$"
            value={hourlyRate}
            onChange={onChangeHourlyRate}
            placeholder="25"
          />
          <NumberInput
            label="Hours / Month"
            value={hoursWorked}
            max={120}
            onChange={onChangeHoursWorked}
            placeholder="80"
          />
        </div>
      )}

      {employmentType === "CONTRACTOR" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberInput
            label="Daily Rate"
            prefix="$"
            value={dailyRate}
            onChange={onChangeDailyRate}
            placeholder="500"
          />
          <NumberInput
            label="Days / Month"
            value={daysWorked}
            onChange={onChangeDaysWorked}
            placeholder="20"
          />
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg bg-navy-800 hover:bg-navy-700 px-5 py-2.5 text-sm font-medium text-ink-2 transition-colors"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={disabled}
          className="rounded-lg bg-gold-400 hover:bg-gold-300 disabled:bg-navy-800 disabled:text-ink-4 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed transition-colors"
        >
          Next
        </button>
      </div>
    </div>
  );
}
