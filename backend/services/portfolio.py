import json
from pathlib import Path
from typing import Union

import numpy as np

from app.finance import get_returns, get_sp500_returns, get_btc_returns
from app.schemas import (
    AllocationApprox,
    Asset,
    CustomPortfolioRequest,
    EmploymentType,
    Holding,
    OnboardingSubmitRequest,
    PayrollBreakdown,
    Portfolio,
    PortfolioPriceHistory,
    PricePoint,
    Totals,
    UserProfile,
)


def _get_data_dir() -> Path:
    """Return the path to the data directory (apps/api/data)."""
    return Path(__file__).resolve().parent.parent / "data"


def load_json_file(filepath: Union[str, Path]) -> dict:
    """Load and parse a JSON file, returning the raw dict."""
    path = Path(filepath)
    if not path.is_absolute():
        path = _get_data_dir() / path
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_json_file(filepath: Union[str, Path], data: dict) -> None:
    """Write a dict to a JSON file."""
    path = Path(filepath)
    if not path.is_absolute():
        path = _get_data_dir() / path
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def load_assets() -> list[Asset]:
    """Load the flat asset catalog from assets.json."""
    data = load_json_file("assets.json")
    return [Asset.model_validate(a) for a in data]


def _compute_benchmark(
    initial_value: float, index: "np.ndarray", returns: "np.ndarray"
) -> list[PricePoint]:
    """Simulate investment from same initial value using returns series."""
    cum_growth = np.cumprod(1 + returns)
    cum_values = initial_value * cum_growth / cum_growth[0]
    return [
        PricePoint(date=str(d.date()), valueUSD=round(float(v), 2))
        for d, v in zip(index, cum_values)
    ]


def _compute_sp500_benchmark(
    initial_value: float, index: "np.ndarray"
) -> list[PricePoint] | None:
    """Simulate S&P 500 investment from same initial value. Returns None if no GSPC/SP500 data."""
    sp500_returns = get_sp500_returns()
    if sp500_returns is None:
        return None
    aligned = sp500_returns.reindex(index).fillna(0.0)
    return _compute_benchmark(initial_value, aligned.index, aligned.values)


def _compute_bitcoin_benchmark(
    initial_value: float, index: "np.ndarray"
) -> list[PricePoint] | None:
    """Simulate Bitcoin investment from same initial value. Returns None if no BTC data."""
    btc_returns = get_btc_returns()
    if btc_returns is None:
        return None
    aligned = btc_returns.reindex(index).fillna(0.0)
    return _compute_benchmark(initial_value, aligned.index, aligned.values)




def _load_asset_metadata() -> dict[str, dict]:
    """Build {assetId: {name, assetClass, ticker}} lookup from assets.json."""
    assets = load_json_file("assets.json")
    meta: dict[str, dict] = {}
    for a in assets:
        meta[a["assetId"]] = {
            "name": a["name"],
            "assetClass": a["assetClass"],
            "ticker": a.get("ticker"),
        }
    return meta


def build_custom_profile(request: CustomPortfolioRequest) -> UserProfile:
    """Build a UserProfile from user-supplied holdings."""
    meta = _load_asset_metadata()
    holdings: list[Holding] = []
    total = 0.0

    for ch in request.holdings:
        info = meta.get(ch.assetId, {
            "name": ch.assetId,
            "assetClass": "stocks",
            "ticker": ch.assetId,
        })
        holdings.append(Holding(
            assetId=ch.assetId,
            name=info["name"],
            assetClass=info["assetClass"],
            ticker=info.get("ticker"),
            valueUSD=ch.valueUSD,
        ))
        total += ch.valueUSD

    # Compute allocation percentages
    alloc = {"cash": 0.0, "stocks": 0.0, "bonds": 0.0, "crypto": 0.0}
    if total > 0:
        for h in holdings:
            alloc[h.assetClass] += h.valueUSD / total

    return UserProfile(
        userId="custom",
        name="Custom Portfolio",
        asOf=__import__("datetime").date.today(),
        baseCurrency="USD",
        netWorthUSD=total,
        portfolio=Portfolio(
            name="Custom Portfolio",
            holdings=holdings,
            totals=Totals(totalValueUSD=total),
            allocationApprox=AllocationApprox(**alloc),
        ),
    )


