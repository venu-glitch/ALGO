# ALGO DETOX Beta & User-Study Protocol (Draft — Not IRB-Reviewed)

> **Status & Honest Boundaries:** This is a **draft study protocol** for an open-source private beta and future empirical evaluation of **ALGO DETOX** (Chrome desktop + YouTube Home & Shorts MVP). **No Institutional Review Board (IRB) approval has been obtained yet**, and **no population-level validity or independent research-lab accreditation is claimed** until human-subjects review and empirical data collection are completed.

**Version:** 1.2 (Aligned with ALGO DETOX v8.2.2)

---

## 1. Study Scope & Research Questions

- **Supported Surface:** Chrome desktop browser + YouTube Home (`https://www.youtube.com/`) and YouTube Shorts (`https://www.youtube.com/shorts/*`).
- **Focus Languages:** English, Telugu, and Hindi.
- **RQ1 (Perceived Control & Feed Intent Match):** Does declaring explicit Genre × Language × Region profiles and ranking modes (**Focused / Balanced / Diverse**) improve Day-14 perceived feed-intent match vs. Day-0 native YouTube baseline?
- **RQ2 (Activation & Retention):** Can independent adult YouTube users install and activate a useful profile unaided in under 10 minutes, and remain enabled with active profile switching or Temporary Mode in Week 2?
- **RQ3 (False-Positive Recovery & Fail-Open Reliability):** When metadata-based filtering (including **Family Filter** and **AI-Label Filter**) hides a wanted video or YouTube changes DOM selectors, do **Show anyway**, **Allow creator**, **Pause**, and fail-open recovery prevent unrecoverable loss?

---

## 2. Recruitment, Eligibility & Dropout Handling

- **Cohort Target:** Recruit **28–30 independent adult volunteers** to land **≥ 20 finishers** over 2 weeks (see `docs/BETA_RECRUITMENT.md` for copy-paste invites, screening questions, and segment targets: 8 Telugu, 6 Hindi, 6 English; ≥ 5 language/context switchers; ≥ 5 study/focus users; ≥ 4 parents/guardians evaluating Family Filter as adults).
- **Eligibility:** 18+, YouTube on Chrome desktop ≥ 3 days/week, willing to reply to Day 3/7/14 check-ins, not a close project collaborator.
- **Dropouts:** Track every invited starter in a private tracker (`docs/beta-tracker-template.csv` stored **outside git**). Report completion rate (`finishers / starters`), dropout timing (before install, Day 3, Day 7, Day 14), and stated reasons for uninstalling or pausing — never exclude dropouts from retention denominators.

---

## 3. Consent & Plain-Language Disclosures

Before sharing the beta zip or SHA-256 checksum, every participant receives and acknowledges plain-language tester terms:
1. Early private beta; YouTube DOM changes may break features (ALGO is designed to fail open to native YouTube).
2. Metadata-based filtering only; ALGO does **not** alter YouTube's server-side recommendation algorithm.
3. **Family Filter** is not a certified parental control and does not replace YouTube Kids, OS parental controls, or adult supervision.
4. **AI-Label Filter** inspects visible text/disclosures only; unlabelled AI videos can pass and legitimate videos discussing AI may be filtered.
5. Exact local data flow: no automatic telemetry; participants only share what they inspect and send.
6. Voluntary participation: pause, uninstall, or withdraw at any time; quotes are anonymous by default.

---

## 4. Baseline Comparison, Tasks & Metrics

- **Day-0 Baseline (Pre-Install):** Participants rate *"My YouTube feed currently matches my intent"* on a 1–5 Likert scale and report how often their feed shows the wrong language/mood (`rarely` / `weekly` / `daily`).
- **Core Beta Tasks (2 Weeks, Natural Use):**
  1. Complete the 30-second Quick Setup (Language, Region, starting profile) unaided.
  2. Switch between at least two profiles (or use Temporary Mode) during normal browsing.
  3. Try **Focused / Balanced / Diverse** ranking modes and report whether creator caps reduce repetition.
  4. Report any false positives/false negatives or layout breakages via Day 3 / Day 7 / Day 14 check-ins (optionally attaching a user-reviewed JSON from **Manager → Activity → Beta Feedback Export**).
- **Primary Quantitative Metrics:**
  - Activation rate (`%` activating unaided in < 10 min; pre-registered target ≥ 80%).
  - Week-2 retention (`%` of starters still enabled + profile switch or Temporary Mode in Week 2; target ≥ 40%).
  - False-positive recovery (`0` unresolved unrecoverable cases at beta end).
  - Median Day-14 vs. Day-0 feed-intent score (1–5 scale; target positive median shift).

---

## 5. Privacy & Data Governance

- All extension state remains in `chrome.storage.local` (see `PRIVACY.md` and `docs/BETA_METRICS.md`).
- **Manager → Activity → Beta Feedback Export** displays the exact JSON preview before copy/download and never includes video titles, channels, URLs, or watch history automatically.
- No real tester PII or raw survey responses may be committed to git.

---

## 6. Analysis Plan & Limitations

- **Beta Analysis:** Report descriptive medians, IQRs, exact completion/retention fractions (`n / N`), and paired Day-14 vs. Day-0 Wilcoxon signed-rank test (with rank-biserial effect size and 95% bootstrap CI) once `N ≥ 20` finishers are collected.
- **Formal Academic Follow-Up:** Any future publishable within-subjects study requires formal IRB/ethics review, counterbalanced baseline vs. ALGO conditions, and held-out human-labelled classifier evaluation (`docs/HELD_OUT_DATASET_PLAN.md`).
- **Known Limitations:** Self-selected adult Chrome desktop testers, 2-week novelty effects, self-reported intent scores, and YouTube DOM drift during the study window.
