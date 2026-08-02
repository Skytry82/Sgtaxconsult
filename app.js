/* Singapore Personal Tax Consultant — wizard + results UI. Vanilla JS, no build step. */

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  ya: 2027,
  citizenship: "citizen",
  age: 44,
  maritalStatus: "married",
  isWorkingMother: false,
  earnedIncome: 0,
  otherTaxableIncome: 0,

  spouseClaim: false,
  spouseHasDisability: false,
  spouseIncome: 0,

  children: [],

  parentDependants: [],

  gcrClaim: false,
  gcrCaregiverIncome: 0,

  siblingDisabilityDependants: [],

  nsmanSelfStatus: "none", // "none" | "excludedRegular" | "eligible"
  nsmanDidActivity: false,
  nsmanKeyAppointment: false,
  nsmanDisciplinaryOffence: false,
  nsmanWifeClaim: false,
  nsmanParentClaim: false,

  cpfContributionMode: "estimate",
  cpfActual: 0,
  annualBonus: 0,

  lifeInsurancePremiums: 0,

  srsAlreadyContributed: 0,
  cpfTopupSelfAlready: 0,
  cpfTopupFamilyAlready: 0,
  mrssEligibleFamilyTopupAlready: 0,

  donations: 0,

  knownPtrBalance: 0,
};

let currentStep = 0;
let showingResults = false;

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  (Array.isArray(children) ? children : [children]).forEach((c) => {
    if (c === null || c === undefined) return;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  });
  return node;
}

