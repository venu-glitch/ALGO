# ALGO: Client-Side Scrutable Preference Enforcement and Hybrid Multilingual Reranking Across Social Feeds

**Technical Report · Version 8.1.0**  
**Repository:** https://github.com/venu-glitch/ALGO  
**License:** AGPL-3.0

---

## Abstract

Modern content platforms optimize engagement through opaque, server-side recommendation models that frequently overreact to transient viewing behavior and provide limited cross-platform control. We present **ALGO**, an open-source, local-first preference enforcement and reranking architecture that separates **hard deterministic user constraints** from **soft relevance-and-diversity optimization**. ALGO enforces explicit user rules through a totally ordered 7-rank lexicographic precedence lattice and reranks surviving candidates using a bounded Hybrid + Maximal Marginal Relevance (MMR) + Upper Confidence Bound (UCB1) pipeline executing in sub-millisecond client latency. We formally specify the precedence lattice and ranking equations, analyze ALGO's platform capability taxonomy across desktop and mobile web surfaces (YouTube, Instagram, Facebook, TikTok), and report reproducible offline benchmark results (`pnpm bench`) across multilingual Genre × Language × Region scenarios. We explicitly delineate what client-side systems can and cannot guarantee: ALGO governs ALGO-owned feeds and filters visible browser DOM items, and does not modify private server-side platform algorithms.

---

## 1. Problem Formulation & Design Principles

Let \(\mathcal{U}\) denote a user's active preference profile and \(\mathcal{C} = \{c_1, \dots, c_N\}\) denote a set of candidate content items observed either via an API/discovery query or within a rendered browser DOM. Each candidate \(c \in \mathcal{C}\) carries metadata \(m(c) = (\text{title}, \text{creator}, \text{topics}, \text{subtopics}, \text{language}, \text{geography}, t_{\text{pub}})\).

ALGO separates feed governance into two orthogonal stages:

1. **Stage 1 — Hard Rule Enforcement (Scrutability & Determinism):** A deterministic decision function \(E(\mathcal{U}, c) \in \{\text{allow}, \text{filter}\}\) that guarantees zero rule violations and emits an inspectable explanation \((r, \text{matched\_value})\) for every decision.
2. **Stage 2 — Soft Reranking (Relevance, Diversity, Exploration):** A scoring and slot-allocation operator \(R(\mathcal{U}, \mathcal{C}^+)\) over surviving items \(\mathcal{C}^+ = \{c \in \mathcal{C} \mid E(\mathcal{U}, c) = \text{allow}\}\) that balances explicit intent, learned creator affinity, freshness, MMR diversity, and UCB1 exploration.

---

## 2. Formal Specification of the 7-Rank Precedence Lattice

Implemented in `packages/preferences/src/index.ts` (`evaluateCardMetadata`), Stage 1 resolves conflicts between overlapping include and exclude rules via a strict total order over seven precedence ranks \(r \in \{1, \dots, 7\}\):

| Rank \(r\) | Rule Class | Decision | Rationale |
| :---: | :--- | :---: | :--- |
| **1** | Explicit Creator / Item Allow (`include_rules.creators`) | `allow` | User's direct allowlist overrides broad topic exclusions. |
| **2** | Explicit Creator / Item Exclude (`exclude_rules.creators`) | `filter` | Hard creator block ("Never show") overrides genre includes. |
| **3** | Explicit Keyword Exclude (`exclude_rules.keywords`) | `filter` | Blocks specific terms/hashtags regardless of broad category. |
| **4** | Subcategory Explicit Allow (`include_rules.subcategories`) | `allow` | Fine-grained genre allow overrides parent-category exclusions. |
| **5** | Subcategory Explicit Exclude (`exclude_rules.subcategories`) | `filter` | Blocks unwanted sub-genres while keeping sibling sub-genres. |
| **6** | Broad Category Exclude (`exclude_rules.categories`) | `filter` | Removes entire unwanted domains (e.g., politics, gossip). |
| **7** | Language / Geography / Category / Keyword Include & Default | `allow` / `filter` | Applies soft include matching and default policy when no higher rule fires. |

**Property 1 (Determinism & Scrutability):** Because the lattice is totally ordered and side-effect free, \(E(\mathcal{U}, c)\) terminates at the minimal rank \(r^*\) whose predicate matches \(m(c)\), returning both the decision and the exact witness `(rank, rule_type, matched_value)`.

---

## 3. Formal Specification of Hybrid + MMR + UCB1 Reranking

