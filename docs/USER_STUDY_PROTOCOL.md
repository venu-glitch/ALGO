# ALGO DETOX Empirical User Study Protocol (IRB-Ready Draft)

**Target Venues:** ACM CHI, ACM RecSys, ACM UMAP  
**Study Title:** *Evaluating Client-Side Scrutable Feed Governance on Perceived Algorithmic Agency, Multilingual Alignment, Child/AI Safety, and Distraction Reduction*  
**Version:** 1.1 (Aligned with ALGO DETOX v8.2.2)

---

## 1. Research Questions & Hypotheses

- **RQ1 (Perceived Control & Scrutability):** Does separating deterministic 7-rank rules from Hybrid + MMR + UCB1 reranking increase perceived algorithmic agency and transparency compared to native platform feeds?
  - *H1:* Participants using ALGO will report significantly higher ResQue *User Control* and *Transparency* scores than in the baseline platform condition.
- **RQ2 (Multilingual & Regional Alignment):** Does explicit Genre × Language × Region selection improve perceived relevance for multilingual and diaspora viewers (e.g., Telugu, Hindi, Tamil, Korean, Spanish)?
  - *H2:* Multilingual participants will report higher language/region satisfaction and lower manual search effort under ALGO.
- **RQ3 (Diversity vs. Relevance Trade-off):** How do users experience the offline Pareto frontier identified in `packages/eval` (`λ = 0.72` relevance-leaning vs. `λ = 0.55` creator-fairness-leaning)?
  - *H3:* High-diversity mode (`λ = 0.55`) will increase perceived novelty without significantly decreasing overall satisfaction.
- **RQ4 (Distraction, AI Slop & Family Safety):** Does enabling Temporary Mode, Strict Detox, and the **No AI Videos** shield reduce unintended session overruns and perceived synthetic-content clutter? (Optional follow-up parent cohort evaluates **Child-Safe Age-Tier** profiles.)

---

## 2. Experimental Design

### 2.1 Within-Subjects Counterbalanced Field Study (2 Weeks)
- **Participants:** \(N = 30\) adult desktop browser users (18+) who watch YouTube and/or Instagram Web at least 5 hours/week; stratified to include at least 50% multilingual viewers (watching content in \(\ge 2\) languages).
- **Power Analysis:** A two-sided paired Wilcoxon signed-rank test at \(\alpha = 0.05\) with \(N = 30\) achieves \(> 80\%\) power to detect a medium within-subject effect size (\(d_z \ge 0.55\)).
- **Conditions (Latin-Square Counterbalanced):**
  1. **Condition C0 (Baseline):** Native YouTube/Instagram web experience (ALGO disabled).
  2. **Condition C1 (ALGO DETOX Standard):** ALGO DETOX v8.2 active with default parameters (\(\lambda = 0.72, \epsilon = 0.20\)), Genre × Language × Region controls, and Temporary Mode.
  3. **Condition C2 (ALGO DETOX High-Diversity + Shield):** ALGO DETOX v8.2 with \(\lambda = 0.55, \epsilon = 0.20\), Strict Detox, and optional **No AI Videos** shield enabled.
- **Duration:** 4 days per condition (12 active days + 2-day onboarding/exit interviews).

---

## 3. Instruments & Dependent Variables

### 3.1 Subjective Measures (Administered After Each Condition, 7-Point Likert)
Adapted from **ResQue (Pu et al., RecSys 2011)** and **NASA-TLX**:
1. **Perceived User Control (3 items):** *"I feel in control of telling the feed what I want and do not want to see."*
2. **Transparency / Scrutability (2 items):** *"I understand why specific items were kept, ranked, or filtered out."*
3. **Multilingual & Regional Fit (2 items):** *"The feed accurately matched my chosen language and regional preferences."*
4. **Perceived Diversity & Novelty (2 items):** *"The feed surfaced diverse creators rather than repeating the same channels."*
5. **Configuration Effort (NASA-TLX Effort & Frustration subscales, 2 items).**

### 3.2 Behavioral Telemetry (Zero-PII Local Export)
Participants export their anonymized session log at the end of each condition using the built-in **Export Study JSONL** button in ALGO's Expanded Manager (`Activity` tab):
- **Collected fields:** `event_type` (profile switch, rule update, temporary mode, detox toggle), `timestamp_hour_utc` (coarsened to the hour), `explore_ratio`, `filter_mode`, `strict_detox`, `profile_count`, and rule counts.
- **Explicitly NEVER collected:** Video titles, creator names, URLs, watch history, IP addresses, or browser cookies.

---

## 4. Statistical Analysis Plan

1. **Primary Comparisons:** Linear mixed-effects models (`score ~ condition + order + (1 | participant_id)`) for Likert composites, with Holm-Bonferroni correction across family-wise comparisons.
2. **Non-Parametric Robustness:** Paired Wilcoxon signed-rank tests with rank-biserial effect sizes and 2,000-resample bootstrap 95% confidence intervals.
3. **Qualitative Coding:** 15-minute semi-structured exit interviews analyzed via reflexive thematic analysis on trust, filter-bubble perception, and DOM adapter reliability.

---

## 5. Ethics, Consent & Data Governance

- **Voluntary Participation & Opt-Out:** Participants may pause or uninstall ALGO at any time without penalty.
- **Local-First Architecture:** Because ALGO stores all state locally in `chrome.storage.local`, researchers never receive raw browsing data; participants inspect and manually upload only the coarsened `.jsonl` export file.
- **Honest Disclosure in Consent Form:** Consent materials explicitly inform participants that ALGO filters visible browser content and renders its own YouTube Home grid, and does **not** alter third-party server-side recommendation models.
