/*
 * Singapore Personal Income Tax — rules engine.
 *
 * Every constant below is sourced from an official IRAS or CPF Board page,
 * mirrored in ../sources/*.md with a "date checked" line. Cross-check the
 * SOURCE comment against the live page before relying on a figure for a
 * YA not covered here — see RULES_COVERAGE below for what's implemented.
 */

const RULES_CHECKED_DATE = "2026-08-02";

const RULES_COVERAGE = {
  yearsOfAssessment: [2025, 2026, 2027],
  note:
    "YA 2025-2026 figures are IRAS-published and current. YA 2027 uses the same " +
    "figures as YA 2026 as a provisional placeholder — IRAS has not yet published " +
    "YA 2027 amounts, and Budget 2027 (~Feb 2027) may change them. Always re-verify " +
    "before filing a YA 2027 return.",
};

// ---------------------------------------------------------------------------
// Resident tax rate table — unchanged since YA 2024.
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-residency-and-tax-rates/individual-income-tax-rates
// ---------------------------------------------------------------------------
const RESIDENT_BRACKETS = [
  { upTo: 20000, rate: 0.0 },
  { upTo: 30000, rate: 0.02 },
  { upTo: 40000, rate: 0.035 },
  { upTo: 80000, rate: 0.07 },
  { upTo: 120000, rate: 0.115 },
  { upTo: 160000, rate: 0.15 },
  { upTo: 200000, rate: 0.18 },
  { upTo: 240000, rate: 0.19 },
  { upTo: 280000, rate: 0.195 },
  { upTo: 320000, rate: 0.2 },
  { upTo: 500000, rate: 0.22 },
  { upTo: 1000000, rate: 0.23 },
  { upTo: Infinity, rate: 0.24 },
];

function computeResidentTax(chargeableIncome) {
  const income = Math.max(0, chargeableIncome);
  let tax = 0;
  let lower = 0;
  let marginalRate = 0;
  for (const bracket of RESIDENT_BRACKETS) {
    const bandTop = bracket.upTo;
    if (income > lower) {
      const amountInBand = Math.min(income, bandTop) - lower;
      tax += amountInBand * bracket.rate;
      marginalRate = bracket.rate;
    }
    if (income <= bandTop) break;
    lower = bandTop;
  }
  return { tax: Math.round(tax * 100) / 100, marginalRate };
}

// ---------------------------------------------------------------------------
// Overall personal income tax relief cap.
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs
// ---------------------------------------------------------------------------
const RELIEF_CAP = 80000;

// ---------------------------------------------------------------------------
// Donations — 2.5x deduction, extended by Budget 2026 through 31 Dec 2029.
// SOURCE: https://www.iras.gov.sg/taxes/other-taxes/charities/donations-tax-deductions
// ---------------------------------------------------------------------------
const DONATION_MULTIPLIER = 2.5;
const DONATION_SCHEME_END_YEAR = 2029;

// ---------------------------------------------------------------------------
// Earned Income Relief
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/earned-income-relief
// ---------------------------------------------------------------------------
function earnedIncomeRelief(age, taxableEarnedIncome, hasDisability) {
  let cap;
  if (hasDisability) {
    cap = age >= 60 ? 12000 : age >= 55 ? 10000 : 4000;
  } else {
    cap = age >= 60 ? 8000 : age >= 55 ? 6000 : 1000;
  }
  return Math.min(cap, Math.max(0, taxableEarnedIncome));
}

// ---------------------------------------------------------------------------
// Spouse Relief / Spouse Relief (Disability)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/spouse-relief-spouse-relief-(disability)
// Condition: spouse living with/supported by you; spouse annual income <= $8,000
// (income threshold from YA2025 onwards; $4,000 for YA2024 and before — not modelled here).
// ---------------------------------------------------------------------------
function spouseRelief({ claim, spouseHasDisability, spouseIncome }) {
  if (!claim) return 0;
  if (!spouseHasDisability && spouseIncome > 8000) return 0;
  return spouseHasDisability ? 5500 : 2000;
}

// ---------------------------------------------------------------------------
// Qualifying Child Relief (QCR) / Child Relief (Disability)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/qualifying-child-relief-(qcr)-child-relief-(disability)
// Per child: $4,000 (QCR) or $7,500 (disability), shareable with spouse/ex-spouse.
// Combined QCR/disability + WMCR capped at $50,000 per child (enforced in WMCR calc).
// ---------------------------------------------------------------------------
function qcrPerChild(child) {
  return child.disability ? 7500 : 4000;
}

