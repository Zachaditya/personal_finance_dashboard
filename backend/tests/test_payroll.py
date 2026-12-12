"""Tests for calculate_payroll_breakdown in services.portfolio."""

import pytest

from app.schemas import EmploymentType, OnboardingSubmitRequest
from services.portfolio import calculate_payroll_breakdown


def make_request(**kwargs) -> OnboardingSubmitRequest:
    defaults = dict(
        income=0.0,
        savings=0.0,
        creditScore=700,
        totalDebt=0.0,
        holdings=[],
        debtBreakdown=[],
        employmentType=EmploymentType.FULL_TIME,
        isUnionMember=False,
        contributesToRetirement=False,
        hourlyRate=None,
        hoursWorked=None,
        dailyRate=None,
        daysWorked=None,
    )
    defaults.update(kwargs)
    return OnboardingSubmitRequest(**defaults)


# --- FULL_TIME ---

def test_full_time_gross_is_annual_divided_by_12():
    req = make_request(income=120_000.0)
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 10_000.0


def test_full_time_tax_below_1000():
    """Gross $800 → 0% tax."""
    req = make_request(income=9_600.0)  # $800/mo
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 800.0
    assert result.incomeTax == 0.0


def test_full_time_tax_between_1000_and_3000():
    """Gross $2000 → 10% on $1000 = $100."""
    req = make_request(income=24_000.0)  # $2000/mo
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 2_000.0
    assert result.incomeTax == 100.0


def test_full_time_tax_between_3000_and_5000():
    """Gross $4000 → 10% on $2000 ($200) + 20% on $1000 ($200) = $400."""
    req = make_request(income=48_000.0)  # $4000/mo
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 4_000.0
    assert result.incomeTax == 400.0


def test_full_time_tax_above_5000():
    """Gross $8333.33/mo → 10%×2000=$200, 20%×2000=$400, 30%×3333.33=$1000 → $1600."""
    req = make_request(income=100_000.0)
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == pytest.approx(8_333.33, abs=0.01)
    assert result.incomeTax == pytest.approx(1_600.0, abs=0.01)


def test_full_time_health_insurance_deducted():
    req = make_request(income=120_000.0)
    result = calculate_payroll_breakdown(req)
    assert result.healthInsurance == 150.0


def test_full_time_with_retirement():
    req = make_request(income=120_000.0, contributesToRetirement=True)
    result = calculate_payroll_breakdown(req)
    assert result.retirementContribution == pytest.approx(10_000.0 * 0.05, abs=0.01)


def test_full_time_with_union_dues():
    req = make_request(income=120_000.0, isUnionMember=True)
    result = calculate_payroll_breakdown(req)
    assert result.unionDues == 50.0


def test_full_time_net_all_deductions():
    """FULL_TIME $100k, union member, retirement contribution."""
    req = make_request(income=100_000.0, isUnionMember=True, contributesToRetirement=True)
    result = calculate_payroll_breakdown(req)
    gross = result.grossMonthly
    expected_net = round(gross - result.incomeTax - 150.0 - result.retirementContribution - 50.0, 2)
    assert result.netMonthly == expected_net
    assert result.totalDeductions == round(
        result.incomeTax + 150.0 + result.retirementContribution + 50.0, 2
    )


# --- PART_TIME ---

def test_part_time_gross():
    """$25/hr × 80 hrs = $2000."""
    req = make_request(
        employmentType=EmploymentType.PART_TIME,
        hourlyRate=25.0,
        hoursWorked=80.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 2_000.0


def test_part_time_hours_capped_at_120():
    """$25/hr × 150 hrs → capped at 120 → $3000."""
    req = make_request(
        employmentType=EmploymentType.PART_TIME,
        hourlyRate=25.0,
        hoursWorked=150.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 3_000.0


def test_part_time_no_health_insurance():
    req = make_request(
        employmentType=EmploymentType.PART_TIME,
        hourlyRate=25.0,
        hoursWorked=80.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.healthInsurance == 0.0


def test_part_time_tax():
    """$25/hr × 80 hrs = $2000 → 10% on $1000 = $100."""
    req = make_request(
        employmentType=EmploymentType.PART_TIME,
        hourlyRate=25.0,
        hoursWorked=80.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.incomeTax == 100.0


# --- CONTRACTOR ---

def test_contractor_gross():
    """$500/day × 10 days = $5000."""
    req = make_request(
        employmentType=EmploymentType.CONTRACTOR,
        dailyRate=500.0,
        daysWorked=10.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 5_000.0


def test_contractor_tax_at_5000():
    """$5000 gross → 10%×2000=$200 + 20%×2000=$400 = $600."""
    req = make_request(
        employmentType=EmploymentType.CONTRACTOR,
        dailyRate=500.0,
        daysWorked=10.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.incomeTax == 600.0


def test_contractor_no_health_insurance():
    req = make_request(
        employmentType=EmploymentType.CONTRACTOR,
        dailyRate=500.0,
        daysWorked=10.0,
    )
    result = calculate_payroll_breakdown(req)
    assert result.healthInsurance == 0.0


# --- Edge cases ---

def test_zero_income_full_time():
    req = make_request(income=0.0)
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 0.0
    assert result.incomeTax == 0.0
    assert result.netMonthly == 0.0


def test_part_time_zero_hours():
    req = make_request(
        employmentType=EmploymentType.PART_TIME,
        hourlyRate=25.0,
        hoursWorked=None,
    )
    result = calculate_payroll_breakdown(req)
    assert result.grossMonthly == 0.0