function currency(n) {
  const v = Math.round((n || 0) * 100) / 100;
  return "$" + v.toLocaleString("en-SG", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function field(labelText, inputNode, helpText) {
  const label = el("label", { class: "field" }, [
    el("span", { class: "label-text" }, labelText),
    inputNode,
  ]);
  if (helpText) label.appendChild(el("span", { class: "field-help" }, helpText));
  return label;
}

function numberInput(value, onChange, opts = {}) {
  const input = el("input", { type: "number", min: opts.min ?? "0", step: opts.step ?? "1" });
  input.value = value;
  input.addEventListener("input", () => onChange(Number(input.value) || 0));
  return input;
}

function selectInput(value, options, onChange) {
  const select = el("select", {});
  options.forEach((opt) => {
    const o = el("option", { value: opt.value }, opt.label);
    if (opt.value === value) o.setAttribute("selected", "selected");
    select.appendChild(o);
  });
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function checkboxRow(labelText, checked, onChange) {
  const input = el("input", { type: "checkbox" });
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  return el("label", { class: "checkbox-row" }, [input, labelText]);
}

function radioGroup(name, value, options, onChange) {
  const group = el("div", { class: "radio-group" });
  options.forEach((opt) => {
    const input = el("input", { type: "radio", name });
    input.checked = value === opt.value;
    input.addEventListener("change", () => { if (input.checked) onChange(opt.value); });
    const label = el("label", {}, [input, el("span", {}, opt.label)]);
    group.appendChild(label);
  });
  return group;
}

// ---------------------------------------------------------------------------
// Step definitions
// ---------------------------------------------------------------------------
const STEPS = [
  { title: "Year & profile", render: renderStepYearProfile },
  { title: "Income & CPF", render: renderStepIncome },
  { title: "Children", render: renderStepChildren },
  { title: "Parents / grandparents you support", render: renderStepParentDependants },
  { title: "Caregiving & siblings", render: renderStepCaregiving },
  { title: "National Service", render: renderStepNSman },
  { title: "Insurance & donations", render: renderStepInsuranceDonations },
  { title: "SRS & CPF top-ups already made", render: renderStepTopups },
];

function renderStepYearProfile(container) {
  container.appendChild(el("h2", { class: "step-title" }, "When, and who are you?"));
  container.appendChild(el("p", { class: "help" },
    "Income earned in a calendar year is assessed in the following Year of Assessment (YA). E.g. income earned in 2026 is assessed in YA 2027."
  ));

  container.appendChild(field("Year of Assessment",
    selectInput(String(state.ya), [
      { value: "2025", label: "YA 2025 (income earned in 2024)" },
      { value: "2026", label: "YA 2026 (income earned in 2025)" },
      { value: "2027", label: "YA 2027 (income earned in 2026) — provisional figures" },
    ], (v) => { state.ya = Number(v); }),
    state.ya === 2027 ? "YA 2027 amounts are not yet published by IRAS — this tool uses YA 2026 figures as a provisional placeholder." : null
  ));

  container.appendChild(field("Citizenship / residency",
    selectInput(state.citizenship, [
      { value: "citizen", label: "Singapore Citizen" },
      { value: "pr", label: "Singapore Permanent Resident" },
      { value: "foreigner", label: "Foreigner (tax resident)" },
    ], (v) => { state.citizenship = v; }),
    "This tool assumes you are a Singapore tax resident for the year (183+ days, or SC/PR residing here). Non-resident tax treatment is not covered."
  ));

  container.appendChild(field("Your age as of 31 Dec of the income year",
    numberInput(state.age, (v) => { state.age = v; })
  ));

  container.appendChild(field("Marital status",
    selectInput(state.maritalStatus, [
      { value: "single", label: "Single" },
      { value: "married", label: "Married" },
      { value: "divorced", label: "Divorced" },
      { value: "widowed", label: "Widowed" },
    ], (v) => { state.maritalStatus = v; })
  ));

  if (state.maritalStatus !== "single") {
    container.appendChild(checkboxRow(
      "I am a working mother (I have taxable earned income and want to check Working Mother's Child Relief / Grandparent Caregiver Relief)",
      state.isWorkingMother,
      (v) => { state.isWorkingMother = v; }
    ));
  } else {
    state.isWorkingMother = false;
  }
}

function renderStepIncome(container) {
  container.appendChild(el("h2", { class: "step-title" }, "Income & CPF"));

  container.appendChild(field("Taxable earned income for the year (employment/pension/trade, after allowable expenses)",
    numberInput(state.earnedIncome, (v) => { state.earnedIncome = v; })
  ));

  container.appendChild(field("Other taxable income (rental, investment, director's fees, etc. — enter 0 if none)",
    numberInput(state.otherTaxableIncome, (v) => { state.otherTaxableIncome = v; })
  ));

  if (state.maritalStatus === "married") {
    container.appendChild(el("div", { class: "section-title" }, "Spouse Relief"));
    container.appendChild(checkboxRow("I support/live with my spouse and want to claim Spouse Relief", state.spouseClaim, (v) => { state.spouseClaim = v; rerenderCurrentStep(); }));
    if (state.spouseClaim) {
      container.appendChild(checkboxRow("My spouse is physically disabled / mentally impaired (Spouse Relief (Disability), $5,500 instead of $2,000)", state.spouseHasDisability, (v) => { state.spouseHasDisability = v; rerenderCurrentStep(); }));
      if (!state.spouseHasDisability) {
        container.appendChild(field("Spouse's annual income (incl. bank interest/dividends/pension, excl. CPF payouts)",
          numberInput(state.spouseIncome, (v) => { state.spouseIncome = v; }),
          "Must be ≤ $8,000 to qualify."));
      }
    }
  } else {
    state.spouseClaim = false;
  }

  container.appendChild(el("div", { class: "section-title" }, "CPF employee contribution"));
  container.appendChild(el("p", { class: "help" },
    "CPF Relief is capped at your actual compulsory employee CPF contribution. We can only verify the 20% employee rate for age ≤55 with the current $8,000/month wage ceiling — for other age bands, please enter your actual contribution (from your payslip or IRAS pre-fill)."
  ));

  container.appendChild(radioGroup("cpfMode", state.cpfContributionMode, [
    { value: "estimate", label: "Estimate it for me (age ≤55 only, standard employee CPF)" },
    { value: "actual", label: "I'll enter my actual annual employee CPF contribution" },
  ], (v) => { state.cpfContributionMode = v; rerenderCurrentStep(); }));

  if (state.cpfContributionMode === "actual" || state.age > 55) {
    container.appendChild(field("Your actual annual employee CPF contribution",
      numberInput(state.cpfActual, (v) => { state.cpfActual = v; })
    ));
  } else {
    container.appendChild(field("Annual bonus / other Additional Wage (AW) this year (enter 0 if none)",
      numberInput(state.annualBonus, (v) => { state.annualBonus = v; rerenderCurrentStep(); }),
      "Included in the estimate up to the AW ceiling (annual wage ceiling minus your OW subject to CPF)."
    ));
    const est = estimateCpfEmployeeContribution(state.earnedIncome, state.age, state.ya, state.annualBonus) || 0;
    container.appendChild(el("p", { class: "help" }, `Estimated: ${currency(est)} — 20% of (OW capped at $${CPF_OW_CEILING_BY_YEAR[state.ya] ?? CPF_OW_CEILING_BY_YEAR[2026]}/month × 12, plus bonus up to the AW ceiling), overall capped at the $102,000 annual wage ceiling. You can override this by switching to "I'll enter my actual contribution" above.`));
  }
}

function renderStepChildren(container) {
  container.appendChild(el("h2", { class: "step-title" }, "Children"));
  container.appendChild(el("p", { class: "help" }, "Add each child you're claiming Qualifying Child Relief for."));

  const list = el("div", {});
  state.children.forEach((child, idx) => {
    const card = el("div", { class: "dependant-card" });
    card.appendChild(el("button", { class: "remove-btn", type: "button", onclick: () => { state.children.splice(idx, 1); rerenderCurrentStep(); } }, "Remove"));
    card.appendChild(field("Birth year", numberInput(child.birthYear, (v) => { child.birthYear = v; }, { min: "1990" })));
    card.appendChild(checkboxRow("Singapore Citizen at birth (or within 12 months)", child.sgCitizen, (v) => { child.sgCitizen = v; }));
    card.appendChild(checkboxRow("Physically disabled / mentally impaired (Child Relief (Disability), $7,500 instead of $4,000)", child.disability, (v) => { child.disability = v; }));
    list.appendChild(card);
  });
  container.appendChild(list);
  container.appendChild(el("button", { class: "add-btn", type: "button", onclick: () => { state.children.push({ birthYear: 2018, sgCitizen: true, disability: false }); rerenderCurrentStep(); } }, "+ Add a child"));
}

function renderStepParentDependants(container) {
  container.appendChild(el("h2", { class: "step-title" }, "Parents / grandparents you support"));
  container.appendChild(el("p", { class: "help" },
    "Parent Relief is a POOL ($9,000, or $14,000 for disability, if the dependant lives with ANY qualifying claimant — otherwise $5,500 / $10,000) shared between everyone who claims on that dependant. Max 2 dependants."
  ));

  const list = el("div", {});
  state.parentDependants.forEach((dep, idx) => {
    const card = el("div", { class: "dependant-card" });
    card.appendChild(el("button", { class: "remove-btn", type: "button", onclick: () => { state.parentDependants.splice(idx, 1); rerenderCurrentStep(); } }, "Remove"));
    card.appendChild(field("Label (e.g. Mother, Father-in-law)", (() => {
      const i = el("input", { type: "text" }); i.value = dep.label; i.addEventListener("input", () => dep.label = i.value); return i;
    })()));
    card.appendChild(field("Dependant's age", numberInput(dep.dependantAge, (v) => { dep.dependantAge = v; })));
    card.appendChild(checkboxRow("Physically disabled / mentally impaired", dep.hasDisability, (v) => { dep.hasDisability = v; rerenderCurrentStep(); }));
    card.appendChild(field("Dependant's annual income (excl. CPF payouts) in the preceding year", numberInput(dep.dependantIncome, (v) => { dep.dependantIncome = v; }),
      dep.hasDisability ? "Income test doesn't apply for the disability variant." : "Must be ≤ $8,000 to qualify."));
    card.appendChild(checkboxRow("Dependant lives with ANY claimant (you, a sibling, etc.) — sets the pool to $9,000/$14,000 rather than $5,500/$10,000", dep.anyClaimantCoResident, (v) => { dep.anyClaimantCoResident = v; }));
    card.appendChild(checkboxRow("Dependant lives with YOU specifically", dep.userCoResident, (v) => { dep.userCoResident = v; rerenderCurrentStep(); }));
    if (!dep.userCoResident) {
      card.appendChild(checkboxRow("You personally spent ≥$2,000 supporting this dependant this year", dep.userSpent2000OrMore, (v) => { dep.userSpent2000OrMore = v; }));
    }
    card.appendChild(field("Your share of the pool (%) — agree this with any co-claimants", numberInput(dep.userSharePercent, (v) => { dep.userSharePercent = v; }, { min: "0" })));
    list.appendChild(card);
  });
  container.appendChild(list);
  container.appendChild(el("button", {
    class: "add-btn", type: "button", onclick: () => {
      if (state.parentDependants.length >= 2) { alert("Parent Relief allows a maximum of 2 dependants."); return; }
      state.parentDependants.push({ label: "", dependantAge: 60, hasDisability: false, dependantIncome: 0, anyClaimantCoResident: false, userCoResident: false, userSpent2000OrMore: false, userSharePercent: 100 });
      rerenderCurrentStep();
    }
  }, "+ Add a dependant"));
}

function renderStepCaregiving(container) {
  container.appendChild(el("h2", { class: "step-title" }, "Caregiving & siblings"));

  if (state.isWorkingMother) {
    container.appendChild(el("div", { class: "section-title" }, "Grandparent Caregiver Relief ($3,000)"));
    container.appendChild(checkboxRow("A grandparent (or step/adoptive) looked after my Singapore Citizen child (≤12, or any age if disabled) in Singapore this year", state.gcrClaim, (v) => { state.gcrClaim = v; rerenderCurrentStep(); }));
    if (state.gcrClaim) {
      container.appendChild(field("Caregiver's annual income from trade/business/employment", numberInput(state.gcrCaregiverIncome, (v) => { state.gcrCaregiverIncome = v; }),
        "Must be ≤ $8,000 to qualify."));
    }
  } else {
    container.appendChild(el("p", { class: "help" }, "Grandparent Caregiver Relief only applies to working mothers — skip this section (set in Step 1)."));
  }

  container.appendChild(el("div", { class: "section-title" }, "Sibling Relief (Disability)"));
  container.appendChild(el("p", { class: "help" }, "The $5,500 figure here is carried over from an older IRAS infographic and hasn't been independently re-verified against a live page — treat it as provisional and confirm before filing (see sources/changelog.md)."));
  const list = el("div", {});
  state.siblingDisabilityDependants.forEach((dep, idx) => {
    const card = el("div", { class: "dependant-card" });
    card.appendChild(el("button", { class: "remove-btn", type: "button", onclick: () => { state.siblingDisabilityDependants.splice(idx, 1); rerenderCurrentStep(); } }, "Remove"));
    card.appendChild(field("Label", (() => { const i = el("input", { type: "text" }); i.value = dep.label; i.addEventListener("input", () => dep.label = i.value); return i; })()));
    card.appendChild(checkboxRow("Living in Singapore", dep.livingInSg, (v) => { dep.livingInSg = v; }));
    card.appendChild(checkboxRow("You live in the same household", dep.coResident, (v) => { dep.coResident = v; }));
    if (!dep.coResident) container.appendChild(checkboxRow("You spent ≥$2,000 supporting them", dep.spent2000, (v) => { dep.spent2000 = v; }));
    list.appendChild(card);
  });
  container.appendChild(list);
  container.appendChild(el("button", { class: "add-btn", type: "button", onclick: () => { state.siblingDisabilityDependants.push({ label: "", livingInSg: true, coResident: false, spent2000: false }); rerenderCurrentStep(); } }, "+ Add a disabled sibling"));
}

function renderStepNSman(container) {
  container.appendChild(el("h2", { class: "step-title" }, "National Service"));

  container.appendChild(el("div", { class: "section-title" }, "NSman Self Relief"));
  container.appendChild(radioGroup("nsmanSelfStatus", state.nsmanSelfStatus, [
    { value: "none", label: "Not applicable to me" },
    { value: "eligible", label: "I completed full-time NS (or am deemed to have) and am not excluded — I may qualify for NSman Self Relief" },
    { value: "excludedRegular", label: "I am an active regular in MINDEF, the Singapore Police Force, Singapore Civil Defence Force, Central Narcotics Bureau, or Singapore Prison Service — I do NOT qualify" },
  ], (v) => { state.nsmanSelfStatus = v; rerenderCurrentStep(); }));

  if (state.nsmanSelfStatus === "eligible") {
    container.appendChild(checkboxRow("I performed NS activities (e.g. ICT) in the relevant work year (1 Apr – 31 Mar)", state.nsmanDidActivity, (v) => { state.nsmanDidActivity = v; }));
    container.appendChild(checkboxRow("I am an NS key command / staff appointment holder", state.nsmanKeyAppointment, (v) => { state.nsmanKeyAppointment = v; }));
    container.appendChild(checkboxRow("I have committed a disciplinary or criminal offence in the preceding work year", state.nsmanDisciplinaryOffence, (v) => { state.nsmanDisciplinaryOffence = v; rerenderCurrentStep(); }));
    if (state.nsmanDisciplinaryOffence) {
      container.appendChild(el("div", { class: "warning-box" }, [
        el("strong", {}, "Not eligible: "),
        "NSmen who have committed a disciplinary or criminal offence in the preceding work year are excluded from NSman Self Relief for that year.",
      ]));
    }
  } else if (state.nsmanSelfStatus === "excludedRegular") {
    container.appendChild(el("div", { class: "warning-box" }, [
      el("strong", {}, "Not eligible: "),
      "Regulars from MINDEF, the Singapore Police Force, Singapore Civil Defence Force, Central Narcotics Bureau, and the Singapore Prison Service are excluded from NSman Self Relief, regardless of any NS activities performed. This tool will show $0 for this relief.",
    ]));
  }

  container.appendChild(el("div", { class: "section-title" }, "NSman Wife / Parent Relief"));
  container.appendChild(checkboxRow("I qualify for NSman Wife Relief (I am the Singapore Citizen wife of an eligible NSman)", state.nsmanWifeClaim, (v) => { state.nsmanWifeClaim = v; }));
  container.appendChild(checkboxRow("I qualify for NSman Parent Relief (my child, born to me/step/adopted, is an eligible NSman)", state.nsmanParentClaim, (v) => { state.nsmanParentClaim = v; }));
}

function renderStepInsuranceDonations(container) {
  container.appendChild(el("h2", { class: "step-title" }, "Insurance & donations"));

  container.appendChild(field("Annual life insurance premiums paid on your own/spouse's (or, from YA2026, husband's from wife) policy",
    numberInput(state.lifeInsurancePremiums, (v) => { state.lifeInsurancePremiums = v; }),
    "Only counts if your CPF contributions are below $5,000/year — most employees with substantial salaries won't qualify."
  ));

  container.appendChild(field("Cash donations to an approved Institution of a Public Character (IPC) this year",
    numberInput(state.donations, (v) => { state.donations = v; }),
    "2.5× tax deduction, extended by Budget 2026 through 31 Dec 2029. Only approved IPCs qualify — check the recipient's status. This reduces net income, but you are still out-of-pocket overall; it's not a way to make money from giving."
  ));

  container.appendChild(el("div", { class: "warning-box" }, [
    el("strong", {}, "Lapsed reliefs: "),
    "Course Fees Relief lapsed from YA 2026. Foreign Domestic Worker Levy Relief lapsed from YA 2025. Neither is offered by this tool for those years onward.",
  ]));
}

function renderStepTopups(container) {
  container.appendChild(el("h2", { class: "step-title" }, "SRS & CPF top-ups already made this year"));
  container.appendChild(el("p", { class: "help" }, "Enter what you've already contributed. In the results, you'll be able to model additional contributions and see the tax trade-off before 31 Dec."));

  container.appendChild(field(`SRS contribution made (cap: ${currency(state.citizenship === "foreigner" ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR)})`,
    numberInput(state.srsAlreadyContributed, (v) => { state.srsAlreadyContributed = v; })));

  container.appendChild(field("CPF cash top-up to your OWN Special/Retirement Account (cap: $8,000, shared with own MediSave top-ups)",
    numberInput(state.cpfTopupSelfAlready, (v) => { state.cpfTopupSelfAlready = v; })));

  container.appendChild(field("CPF cash top-up to FAMILY MEMBERS' accounts, total across all recipients (cap: $8,000 combined)",
    numberInput(state.cpfTopupFamilyAlready, (v) => { state.cpfTopupFamilyAlready = v; })));

  container.appendChild(field("Of that family total, how much went to someone who is MRSS-eligible?",
    numberInput(state.mrssEligibleFamilyTopupAlready, (v) => { state.mrssEligibleFamilyTopupAlready = v; }),
    "Up to $2,000/year to an MRSS-eligible recipient draws a government matching grant instead of tax relief. Check eligibility via the CPF MRSS checker — don't assume from age alone (income, property, and savings tests also apply)."
  ));

  container.appendChild(field("Any known unutilised Parenthood Tax Rebate (PTR) balance (check myTax Portal — leave 0 if none/fully used)",
    numberInput(state.knownPtrBalance, (v) => { state.knownPtrBalance = v; }),
    "PTR is a rebate (cuts tax payable directly) carried forward automatically until used up. This tool can't know your history — only what you enter here."
  ));
}

// ---------------------------------------------------------------------------
// Wizard chrome
// ---------------------------------------------------------------------------
function renderProgress() {
  const bar = document.getElementById("progress");
  bar.innerHTML = "";
  const total = STEPS.length;
  for (let i = 0; i < total; i++) {
    const dot = el("div", { class: "dot" + (i < currentStep || showingResults ? " done" : i === currentStep ? " current" : "") });
    bar.appendChild(dot);
  }
}

function rerenderCurrentStep() {
  const wizard = document.getElementById("wizard");
  wizard.innerHTML = "";
  if (showingResults) {
    renderResults(wizard);
  } else {
    const panel = el("div", { class: "panel step active" });
    STEPS[currentStep].render(panel);
    wizard.appendChild(panel);
  }
  renderProgress();
  document.getElementById("btnBack").disabled = currentStep === 0 && !showingResults;
  document.getElementById("btnNext").textContent = showingResults ? "Start over" : (currentStep === STEPS.length - 1 ? "See my results" : "Next");
}

document.getElementById("btnNext").addEventListener("click", () => {
  if (showingResults) {
    showingResults = false;
    currentStep = 0;
    rerenderCurrentStep();
    return;
  }
  if (currentStep === STEPS.length - 1) {
    showingResults = true;
  } else {
    currentStep++;
  }
  rerenderCurrentStep();
  window.scrollTo(0, 0);
});

document.getElementById("btnBack").addEventListener("click", () => {
  if (showingResults) { showingResults = false; rerenderCurrentStep(); return; }
  if (currentStep > 0) currentStep--;
  rerenderCurrentStep();
  window.scrollTo(0, 0);
});

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
function computeAllReliefs(extra = {}) {
  const cpfContribution = state.cpfContributionMode === "estimate" && state.age <= 55
    ? (extra.cpfOverride ?? estimateCpfEmployeeContribution(state.earnedIncome, state.age, state.ya, state.annualBonus) ?? 0)
    : state.cpfActual;

  const reliefs = [];

  const eir = earnedIncomeRelief(state.age, state.earnedIncome, false);
  reliefs.push({ name: "Earned Income Relief", amount: eir, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/earned-income-relief" });

  const sr = spouseRelief({ claim: state.spouseClaim, spouseHasDisability: state.spouseHasDisability, spouseIncome: state.spouseIncome });
  reliefs.push({ name: "Spouse Relief" + (state.spouseHasDisability ? " (Disability)" : ""), amount: sr, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/spouse-relief-spouse-relief-(disability)" });

  let qcrTotal = 0;
  const wmcr = computeWMCR(state.children, state.isWorkingMother, state.earnedIncome);
  state.children.forEach((c, i) => {
    const base = qcrPerChild(c);
    const wmcrForThis = wmcr.perChild.find((w) => w.idx === i)?.wmcr ?? 0;
    const combined = Math.min(base + wmcrForThis, CHILD_RELIEF_CAP_PER_CHILD);
    qcrTotal += combined;
  });
  reliefs.push({ name: `Qualifying Child Relief${state.isWorkingMother ? " + WMCR" : ""} (${state.children.length} child${state.children.length === 1 ? "" : "ren"})`, amount: qcrTotal, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/qualifying-child-relief-(qcr)-child-relief-(disability)" });

  let parentTotal = 0;
  const parentDetails = [];
  state.parentDependants.forEach((dep) => {
    const r = parentReliefUserShare(dep);
    parentDetails.push({ label: dep.label || "Dependant", ...r });
    if (r.qualifies) parentTotal += r.amount;
  });
  reliefs.push({ name: "Parent Relief (your share)", amount: parentTotal, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/parent-relief-handicapped-parent-relief", details: parentDetails });

  const gcr = grandparentCaregiverRelief({ claim: state.gcrClaim, isWorkingMother: state.isWorkingMother, caregiverIncome: state.gcrCaregiverIncome });
  reliefs.push({ name: "Grandparent Caregiver Relief", amount: gcr, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/grandparent-caregiver-relief" });

  let siblingTotal = 0;
  state.siblingDisabilityDependants.forEach((dep) => {
    if (dep.livingInSg && (dep.coResident || dep.spent2000)) siblingTotal += SIBLING_DISABILITY_RELIEF_PER_DEPENDANT_PROVISIONAL;
  });
  reliefs.push({ name: "Sibling Relief (Disability) — provisional figure", amount: siblingTotal, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs" });

  const nsSelfIsEligible = state.nsmanSelfStatus === "eligible" && !state.nsmanDisciplinaryOffence;
  const nsSelf = nsmanSelfRelief({ eligible: nsSelfIsEligible, didActivity: state.nsmanDidActivity, isKeyAppointment: state.nsmanKeyAppointment });
  const nsWife = state.nsmanWifeClaim ? NSMAN_WIFE_RELIEF : 0;
  const nsParent = state.nsmanParentClaim ? NSMAN_PARENT_RELIEF : 0;
  reliefs.push({ name: "NSman Relief (Self/Wife/Parent)", amount: nsSelf + nsWife + nsParent, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/nsman-relief-(self-wife-and-parent)" });

  const lir = lifeInsuranceRelief(cpfContribution, state.lifeInsurancePremiums);
  reliefs.push({ name: "Life Insurance Relief", amount: lir, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/life-insurance-relief" });

  reliefs.push({ name: "CPF Relief (employee)", amount: cpfContribution, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund(cpf)-relief-for-employees" });

  const srsAmt = srsRelief((extra.srsOverride ?? state.srsAlreadyContributed), state.citizenship);
  reliefs.push({ name: "SRS Relief", amount: srsAmt, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/special-tax-schemes/srs-contributions" });

  const cpfSelfAmt = cpfTopupSelfRelief(extra.cpfSelfTopupOverride ?? state.cpfTopupSelfAlready);
  reliefs.push({ name: "CPF Cash Top-up Relief (self)", amount: cpfSelfAmt, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund-(cpf)-cash-top-up-relief" });

  const famTopupTotal = extra.cpfFamilyTopupOverride ?? state.cpfTopupFamilyAlready;
  const famMrssTopup = extra.cpfFamilyMrssOverride ?? state.mrssEligibleFamilyTopupAlready;
  const cpfFam = cpfTopupFamilyRelief(famTopupTotal, famMrssTopup);
  reliefs.push({ name: "CPF Cash Top-up Relief (family)", amount: cpfFam.reliefAmount, url: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund-(cpf)-cash-top-up-relief", extra: cpfFam.mrssGrantExpected > 0 ? `+ ${currency(cpfFam.mrssGrantExpected)} MRSS grant expected (not a tax relief)` : null });

  const rawTotal = reliefs.reduce((s, r) => s + r.amount, 0);
  const cappedTotal = Math.min(rawTotal, RELIEF_CAP);

  return { reliefs, rawTotal, cappedTotal, parentDetails, cpfFam };
}

function computeTaxSummary(extra = {}) {
  const donations = extra.donationsOverride ?? state.donations;
  const donationDeduction = donations * DONATION_MULTIPLIER;
  const grossIncome = state.earnedIncome + state.otherTaxableIncome;
  const assessableIncome = Math.max(0, grossIncome - donationDeduction);

  const { reliefs, rawTotal, cappedTotal, parentDetails, cpfFam } = computeAllReliefs(extra);
  const chargeableIncome = Math.max(0, assessableIncome - cappedTotal);
  const { tax: taxBeforeRebates, marginalRate } = computeResidentTax(chargeableIncome);

  const personalRebate = personalIncomeTaxRebate(state.ya, taxBeforeRebates);
  const ptrApplied = Math.min(state.knownPtrBalance, Math.max(0, taxBeforeRebates - personalRebate));
  const taxPayable = Math.max(0, taxBeforeRebates - personalRebate - ptrApplied);

  return { grossIncome, donationDeduction, assessableIncome, reliefs, rawTotal, cappedTotal, chargeableIncome, taxBeforeRebates, marginalRate, personalRebate, ptrApplied, taxPayable, parentDetails, cpfFam };
}

function renderResults(container) {
  const summary = computeTaxSummary();

  container.appendChild(el("h2", { class: "step-title" }, "Your results — assumptions first"));
  container.appendChild(el("div", { class: "warning-box" }, [
    el("strong", {}, "Read before the numbers: "),
    `YA ${state.ya} figures ${state.ya >= 2027 ? "are provisional — IRAS has not published YA " + state.ya + " amounts yet, Budget " + state.ya + " (~Feb " + state.ya + ") may change them, and " : ""}assume you are a Singapore tax resident. This tool does not invent numbers: every relief above is capped by the rule from the official source shown, and several figures (Sibling Relief amount, CPF contribution for ages 55+) are flagged where they haven't been independently re-verified.`,
  ]));

  // Summary stats
  const stats = el("div", { class: "result-summary" });
  stats.appendChild(statBox("Assessable income", currency(summary.assessableIncome)));
  stats.appendChild(statBox("Total reliefs claimed", currency(summary.cappedTotal)));
  stats.appendChild(statBox("Chargeable income", currency(summary.chargeableIncome)));
  stats.appendChild(statBox("Tax payable", currency(summary.taxPayable), true));
  stats.appendChild(statBox("Marginal rate", (summary.marginalRate * 100).toFixed(1) + "%"));
  container.appendChild(stats);

  // Relief cap bar
  const capPct = Math.min(100, (summary.rawTotal / RELIEF_CAP) * 100);
  container.appendChild(el("div", { class: "section-title" }, "$80,000 personal relief cap"));
  container.appendChild(el("div", { class: "cap-bar" }, [el("div", { class: "cap-bar-fill" + (summary.rawTotal > RELIEF_CAP ? " over" : ""), style: `width:${capPct}%` })]));
  container.appendChild(el("p", { class: "help" }, `${currency(summary.rawTotal)} of reliefs claimed against the $80,000 cap` + (summary.rawTotal > RELIEF_CAP ? ` — ${currency(summary.rawTotal - RELIEF_CAP)} is being wasted, it earns no relief.` : ` (${currency(RELIEF_CAP - summary.rawTotal)} headroom remaining).`)));

  // Relief table
  container.appendChild(el("div", { class: "section-title" }, "Reliefs"));
  const table = el("table", { class: "relief-table" });
  table.appendChild(el("thead", {}, el("tr", {}, [el("th", {}, "Relief"), el("th", {}, "Amount"), el("th", {}, "Source")])));
  const tbody = el("tbody", {});
  summary.reliefs.forEach((r) => {
    const row = el("tr", { class: r.amount === 0 ? "zero" : "" }, [
      el("td", {}, r.name + (r.extra ? " " + r.extra : "")),
      el("td", { class: "amount" }, currency(r.amount)),
      el("td", { class: "source-link" }, el("a", { href: r.url, target: "_blank", rel: "noopener" }, "IRAS ↗")),
    ]);
    tbody.appendChild(row);
  });
  tbody.appendChild(el("tr", { class: "total" }, [el("td", {}, "Total (before $80,000 cap)"), el("td", { class: "amount" }, currency(summary.rawTotal)), el("td", {})]));
  table.appendChild(tbody);
  container.appendChild(table);

  // Rebates
  container.appendChild(el("div", { class: "section-title" }, "Rebates (reduce tax payable directly)"));
  const rebateTable = el("table", { class: "relief-table" });
  rebateTable.appendChild(el("tbody", {}, [
    el("tr", { class: summary.personalRebate === 0 ? "zero" : "" }, [
      el("td", {}, "Personal Income Tax Rebate"),
      el("td", { class: "amount" }, currency(summary.personalRebate)),
      el("td", { class: "source-link" }, el("a", { href: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/personal-income-tax-rebate", target: "_blank" }, "IRAS ↗")),
    ]),
    el("tr", { class: summary.ptrApplied === 0 ? "zero" : "" }, [
      el("td", {}, "Parenthood Tax Rebate (from balance you entered)"),
      el("td", { class: "amount" }, currency(summary.ptrApplied)),
      el("td", { class: "source-link" }, el("a", { href: "https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/parenthood-tax-rebate-(ptr)", target: "_blank" }, "IRAS ↗")),
    ]),
  ]));
  container.appendChild(rebateTable);
  if (state.ya >= 2026) {
    container.appendChild(el("p", { class: "help" }, "No Personal Income Tax Rebate has been announced for YA 2026 or 2027 — it was only granted for YA 2024 (50%, capped $200) and YA 2025 (60%, capped $200)."));
  }

  renderExploreOptions(container, summary);

  container.appendChild(el("div", { class: "section-title" }, "Confirm with IRAS or a professional"));
  container.appendChild(el("p", { class: "help" },
    "This is educational information generated from official IRAS/CPF Board rules, not tax-agent advice. It will not help you omit income, backdate transactions, fabricate expenses, or claim a relief without meeting its conditions. Verify final figures — especially YA " + state.ya + " amounts, the Sibling Relief figure, and your CPF contribution rate — before filing, and consult IRAS or a tax professional for anything unusual (overseas income, trusts, audits, disputes)."
  ));
}

function statBox(label, value, primary) {
  return el("div", { class: "stat" }, [
    el("div", { class: "value", style: primary ? "color:var(--accent)" : "" }, value),
    el("div", { class: "label" }, label),
  ]);
}

// ---------------------------------------------------------------------------
// "Explore your options" — interactive trade-off calculator
// ---------------------------------------------------------------------------
function renderExploreOptions(container, baseline) {
  container.appendChild(el("div", { class: "section-title" }, "Explore your options to reduce tax further"));
  container.appendChild(el("p", { class: "help" },
    "Model additional SRS contributions and CPF top-ups before 31 Dec. These figures update live so you can see the exact trade-off before committing real cash."
  ));

  const srsCap = state.citizenship === "foreigner" ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR;
  const srsRoom = Math.max(0, srsCap - state.srsAlreadyContributed);
  const cpfSelfRoom = Math.max(0, CPF_TOPUP_SELF_CAP - state.cpfTopupSelfAlready);
  const cpfFamRoom = Math.max(0, CPF_TOPUP_FAMILY_CAP - state.cpfTopupFamilyAlready);

  const model = { extraSrs: 0, extraCpfSelf: 0, extraCpfFamily: 0, extraCpfFamilyMrss: 0 };

  const panel = el("div", {});
  const outputBox = el("div", {});

  function slider(labelText, max, key, helpText) {
    const value = el("span", { class: "slider-value" }, currency(0));
    const range = el("input", { type: "range", min: "0", max: String(Math.max(0, Math.round(max))), step: "100" });
    range.value = "0";
    range.addEventListener("input", () => {
      model[key] = Number(range.value);
      value.textContent = currency(model[key]);
      updateOutput();
    });
    const row = el("div", { class: "slider-row" }, [range, value]);
    return field(labelText, row, helpText);
  }

  panel.appendChild(slider(`Additional SRS contribution (room: ${currency(srsRoom)})`, srsRoom, "extraSrs"));
  panel.appendChild(slider(`Additional CPF top-up — your own SA/RA (room: ${currency(cpfSelfRoom)})`, cpfSelfRoom, "extraCpfSelf",
    "Only generates relief if your SA/RA is currently below the Full Retirement Sum — check your balance before committing."));
  panel.appendChild(slider(`Additional CPF top-up — family members combined (room: ${currency(cpfFamRoom)})`, cpfFamRoom, "extraCpfFamily",
    "Shared cap across ALL family recipients — splitting between two people doesn't raise this ceiling."));

  const mrssRow = el("div", { class: "slider-row" });
  const mrssCheckbox = el("input", { type: "checkbox" });
  mrssCheckbox.addEventListener("change", () => { model.extraCpfFamilyMrss = mrssCheckbox.checked ? Math.min(2000, model.extraCpfFamily) : 0; updateOutput(); });
  mrssRow.appendChild(mrssCheckbox);
  mrssRow.appendChild(el("span", {}, " Up to $2,000 of the family top-up above is going to an MRSS-eligible recipient (grant instead of relief on that slice)"));
  panel.appendChild(mrssRow);

  container.appendChild(panel);
  container.appendChild(outputBox);

  function updateOutput() {
    const withExtras = computeTaxSummary({
      srsOverride: state.srsAlreadyContributed + model.extraSrs,
      cpfSelfTopupOverride: state.cpfTopupSelfAlready + model.extraCpfSelf,
      cpfFamilyTopupOverride: state.cpfTopupFamilyAlready + model.extraCpfFamily,
      cpfFamilyMrssOverride: state.mrssEligibleFamilyTopupAlready + model.extraCpfFamilyMrss,
    });

    const totalCashOut = model.extraSrs + model.extraCpfSelf + model.extraCpfFamily;
    const taxSaved = baseline.taxPayable - withExtras.taxPayable;
    const netCost = totalCashOut - taxSaved;
    const overCap = withExtras.rawTotal > RELIEF_CAP;

    outputBox.innerHTML = "";

    const t = el("table", { class: "tradeoff-table" });
    t.appendChild(el("tbody", {}, [
      row2("Total cash committed", currency(totalCashOut)),
      row2("New tax payable", currency(withExtras.taxPayable)),
      row2("Tax saved", currency(taxSaved)),
      row2("Net cost (cash out − tax saved)", currency(netCost)),
      row2("Effective return on cash locked up", totalCashOut > 0 ? ((taxSaved / totalCashOut) * 100).toFixed(1) + "%" : "—"),
    ]));
    outputBox.appendChild(t);

    if (overCap) {
      outputBox.appendChild(el("div", { class: "warning-box" }, [
        el("strong", {}, "Over the $80,000 relief cap: "),
        `${currency(withExtras.rawTotal - RELIEF_CAP)} of this combination earns no relief at all. Reduce one of the sliders.`,
      ]));
    }

    if (model.extraCpfFamilyMrss > 0) {
      outputBox.appendChild(el("p", { class: "help" }, `Plus ${currency(model.extraCpfFamilyMrss)} MRSS matching grant expected for the recipient (separate from your tax relief — confirm their eligibility first via the CPF MRSS checker).`));
    }

    outputBox.appendChild(el("div", { class: "warning-box" }, [
      el("strong", {}, "Liquidity: "),
      "SRS is locked until your prescribed retirement age (currently 63) — early withdrawal is 100% taxable plus a 5% penalty. CPF top-ups are locked permanently with no withdrawal mechanism. Only commit money you had already set aside for retirement; don't reduce your emergency buffer for this. If you fund SRS, invest it — idle SRS cash earns about 0.05% and can lose to inflation over a multi-decade lock-up.",
    ]));
  }

  function row2(label, value) {
    return el("tr", {}, [el("td", {}, label), el("td", { class: "num" }, value)]);
  }

  updateOutput();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
rerenderCurrentStep();