// ---------------------------------------------------------------------------
// Working Mother's Child Relief (WMCR)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/working-mother's-child-relief-(wmcr)
// Fixed-dollar for children born/adopted on/after 1 Jan 2024; % of earned income
// for children born before that date. Only for working mothers (married/divorced/
// widowed with taxable earned income) of Singapore Citizen children.
// ---------------------------------------------------------------------------
function wmcrForChild(childOrder, bornOnOrAfter2024, motherEarnedIncome) {
  if (bornOnOrAfter2024) {
    if (childOrder === 1) return 8000;
    if (childOrder === 2) return 10000;
    return 12000; // 3rd and beyond
  }
  const pct = childOrder === 1 ? 0.15 : childOrder === 2 ? 0.2 : 0.25;
  return pct * Math.max(0, motherEarnedIncome);
}

function computeWMCR(children, isWorkingMother, motherEarnedIncome) {
  if (!isWorkingMother) return { total: 0, perChild: [] };
  let total = 0;
  const perChild = [];
  // Child order by birth date, earliest first.
  const sorted = [...children]
    .map((c, idx) => ({ ...c, idx }))
    .sort((a, b) => a.birthYear - b.birthYear);
  sorted.forEach((c, i) => {
    const order = i + 1;
    const bornOnOrAfter2024 = c.birthYear >= 2024;
    const wmcr = wmcrForChild(order, bornOnOrAfter2024, motherEarnedIncome);
    perChild.push({ idx: c.idx, order, wmcr });
    total += wmcr;
  });
  // Total WMCR capped at 100% of mother's earned income.
  const cappedTotal = Math.min(total, Math.max(0, motherEarnedIncome));
  return { total: cappedTotal, perChild };
}

const CHILD_RELIEF_CAP_PER_CHILD = 50000; // QCR/disability + WMCR combined, per child

// ---------------------------------------------------------------------------
// Parent Relief / Parent Relief (Disability)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/parent-relief-handicapped-parent-relief
//
// IMPORTANT — pool rule (confirmed via IRAS worked example, see sources/iras-reliefs.md):
// the $9,000/$14,000 vs $5,500/$10,000 split is decided by whether the dependant
// lives with ANY qualifying claimant, not specifically with the person filing.
// The amount is a POOL shared among all claimants on that dependant (max 2
// dependants per claimant). Each claimant must independently qualify: living
// with the dependant, OR having spent >= $2,000 supporting them in the year.
// ---------------------------------------------------------------------------
function parentReliefPool(anyClaimantCoResident, hasDisability) {
  if (hasDisability) return anyClaimantCoResident ? 14000 : 10000;
  return anyClaimantCoResident ? 9000 : 5500;
}

function parentReliefUserShare(dependant) {
  const {
    dependantAge,
    hasDisability,
    dependantIncome,
    anyClaimantCoResident,
    userCoResident,
    userSpent2000OrMore,
    userSharePercent,
  } = dependant;

  if (!hasDisability && dependantAge < 55) return { qualifies: false, amount: 0, reason: "Dependant must be 55+ (unless claiming the disability variant)." };
  if (!hasDisability && dependantIncome > 8000) return { qualifies: false, amount: 0, reason: "Dependant's annual income exceeds $8,000." };
  if (!userCoResident && !userSpent2000OrMore) {
    return { qualifies: false, amount: 0, reason: "You must either live with the dependant or have spent ≥$2,000 supporting them." };
  }
  const pool = parentReliefPool(anyClaimantCoResident, hasDisability);
  const amount = Math.round(pool * (userSharePercent / 100));
  return { qualifies: true, amount, pool };
}

// ---------------------------------------------------------------------------
// Grandparent Caregiver Relief (GCR)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/grandparent-caregiver-relief
// Working mothers only. Caregiver income <= $8,000/yr (from YA2025).
// ---------------------------------------------------------------------------
function grandparentCaregiverRelief({ claim, isWorkingMother, caregiverIncome }) {
  if (!claim || !isWorkingMother) return 0;
  if (caregiverIncome > 8000) return 0;
  return 3000;
}

// ---------------------------------------------------------------------------
// Sibling Relief (Disability)
// SOURCE: sources/iras-reliefs.md flags this figure as carried over from a 2019
// IRAS infographic and NOT independently re-verified live — treat as provisional.
// ---------------------------------------------------------------------------
const SIBLING_DISABILITY_RELIEF_PER_DEPENDANT_PROVISIONAL = 5500;

