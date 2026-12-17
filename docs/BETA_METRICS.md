# ALGO DETOX Local Beta Metrics & Feedback Export Specification

ALGO DETOX collects **zero third-party analytics and uploads zero telemetry by default**. Every metric below is computed locally in the user's browser or self-reported during Day 3 / Day 7 / Day 14 beta check-ins, and is only shared if the user explicitly reviews and copies/downloads the JSON preview in **Manager → Activity → Beta Feedback Export** (or **Export Study JSONL**).

---

## 1. Explicitly Never Collected Automatically

- Video titles or descriptions
- Channel / creator names or handles
- Video URLs or watch history
- IP addresses, cookies, or browser fingerprints
- Real names, email addresses, or device IDs

---

## 2. Documented Local & Exportable Metric Fields

| Field | Type | Source | Purpose |
| :--- | :--- | :--- | :--- |
| `schema_version` | `string` (`"1.0"`) | Extension export | Ensures forward-compatible parsing of feedback files |
| `record_type` | `"beta_feedback_report"` \| `"session_snapshot"` \| `"activity_event"` | Extension export | Distinguishes user-reviewed feedback from coarsened activity logs |
| `exported_hour_utc` | ISO-8601 UTC hour (`YYYY-MM-DDTHH:00:00Z`) | Local clock (coarsened) | Prevents sub-hour timing correlation |
| `extension_version` | `string` (from `manifest.json`) | Manifest | Ties bug/false-positive reports to an exact release commit/version |
| `report_type` | `"false_positive"` \| `"false_negative"` \| `"beta_checkin"` | User-selected | Tracks false-positive rate and recovery outcomes |
| `surface` | `"youtube_home"` \| `"youtube_shorts"` \| `"popup_or_manager"` | User-selected | Identifies which YouTube MVP surface had the issue |
| `active_profile_preset` | `string` | Local active profile | Shows which profile configuration was active |
| `ranking_mode` | `"focused"` \| `"balanced"` \| `"diverse"` | Local setting | Compares satisfaction across ranking modes |
| `explore_ratio` | `number` (`0..0.5`) | Local setting | Records fresh-picks ratio |
| `filter_mode` | `"hide"` \| `"dim"` | Local setting | Distinguishes hide vs. dim mode |
| `strict_detox` | `boolean` | Local setting | Tracks Strict Detox usage |
| `family_filter_tier` | `"off"` \| `"kids_4_7"` \| `"kids_8_12"` \| `"teen_13_16"` | Local profile | Tracks metadata-based Family Filter tier |
| `ai_label_filter_enabled` | `boolean` | Local profile | Tracks metadata-based AI-Label Filter usage |
| `matched_rule_or_signal` | `string \| null` | Optional user input | Records which rule/signal triggered a false positive/negative |
| `optional_comment` | `string \| null` | Optional user input | Free-text context explicitly typed by the tester |
| `local_activity_counts.last_7_days.profile_switches` | `integer` | Local `activityLog` (last 7 days) | Measures Week-2 user-initiated profile switches (excludes initialization) |
| `local_activity_counts.last_7_days.temporary_mode_starts` | `integer` | Local `activityLog` (last 7 days) | Measures Week-2 Temporary Mode starts (excludes automatic end/restore logs) |
| `local_activity_counts.last_7_days.rule_updates` | `integer` | Local `activityLog` (last 7 days) | Measures recent rule / creator-block / allow-creator adjustments |
| `local_activity_counts.total_logged_events` | `integer` | Local `activityLog` | Coarse local activity volume (capped at 40 entries in storage) |

---

## 3. Beta Metrics Mapped to Pre-Registered Thresholds

1. **Activation (< 10 min unaided):** Verified via Day-3 check-in + `onboardingDone` local state.
2. **Week-2 Retention (≥ 40% still enabled + profile switch or Temporary Mode):** Verified via Day-14 check-in + `local_activity_counts.profile_switches` / `temporary_mode_uses`.
3. **Show-Anyway & Creator Blocks:** Logged locally when users click **Show anyway**, **Allow creator**, or **Never show** (`rule_updates` counter + Day-3/7/14 false-positive check).
4. **False-Positive Reports (0 unresolved unrecoverable cases):** Reviewed and exported via **Beta Feedback Export**, tracked privately outside git using `docs/beta-tracker-template.csv`.
5. **Perceived Control (1–5 intent score):** Collected via Day-0 screening baseline vs. Day-14 exit check-in.
