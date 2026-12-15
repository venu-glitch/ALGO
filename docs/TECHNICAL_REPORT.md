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

## 6. Offline Benchmark & Ablation Evaluation

To make ALGO's core filtering and ranking claims reproducible, `packages/eval` implements a deterministic offline benchmark runnable via `pnpm bench`.

> **Methodological Caveat:** The bundled dataset (`packages/eval/src/dataset.ts`) is an **offline, hand-labeled synthetic regression benchmark** (3 multilingual Genre × Language × Region scenarios, 39 labeled candidates across 6 languages). It is designed to verify algorithmic invariants, ablations, and classifier failure modes — not to serve as a population-representative user study.

### 6.1 Ranking & Filtering Ablation Study (\(k = 10\))

Measured via `pnpm bench` on Node.js v22.11.0 (15 timed iterations per scenario):

| Variant | Rule Compliance | NDCG@10 | ILD@10 (Diversity) | Unique Creators@10 | Creator Gini (↓ fairer) | Latency p50 / p95 (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A0:** Raw Platform Order | 80.0% | 0.540 | 0.935 | 83.3% | 0.135 | 0.00 / 0.00 |
| **A1:** 7-Rank Filter Only | 100.0% | 0.774 | 0.915 | 83.3% | 0.135 | 0.34 / 0.69 |
| **A2:** 7-Rank + Hybrid (No MMR) | 100.0% | 0.998 | 0.927 | 90.0% | 0.089 | 0.30 / 0.53 |
| **A3:** Full ALGO (7-Rank + Hybrid + MMR + UCB1) | 100.0% | 0.998 | 0.927 | 90.0% | 0.089 | 0.32 / 0.42 |

**Observations:**
1. **Zero-Violation Guarantee (A0 → A1):** Adding the 7-rank filter raises rule compliance from **80.0% to 100.0%** and lifts NDCG@10 by **+0.234** (`0.540 → 0.774`) solely by removing blocked politics/crypto/clickbait items.
2. **Intent & Affinity Reranking (A1 → A2/A3):** Hybrid scoring lifts NDCG@10 to **0.998**, increases Unique Creators@10 from **83.3% to 90.0%**, and reduces Creator Gini from **0.135 to 0.089** (more equitable creator exposure).
3. **Sub-Millisecond Latency:** End-to-end filtering + reranking completes in **0.32 ms p50 / 0.42 ms p95**, comfortably within a single 16 ms browser animation frame.
4. **MMR Tie-Breaking Note:** In this 39-item benchmark where most relevant creators appear 1–2 times, A2 and A3 achieve identical top-10 sets; heavier creator-concentration workloads (where a single boosted creator supplies 5+ candidates) are where \(\lambda = 0.72\) diverges most strongly from \(\lambda = 0.95\).

### 6.2 Deterministic Language Classifier Evaluation (Title + Channel Only)

Measured with platform language hints intentionally stripped to stress-test Stage-1 classification (`classifyMetadataDeterministic`):

| Language | Support | Precision | Recall | F1 |
| :--- | ---: | ---: | ---: | ---: |
| **English** | 9 | 0.692 | 1.000 | 0.818 |
| **Hindi** | 10 | 1.000 | 0.900 | 0.947 |
| **Korean** | 7 | 1.000 | 0.857 | 0.923 |
| **Spanish** | 2 | 1.000 | 1.000 | 1.000 |
| **Tamil** | 2 | 1.000 | 1.000 | 1.000 |
| **Telugu** | 9 | 1.000 | 0.778 | 0.875 |

**Error Analysis:**
- **High Precision on Non-English Languages (1.000):** Native Unicode script detection and domain lexical cues produce zero false positives across Hindi, Korean, Spanish, Tamil, and Telugu.
- **English Precision Drop (0.692) & Romanized Recall Gap:** Four romanized non-English titles (2 Telugu, 1 Hindi, 1 Korean) that lack explicit language/city cue words fall back to the default `'en'` label. This quantifies exactly where Stage-2 LLM classification or platform metadata hints are needed.

---

## 7. Threats to Validity & Future Work

1. **External Validity of Synthetic Benchmark:** Expanding `packages/eval` to an independently collected, human-annotated multilingual dataset (300–500+ real YouTube/Reels items) is required before making population-level generalization claims.
2. **No Controlled HCI User Study Yet:** Perceived algorithmic agency, cognitive load, and doomscrolling reduction have not yet been evaluated in an IRB-approved user study (e.g., ResQue questionnaire + longitudinal session logs).
3. **DOM Selector Fragility:** Third-party social web interfaces change class names frequently; remote-config selector manifests are planned to decouple selector hotfixes from browser store review cycles.
4. **Live Browser Verification Scope:** Live Chrome testing verified YouTube, the 380 px popup, Temporary Mode, and public Instagram Reels (v8.0.1); signed-in Facebook Home/Reels, TikTok (CAPTCHA-gated), and on-device mobile Safari/Android installs remain unverified in automated VM runs.