def get_custom_price_history(request: CustomPortfolioRequest) -> PortfolioPriceHistory:
    """Return portfolio price history for custom holdings."""
    profile = build_custom_profile(request)
    total_value = profile.portfolio.totals.totalValueUSD

    if total_value == 0:
        return PortfolioPriceHistory(data=[])

    returns_df = get_returns()

    weights: dict[str, float] = {}
    for h in profile.portfolio.holdings:
        col = f"{h.assetId}_return"
        if col in returns_df.columns:
            weights[col] = h.valueUSD / total_value

    if not weights:
        return PortfolioPriceHistory(data=[])

    aligned = returns_df[list(weights.keys())].fillna(0.0)
    weight_arr = np.array([weights[c] for c in aligned.columns])
    daily_returns = aligned.values @ weight_arr

    cum_growth = np.cumprod(1 + daily_returns)
    cum_values = total_value / cum_growth[-1] * cum_growth

    data = [
        PricePoint(date=str(d.date()), valueUSD=round(float(v), 2))
        for d, v in zip(aligned.index, cum_values)
    ]
    sp500 = _compute_sp500_benchmark(total_value, aligned.index)
    bitcoin = _compute_bitcoin_benchmark(total_value, aligned.index)
    return PortfolioPriceHistory(data=data, sp500=sp500, bitcoin=bitcoin)


def calculate_payroll_breakdown(request: OnboardingSubmitRequest) -> PayrollBreakdown:
    """Calculate monthly gross, taxes, and deductions based on employment type."""
    # Monthly gross
    if request.employmentType == EmploymentType.FULL_TIME:
        gross = request.income / 12 if request.income > 0 else 0.0
    elif request.employmentType == EmploymentType.PART_TIME:
        rate = request.hourlyRate or 0.0
        hours = min(request.hoursWorked or 0.0, 120.0)
        gross = rate * hours
    else:  # CONTRACTOR
        rate = request.dailyRate or 0.0
        days = request.daysWorked or 0.0
        gross = rate * days

    # Progressive income tax on monthly gross
    tax = 0.0
    if gross > 5000:
        tax += (gross - 5000) * 0.30
        tax += (5000 - 3000) * 0.20
        tax += (3000 - 1000) * 0.10
    elif gross > 3000:
        tax += (gross - 3000) * 0.20
        tax += (3000 - 1000) * 0.10
    elif gross > 1000:
        tax += (gross - 1000) * 0.10

    # Deductions
    health_insurance = 150.0 if request.employmentType == EmploymentType.FULL_TIME and gross > 0 else 0.0
    retirement = round(gross * 0.05, 2) if request.contributesToRetirement else 0.0
    union_dues = 50.0 if request.isUnionMember else 0.0

    tax = round(tax, 2)
    total_deductions = round(tax + health_insurance + retirement + union_dues, 2)
    net = round(gross - total_deductions, 2)

    return PayrollBreakdown(
        grossMonthly=round(gross, 2),
        incomeTax=tax,
        healthInsurance=health_insurance,
        retirementContribution=retirement,
        unionDues=union_dues,
        totalDeductions=total_deductions,
        netMonthly=net,
    )


def process_onboarding_submission(request: OnboardingSubmitRequest) -> dict:
    portfolio_request = CustomPortfolioRequest(holdings=request.holdings)
    profile = build_custom_profile(portfolio_request)

    portfolio_value = profile.portfolio.totals.totalValueUSD
    net_worth = portfolio_value + request.savings - request.totalDebt
    debt_to_income = (request.totalDebt / request.income) if request.income > 0 else 0.0
    savings_rate = (request.savings / request.income) if request.income > 0 else 0.0

    payroll_breakdown = calculate_payroll_breakdown(request)

    return {
        "profile": profile,
        "debtToIncomeRatio": round(debt_to_income, 4),
        "savingsRate": round(savings_rate, 4),
        "netWorthUSD": round(net_worth, 2),
        "payrollBreakdown": payroll_breakdown,
    }


def save_user_onboarding(
    request: OnboardingSubmitRequest,
    result: dict | None = None,
    portfolio_score: int | None = None,
    insights: list[str] | None = None,
    action_items: list[str] | None = None,
    portfolio_insights: list[str] | None = None,
) -> None:
    """Persist onboarding quiz responses and optional computed result to user_onboarding.json."""
    data = request.model_dump()
    if result is not None:
        data["result"] = {
            "debtToIncomeRatio": result["debtToIncomeRatio"],
            "savingsRate": result["savingsRate"],
            "netWorthUSD": result["netWorthUSD"],
        }
        if portfolio_score is not None:
            data["result"]["portfolioScore"] = portfolio_score
        if insights is not None:
            data["result"]["insights"] = insights
        if action_items is not None:
            data["result"]["actionItems"] = action_items
        if portfolio_insights is not None:
            data["result"]["portfolioInsights"] = portfolio_insights
        if result.get("payrollBreakdown") is not None:
            data["result"]["payrollBreakdown"] = result["payrollBreakdown"].model_dump()
    save_json_file("user_onboarding.json", data)