Implemented in `packages/preferences/src/ranking.ts` (`rankDiscoveryFeed`), Stage 2 ranks \(\mathcal{C}^+\) given exploration ratio \(\epsilon \in [0, 0.5]\) (default \(0.20\)), MMR trade-off \(\lambda \in [0.50, 0.95]\) (default \(0.72\)), and per-creator bandit statistics \(B(a) = (n_a^{\text{imp}}, n_a^+, n_a^-)\) with total user interactions \(T\).

### 3.1 Base Utility Score

For each surviving item \(c \in \mathcal{C}^+\) from creator \(a = \text{creator}(c)\), ALGO computes three bounded additive components:

\[
S_{\text{base}}(c) = \min\!\Big(100,\; S_{\text{intent}}(c) + S_{\text{affinity}}(a) + S_{\text{fresh}}(c)\Big)
\]

- **Explicit Intent Score \(S_{\text{intent}}(c) \in [0, 45]\):** Rewards matches against active profile language, region/geography, included subcategories, and title/keyword signals.
- **Creator Affinity Score \(S_{\text{affinity}}(a) \in [0, 35]\):** Combines explicit creator allowlist membership with smoothed empirical positive/negative feedback from \(B(a)\).
- **Freshness & Quality Score \(S_{\text{fresh}}(c) \in [0, 20]\):** Applies age decay relative to publication timestamp \(t_{\text{pub}}\) and penalizes clickbait/all-caps title patterns.

### 3.2 UCB1 Exploration Bonus

To counter filter bubbles and surface unseen creators without breaking hard rules, ALGO computes an Upper Confidence Bound bonus:

\[
n_a = n_a^{\text{imp}} + n_a^+ + n_a^-, \qquad
\text{UCB}(a) = \sqrt{\frac{\ln(T + 3)}{n_a + 1}}
\]

\[
S_{\text{explore}}(c) = \min\!\Big(20,\; \operatorname{round}\!\big(12 \cdot \text{UCB}(a) \cdot (0.5 + 2\epsilon) + 6 \cdot \mathbb{I}[c \in \mathcal{E}_{\text{query}}]\big)\Big)
\]

where \(\mathcal{E}_{\text{query}}\) denotes candidates sourced from adjacent-discovery queries.

### 3.3 Greedy MMR Selection with Creator-Repetition Penalty

Let \(\mathcal{S}_{t-1}\) be the ordered prefix of \(t-1\) already selected items. For each remaining candidate \(c \notin \mathcal{S}_{t-1}\), let \(\operatorname{sim}_{\text{tok}}(c, s)\) be the Jaccard similarity over normalized title+channel token sets, and let \(k_a = |\{s \in \mathcal{S}_{t-1} \mid \text{creator}(s) = a\}|\) be the prior appearances of creator \(a\). Define the combined redundancy penalty:

\[
\rho_{\text{chan}}(a) = \begin{cases} 0 & \text{if } k_a = 0 \\ \min(0.85,\; 0.45 \cdot k_a) & \text{if } k_a > 0 \end{cases},
\qquad
\rho(c \mid \mathcal{S}_{t-1}) = \min\!\Big(1,\; \max\!\big(\max_{s \in \mathcal{S}_{t-1}} \operatorname{sim}_{\text{tok}}(c, s),\; \rho_{\text{chan}}(a)\big)\Big)
\]

\[
P_{\text{div}}(c \mid \mathcal{S}_{t-1}) = \operatorname{round}\!\big((1 - \lambda) \cdot \rho(c \mid \mathcal{S}_{t-1}) \cdot 45\big)
\]

At slot \(t\), ALGO allocates an **explore** slot at frequency \(\epsilon\) (selecting the candidate maximizing \(S_{\text{base}}(c) + S_{\text{explore}}(c) - P_{\text{div}}(c \mid \mathcal{S}_{t-1})\)) and an **exploit** slot otherwise (maximizing \(S_{\text{base}}(c) - P_{\text{div}}(c \mid \mathcal{S}_{t-1})\)). Every ranked item attaches a structured `RankingBreakdown` exposing all component scores and human-readable reasons.

---

## 4. Multilingual Stage-1 Classification

Implemented in `packages/taxonomy/src/index.ts` (`detectLanguageDeterministic` and `classifyMetadataDeterministic`), ALGO performs zero-dependency, sub-millisecond classification when platform metadata lacks an explicit language tag:

