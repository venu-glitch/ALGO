# ALGO DETOX Private Beta Recruitment & Operations Kit

> **Privacy Rule:** Never commit real tester names, email addresses, handles, contact details, or raw responses to this repository. Keep your live copy of `docs/beta-tracker-template.csv` in a private local spreadsheet or encrypted drive outside git.

---

## 1. Cohort Target & Segment Mix

- **Recruitment Target:** Recruit **28–30 adults** to land at least **20 finishers** over a 2-week beta (accounting for ~30% normal dropout).
- **Suggested Segment Mix (people may fit multiple segments):**
  - **8** primarily Telugu viewers
  - **6** primarily Hindi viewers
  - **6** primarily English viewers
  - **At least 5** frequent language or context switchers (e.g., Telugu entertainment at night, English coding/study during the day)
  - **At least 5** study/focus users trying to reduce Shorts/doomscrolling
  - **At least 4** parents/guardians evaluating the **Family Filter** profile as adults (no minors enrolled as testers)

### Hard Eligibility Requirements
1. **18 years or older**
2. Uses **YouTube on Chrome desktop** at least **3 days/week**
3. Willing to use the beta for **2 weeks** and reply to **3 short check-ins** (Day 3, Day 7, Day 14)
4. **Not a close project collaborator** (independent feedback)

---

## 2. Pre-Registered Beta Thresholds

> **Status: Proposed Pre-Launch Targets** — Review, accept, or revise these thresholds *before* recruiting the first tester, and record any revisions with dates before collecting Day-14 data.

| Metric | Pre-Registered Target | How Measured |
| :--- | :--- | :--- |
| **Activation** | **≥ 80%** of invited starters install and activate a profile unaided in **< 10 minutes** | Day-0/Day-3 self-report + local activation timestamp |
| **Week-2 Retention** | **≥ 40%** of starters still have ALGO DETOX enabled in Week 2 **and** used at least one profile switch or Temporary Mode | Day-14 check-in + optional user-reviewed local metrics export |
| **False-Positive Recovery** | **100%** of false-positive reports logged; **0 unresolved** *"hid something important and I could not recover it"* cases at beta end | Logged reports + Day-3/7/14 check-ins |
| **Perceived Control** | **Median Day-14** *"my feed matched my intent"* score improves vs. **Day-0 baseline** (1–5 Likert scale) | Day-0 baseline vs. Day-14 check-in |

---

## 3. Copy-Paste Invite Messages

### A. Friends / Direct Message Invite
> Hey! I'm running a small 2-week private beta for **ALGO DETOX**, a local-first Chrome extension I've been building to give you explicit control over your YouTube Home & Shorts feed (switch between Telugu/Hindi/English or Study/Focus profiles in one click, cap repetitive creators, or pause Shorts).
>
> Everything stays locally in your browser — no account, no tracking, no browsing history uploaded. I'm looking for 20–30 adults who watch YouTube on Chrome desktop at least 3 days a week and can reply to 3 quick 2-minute check-ins (Day 3, Day 7, Day 14).
>
> Want to try it out? If yes, reply with quick answers to 7 short screening questions and I'll send the verified Chrome beta bundle + SHA-256 checksum!

### B. Community Post (Discord / Reddit / WhatsApp / Slack)
> **Looking for 25–30 adult beta testers for ALGO DETOX (open-source, local-first Chrome extension for YouTube)**
>
> One accidental click on YouTube can flood your Home and Shorts feed with the wrong language, mood, or clickbait. **ALGO DETOX** (AGPL-3.0, local-first) lets you switch Genre × Language × Region profiles (English, Telugu, Hindi focus), pick Focused/Balanced/Diverse creator variety, pause Shorts, or try metadata-based Family and AI-Label filters — without creating an account or sending your watch history anywhere.
>
> **What's involved:**
> - Chrome desktop + YouTube Home & Shorts only (2 weeks)
> - 3 short check-ins (Day 3, Day 7, Day 14 — ~2 mins each)
> - You can pause or uninstall at any time
>
> **Requirements:** 18+, watch YouTube on Chrome desktop ≥ 3 days/week, willing to give honest feedback (including what breaks or annoys you).
>
> Comment or DM me (or email `venu@vibesecur.com`) if you'd like to join!

---