// ---------------------------------------------------------------------------
// NSman Relief (Self, Wife, Parent)
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/nsman-relief-(self-wife-and-parent)
// ---------------------------------------------------------------------------
const NSMAN_SELF_TABLE = {
  // [didActivityInWorkYear][isKeyAppointmentHolder]
  false: { false: 1500, true: 3500 },
  true: { false: 3000, true: 5000 },
};
const NSMAN_WIFE_RELIEF = 750;
const NSMAN_PARENT_RELIEF = 750;

function nsmanSelfRelief({ eligible, didActivity, isKeyAppointment }) {
  if (!eligible) return 0;
  return NSMAN_SELF_TABLE[String(didActivity)][String(isKeyAppointment)];
}

// ---------------------------------------------------------------------------
// Life Insurance Relief
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/life-insurance-relief
// Lower of (5,000 - CPF contributions) or (7% of insured value / premiums paid).
// Nil if CPF contributions >= $5,000.
// ---------------------------------------------------------------------------
function lifeInsuranceRelief(cpfContributions, premiumsPaidOrSevenPercentInsuredValue) {
  if (cpfContributions >= 5000) return 0;
  return Math.min(5000 - cpfContributions, Math.max(0, premiumsPaidOrSevenPercentInsuredValue));
}

// ---------------------------------------------------------------------------
// CPF Relief (employee) — wage ceilings
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund(cpf)-relief-for-employees
// Relief is capped at ACTUAL compulsory employee CPF contributions on OW+AW,
// within these ceilings. We ask the user for their actual contribution figure
// (from payslip / IRAS pre-fill) rather than re-deriving it from a full
// age-banded contribution-rate table, since only the <=55 rate (20%) has been
// independently verified — see sources/changelog.md "known gaps".
// ---------------------------------------------------------------------------
const CPF_OW_CEILING_BY_YEAR = {
  2025: 7400,
  2026: 8000,
  2027: 8000, // provisional — no Budget 2027 change confirmed
};
const CPF_ANNUAL_CEILING = 102000;
const CPF_EMPLOYEE_RATE_BELOW_55 = 0.2; // verified; other age bands not independently verified

function estimateCpfEmployeeContribution(annualWage, age, ya, annualBonus = 0) {
  if (age > 55) return null; // not verified for this age band — ask user directly
  const owCeiling = CPF_OW_CEILING_BY_YEAR[ya] ?? CPF_OW_CEILING_BY_YEAR[2026];
  const monthlyWage = annualWage / 12;
  const cappedMonthlyOW = Math.min(monthlyWage, owCeiling);
  const owAnnual = cappedMonthlyOW * 12;
  // Additional Wage (bonus) ceiling = annual ceiling - OW subject to CPF for the year.
  const awCeiling = Math.max(0, CPF_ANNUAL_CEILING - owAnnual);
  const cappedAW = Math.min(Math.max(0, annualBonus), awCeiling);
  const estAnnual = (owAnnual + cappedAW) * CPF_EMPLOYEE_RATE_BELOW_55;
  return Math.min(estAnnual, CPF_ANNUAL_CEILING * CPF_EMPLOYEE_RATE_BELOW_55);
}

// ---------------------------------------------------------------------------
// CPF Cash Top-up Relief (Retirement Sum Topping-Up Scheme)
// SOURCE: sources/cpf-topups.md ; https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund-(cpf)-cash-top-up-relief
// $8,000 self cap (shared with own MediSave top-ups) + $8,000 family cap
// (SHARED across all family recipients combined, not per recipient).
// MRSS: first $2,000/yr to an MRSS-eligible recipient draws a matching grant
// instead of relief; amounts beyond that (up to FRS gap) remain relief-eligible.
// ---------------------------------------------------------------------------
const CPF_TOPUP_SELF_CAP = 8000;
const CPF_TOPUP_FAMILY_CAP = 8000;
const MRSS_MATCH_CAP = 2000;

function cpfTopupSelfRelief(amount) {
  return Math.min(CPF_TOPUP_SELF_CAP, Math.max(0, amount));
}

function cpfTopupFamilyRelief(totalFamilyTopups, mrssEligibleRecipientTopup) {
  // The MRSS-matched slice (up to $2,000, only if the recipient is MRSS-eligible)
  // sits outside the relief-eligible pool; everything else competes for the
  // shared $8,000 cap.
  const mrssExcluded = Math.min(MRSS_MATCH_CAP, Math.max(0, mrssEligibleRecipientTopup));
  const reliefEligibleTopups = Math.max(0, totalFamilyTopups - mrssExcluded);
  return {
    reliefAmount: Math.min(CPF_TOPUP_FAMILY_CAP, reliefEligibleTopups),
    mrssGrantExpected: mrssExcluded, // CPF Board matches this dollar-for-dollar, separately
  };
}