1. **Unicode Script Detection:** Exact script-range matching for Telugu (`U+0C00–0C7F`), Devanagari (`U+0900–097F`), Tamil (`U+0B80–0BFF`), Malayalam (`U+0D00–0D7F`), Kannada (`U+0C80–0CFF`), Hangul (`U+AC00–D7AF`), Hiragana/Katakana (`U+3040–30FF`), and Arabic (`U+0600–06FF`).
2. **Romanized Lexical Cues:** Domain-specific lexical patterns for romanized Indian, Korean, Japanese, and Spanish media titles (e.g., *Tollywood, Hyderabad, prema, Bollywood, Mumbai, K-Drama, Seoul, comedia*).
3. **Default Fallback:** Unmatched Latin-script titles default to English (`en`, confidence `0.65`), flagging low-confidence items for optional Stage-2 LLM classification when configured in `apps/api`.

---

## 5. Platform Capability Taxonomy & Architectural Boundaries

A central engineering honesty principle of ALGO is distinguishing **ALGO-owned feeds** from **third-party DOM filtering**:

| Surface | Control Mechanism | Strict Detox | Honest Boundary |
| :--- | :--- | :--- | :--- |
| **ALGO Web App (`apps/web`)** | Full ALGO-owned Hybrid+MMR+UCB1 ranked feed | N/A (clean by design) | Requires configured YouTube API or curated catalog. |
| **YouTube Desktop & Mobile (`youtube.com`, `m.youtube.com`)** | In-place Home grid replacement + card filtering/dimming | Hide Shorts, sidebar recommendations, end-screen walls | Client-side HTML discovery works for MVP; production scale requires backend YouTube Data API v3. |
| **Instagram Desktop & Mobile (`instagram.com`, `m.instagram.com`)** | Feed/Explore/Reels DOM filtering, pause/dim/auto-skip on `/reels/` | Hide Reels tab, Explore grid, Suggested posts | Cannot rewrite Instagram's server-side Reels ranker; acts only on visible DOM items. |
| **Facebook & TikTok Web (`facebook.com`, `tiktok.com`, mobile web)** | Beta DOM filtering & auto-skip on visible video containers | Hide Reels shelves, sidebars, autoplay traps | Obfuscated DOMs, login walls, and anti-bot CAPTCHAs limit unauthenticated testing and require selector maintenance. |
| **Native iOS / Android Apps** | Not supported directly (OS sandboxing) | N/A | Mobile coverage uses Firefox Android, Kiwi Android, and Safari iOS Web Extensions. |

---

## 6. Offline Benchmark, Ablation & Pareto Evaluation

To make ALGO's core filtering, ranking, and multilingual classification claims reproducible, `packages/eval` implements a deterministic offline benchmark runnable via `pnpm bench` and exportable to Hugging Face / Zenodo JSONL format via `pnpm bench:export` (documented in `packages/eval/DATASET_CARD.md`).

> **Methodological Caveat:** The bundled v1 dataset (`packages/eval/src/dataset.ts`) is an **offline, hand-labeled synthetic stress-test benchmark** (**6 multilingual Genre × Language × Region scenarios, 312 labeled candidates across 7 languages**, including 8-item boosted-creator dominance clusters and cue-free romanized titles). It is designed to verify algorithmic invariants, hyperparameter Pareto frontiers, and classifier failure modes — not to replace a population-representative human-annotated corpus (supported externally via `loadExternalJsonlCandidates`).

### 6.1 Ranking & Filtering Ablation Study (\(k = 10\), 312 Candidates)

Measured via `pnpm bench` on Node.js v22.11.0 (10 timed iterations per scenario):