## 4. Screening Questions

Send these 8 questions before sharing the beta bundle:

1. Are you **18 or older**?
2. Do you use **YouTube on Chrome desktop at least 3 days a week**?
3. Which **languages** do you watch in, and roughly in what proportions?
4. What do you **mostly watch** on YouTube?
5. How often does your YouTube feed show content in the **wrong language or mood**: `rarely` / `weekly` / `daily`? *(Also ask for a Day-0 baseline 1–5 rating on: "My YouTube feed currently matches my intent.")*
6. Have you used a **feed-control, blocker, or focus extension** before? Which one(s)?
7. Can you use the beta for **2 weeks** and reply to **3 short check-ins** (Day 3, Day 7, Day 14)?
8. *(Optional)* Are you a **parent or guardian** who would evaluate a Family Filter profile as an adult?

---

## 5. Plain-Language Tester Terms (Share Before Install)

- **Early Private Beta:** Things may break if YouTube changes page layouts. ALGO DETOX is built to fail open (restore native YouTube) rather than leave a blank page.
- **Metadata-Based Filtering Only:** ALGO DETOX filters visible titles, channels, hashtags, and disclosures in your browser. It does **not** modify YouTube's private server-side algorithm.
- **No Parental-Control Guarantee:** The Family Filter does **not** replace YouTube Kids, OS parental controls, or adult supervision; misleading metadata can let inappropriate videos through.
- **AI-Label Limitations:** Unlabelled AI-generated videos can pass through, and legitimate videos discussing AI may occasionally be filtered.
- **Exact Data Flow:** All profiles, rules, and counters stay locally in your Chrome storage (`chrome.storage.local`). Required permissions are `storage`, `alarms`, and `youtube.com` only. No analytics, watch history, or identifiers are uploaded automatically.
- **User-Reviewed Feedback Only:** You only share what you explicitly review and copy/send (e.g., via **Manager → Activity → Beta Feedback Export**).
- **Full Control:** You can click **Pause**, disable, uninstall, or stop participating at any time with zero obligation.
- **Anonymous Quotes by Default:** Any feedback quotes included in release notes or write-ups are anonymized by default unless you explicitly grant quote permission.

---

## 6. Day 3 / Day 7 / Day 14 Check-In Templates

### Day 3 Check-In (Activation & First Impressions)
> Hi [Name]! Quick Day-3 check-in for the ALGO DETOX beta (~2 mins):
> 1. Did you install and activate a profile unaided in under 10 minutes? If anything got stuck, where?
> 2. Which ranking mode (**Focused / Balanced / Diverse**) and profile(s) have you tried?
> 3. Did ALGO hide anything important or break YouTube's layout? If yes, were you able to recover it via **Show anyway**, **Allow creator**, or **Pause**?

### Day 7 Check-In (Mid-Point Friction & False Positives)
> Hi [Name]! Quick Day-7 check-in (~2 mins):
> 1. Is ALGO DETOX still enabled on Chrome? Have you switched profiles or used Temporary Mode this week?
> 2. Any false positives (good videos hidden) or false negatives (unwanted videos slipping through)? Feel free to paste a reviewed JSON snippet from **Manager → Activity → Beta Feedback Export** if helpful.
> 3. What is the single most annoying thing you'd fix first?

### Day 14 Check-In (Retention, Perceived Control & Exit)
> Hi [Name]! Final Day-14 check-in — huge thanks for testing ALGO DETOX:
> 1. Is ALGO DETOX still enabled in Week 2? Did you use a profile switch or Temporary Mode in Week 2?
> 2. On a **1–5 scale** (`1 = strongly disagree`, `5 = strongly agree`), rate: **"With ALGO DETOX, my YouTube feed matched my intent."**
> 3. Were there any cases where ALGO hid something important and you **could not** recover it?
> 4. If you're comfortable sharing your anonymized local usage summary, you can review and copy it from **Manager → Activity → Beta Feedback Export** (it never includes titles, channels, or URLs unless you explicitly type them).
> 5. Would you keep using ALGO DETOX after the beta? Why or why not? (And may we quote your feedback anonymously?)

---

## 7. Tracker Template

Use [`docs/beta-tracker-template.csv`](./beta-tracker-template.csv) by copying it to a **private location outside git** before entering any tester information.