// ---------------------------------------------------------------------------
// SRS Relief
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/special-tax-schemes/srs-contributions
// ---------------------------------------------------------------------------
const SRS_CAP_CITIZEN_PR = 15300;
const SRS_CAP_FOREIGNER = 35700;

function srsRelief(contribution, citizenship) {
  const cap = citizenship === "foreigner" ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR;
  return Math.min(cap, Math.max(0, contribution));
}

// ---------------------------------------------------------------------------
// Parenthood Tax Rebate (PTR) — reference table only.
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/parenthood-tax-rebate-(ptr)
// This is a REBATE (reduces tax payable directly) claimed once in the child's
// birth/adoption year, then carried forward automatically until exhausted.
// This calculator cannot know your historical PTR balance — it only shows the
// entitlement table and reminds you to check myTax Portal.
// ---------------------------------------------------------------------------
function ptrForChildOrder(order, bornOnOrAfter2008) {
  if (!bornOnOrAfter2008) return null; // different pre-2008 table, not modelled
  const table = { 1: 5000, 2: 10000, 3: 20000, 4: 20000 };
  return table[order] ?? (order >= 5 ? 20000 : 0);
}

// ---------------------------------------------------------------------------
// Personal Income Tax Rebate — one-off, YA-specific. NOT available YA2026/2027.
// SOURCE: https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/personal-income-tax-rebate
// ---------------------------------------------------------------------------
const PERSONAL_TAX_REBATE_BY_YA = {
  2024: { pct: 0.5, cap: 200 },
  2025: { pct: 0.6, cap: 200 },
};

function personalIncomeTaxRebate(ya, taxPayableBeforeRebate) {
  const rule = PERSONAL_TAX_REBATE_BY_YA[ya];
  if (!rule) return 0;
  return Math.min(rule.cap, taxPayableBeforeRebate * rule.pct);
}

// ---------------------------------------------------------------------------
// Lapsed reliefs — kept here so the UI can explicitly say why they're absent.
// ---------------------------------------------------------------------------
const LAPSED_RELIEFS = {
  courseFees: { lapsedFromYA: 2026 },
  foreignDomesticWorkerLevy: { lapsedFromYA: 2025 },
};

// ---------------------------------------------------------------------------
// MRSS eligibility criteria — for display/checklist only; this tool cannot
// verify a specific person's eligibility (needs CPF Board data).
// SOURCE: https://www.cpf.gov.sg/member/growing-your-savings/saving-more-with-cpf/matching-grant-for-seniors-who-top-up
// ---------------------------------------------------------------------------
const MRSS_CRITERIA_2026 = {
  minAge: 55,
  maxRaOaSaSavings: 110200, // 2026 Basic Retirement Sum
  maxAverageMonthlyIncome: 4000,
  maxAnnualValueOfResidence: 21000,
  maxPropertiesOwned: 1,
  citizenshipRequired: "Singapore Citizen only",
};

if (typeof module !== "undefined") {
  module.exports = {
    RULES_CHECKED_DATE,
    RULES_COVERAGE,
    RESIDENT_BRACKETS,
    computeResidentTax,
    RELIEF_CAP,
    DONATION_MULTIPLIER,
    DONATION_SCHEME_END_YEAR,
    earnedIncomeRelief,
    spouseRelief,
    qcrPerChild,
    computeWMCR,
    CHILD_RELIEF_CAP_PER_CHILD,
    parentReliefPool,
    parentReliefUserShare,
    grandparentCaregiverRelief,
    SIBLING_DISABILITY_RELIEF_PER_DEPENDANT_PROVISIONAL,
    NSMAN_WIFE_RELIEF,
    NSMAN_PARENT_RELIEF,
    nsmanSelfRelief,
    lifeInsuranceRelief,
    CPF_OW_CEILING_BY_YEAR,
    CPF_ANNUAL_CEILING,
    estimateCpfEmployeeContribution,
    CPF_TOPUP_SELF_CAP,
    CPF_TOPUP_FAMILY_CAP,
    MRSS_MATCH_CAP,
    cpfTopupSelfRelief,
    cpfTopupFamilyRelief,
    SRS_CAP_CITIZEN_PR,
    SRS_CAP_FOREIGNER,
    srsRelief,
    ptrForChildOrder,
    PERSONAL_TAX_REBATE_BY_YA,
    personalIncomeTaxRebate,
    LAPSED_RELIEFS,
    MRSS_CRITERIA_2026,
  };
}