| Variant | Rule Compliance | NDCG@10 | ILD@10 (Diversity) | Unique Creators@10 | Creator Gini (↓ fairer) | Latency p50 / p95 (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A0:** Raw Platform Order | 40.0% | 0.000 | 0.939 | 68.3% | 0.208 | 0.00 / 0.01 |
| **A1:** 7-Rank Filter Only | 100.0% | 0.286 | 0.895 | 61.7% | 0.295 | 0.85 / 10.91 |
| **A2:** 7-Rank + Hybrid (No MMR/UCB1) | 100.0% | 1.000 | 0.612 | 30.0% | 0.467 | 2.54 / 3.79 |
| **A3:** Full ALGO (\(\lambda=0.72, \epsilon=0.20\)) | 100.0% | 0.984 | 0.623 | 30.0% | 0.467 | 2.45 / 3.44 |

### 6.2 Paired Bootstrap Significance Tests (2,000 Seeded Resamples, 95% CI)

| Comparison | Metric | Mean Δ | 95% CI | Two-Sided \(p\) |
| :--- | :--- | ---: | --- | ---: |
| **A3 vs A0** | NDCG@10 (↑) | `+0.9844` | `[0.9645, 1.0000]` | `0.0000` |
| **A3 vs A1** | NDCG@10 (↑) | `+0.6986` | `[0.6740, 0.7207]` | `0.0000` |
| **A3 vs A2** | Creator Gini (↓) | `+0.0000` | `[0.0000, 0.0000]` | `1.0000` |

### 6.3 MMR (\(\lambda\)) × UCB1 (\(\epsilon\)) Pareto Frontier Discovery

A 12-point grid sweep across \(\lambda \in \{0.55, 0.72, 0.85, 0.95\}\) and \(\epsilon \in \{0.00, 0.20, 0.40\}\) under 8-video boosted-creator dominance clusters uncovers an important regime boundary:

| \(\lambda\) (MMR) | \(\epsilon\) (Explore) | NDCG@10 | ILD@10 | Unique Creators@10 | Creator Gini (↓) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| **0.55** | **0.20** | **0.883** | **0.944** | **86.7%** | **0.117** |
| 0.55 | 0.40 | 0.883 | 0.949 | 88.3% | 0.103 |
| **0.72** | **0.20** *(default)* | **0.984** | **0.623** | **30.0%** | **0.467** |
| 0.72 | 0.40 | 0.952 | 0.835 | 60.0% | 0.333 |
| 0.95 | 0.00 | 1.000 | 0.612 | 30.0% | 0.467 |

**Key Empirical Finding:** At the default setting (\(\lambda = 0.72, \epsilon = 0.20\)), the maximum same-channel MMR penalty \((1 - 0.72)\cdot 0.85 \cdot 45 \approx 10.7\) points is outweighed by a heavily boosted creator's +15 affinity bonus, allowing a single creator to occupy 70% of top-10 slots (Creator Gini `0.467`). Shifting to **High-Diversity mode (\(\lambda = 0.55, \epsilon = 0.20\))** raises the penalty to `17.2` points, slashing Creator Gini by **75%** (`0.467 → 0.117`) and raising Unique Creators@10 from **30.0% → 86.7%** while preserving **0.883 NDCG@10**. This motivates exposing both regimes in our within-subjects user study (`docs/USER_STUDY_PROTOCOL.md`).

### 6.4 Deterministic Language Classifier Evaluation (Title + Channel Only, \(N = 312\))

Measured with platform language hints stripped (**Macro-F1 = 0.941, Micro-F1 = 0.933**):

| Language | Support | Precision | Recall | F1 |
| :--- | ---: | ---: | ---: | ---: |
| **English** | 149 | 0.881 | 0.993 | 0.934 |
| **Hindi** | 33 | 0.967 | 0.879 | 0.921 |
| **Japanese** | 1 | 1.000 | 1.000 | 1.000 |
| **Korean** | 33 | 1.000 | 0.879 | 0.935 |
| **Spanish** | 32 | 1.000 | 0.875 | 0.933 |
| **Tamil** | 31 | 1.000 | 0.871 | 0.931 |
| **Telugu** | 33 | 1.000 | 0.879 | 0.935 |

**Error Analysis:**
- **High Precision on Non-English Languages (0.967–1.000):** Unicode script detection and domain lexical cues produce near-zero false positives.
- **Ambiguous Romanized Recall Ceiling (~0.875):** Across Telugu, Hindi, Tamil, Korean, and Spanish, the intentionally cue-free `ambiguous_romanized` slice falls back to English (`en`, lowering English precision to `0.881`). This quantifies the exact boundary where Stage-2 LLM classification or platform metadata hints are required.

---

## 7. Threats to Validity & Future Work

1. **External Validity of Synthetic Benchmark:** While v1 scales to 312 items across 6 scenarios and exposes real algorithmic failure modes, publishing at a full RecSys/CHI research track requires evaluating an independently collected human-annotated corpus via `loadExternalJsonlCandidates`.
2. **Empirical HCI User Study:** An IRB-ready within-subjects protocol (`docs/USER_STUDY_PROTOCOL.md`) and a zero-PII **Export Study JSONL** tool (`apps/extension/src/manager.ts`) are now in place to measure perceived algorithmic agency, ResQue satisfaction, and the \(\lambda = 0.72\) vs. \(\lambda = 0.55\) diversity trade-off with human participants.
3. **DOM Selector Fragility:** Third-party social web interfaces change class names frequently; remote-config selector manifests are planned to decouple selector hotfixes from browser store review cycles.
4. **Live Browser Verification Scope:** Live Chrome testing verified YouTube, the 380 px popup, Temporary Mode, and public Instagram Reels (v8.0.1); signed-in Facebook Home/Reels, TikTok (CAPTCHA-gated), and on-device mobile Safari/Android installs remain unverified in automated VM runs.
