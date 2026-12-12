"use client";

type BenefitsStepProps = {
  isUnionMember: boolean;
  contributesToRetirement: boolean;
  onChangeUnion: (v: boolean) => void;
  onChangeRetirement: (v: boolean) => void;
  onNext: () => void;
  onBack: () => void;
};

function YesNoToggle({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-semibold text-ink-1">{label}</p>
        <p className="text-xs text-ink-4 mt-0.5">{description}</p>
      </div>
      <div className="flex gap-2">
        {[true, false].map((opt) => (
          <button
            key={String(opt)}
            type="button"
            onClick={() => onChange(opt)}
            className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
              value === opt
                ? "border-gold-400 bg-gold-400/10 text-gold-400 ring-1 ring-gold-400/30"
                : "border-[#e5e7eb] bg-navy-800 text-ink-2 hover:border-gold-400/50"
            }`}
          >
            {opt ? "Yes" : "No"}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BenefitsStep({
  isUnionMember,
  contributesToRetirement,
  onChangeUnion,
  onChangeRetirement,
  onNext,
  onBack,
}: BenefitsStepProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink-1 tracking-tight mb-2">
          Benefits &amp; membership
        </h2>
        <p className="text-sm text-ink-3">
          These affect your take-home pay calculation.
        </p>
      </div>

      <div className="space-y-5">
        <YesNoToggle
          label="Are you a union member?"
          description="Union dues of $50/month will be deducted."
          value={isUnionMember}
          onChange={onChangeUnion}
        />
        <YesNoToggle
          label="Do you contribute to a retirement plan?"
          description="5% of gross monthly pay will be deducted."
          value={contributesToRetirement}
          onChange={onChangeRetirement}
        />
      </div>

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
          className="rounded-lg bg-gold-400 hover:bg-gold-300 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Next
        </button>
      </div>
    </div>
  );
}
