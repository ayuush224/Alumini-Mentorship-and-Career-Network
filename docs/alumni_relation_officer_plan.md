# Alumni Relations Officer Portal (`/officer`) — Technical Specification

> **Module:** Institutional Administration & Program Governance (M1, M2, M8, M10)  
> **Repository:** `Alumni-Mentorship-and-Career-Network`  
> **Route:** `src/app/(app)/officer/`  
> **Status:** Production Deployed & Fully Synchronized

---

## 1. Executive Summary & Purpose

The **Alumni Relations Officer Portal** (`/officer`) is a dedicated administrative command center designed for university alumni relations officers (`alumni_relations_officer`) and institutional administrators (`administrator`).

The portal provides institutional oversight, accreditation data, and quality assurance across the mentoring ecosystem while strictly maintaining the two core system invariants:
1. **Invariant 1 (Capacity Guard):** Real-time monitoring of alumni mentor saturation prevents student over-allocation.
2. **Invariant 2 (Contact Shielding):** Personal email addresses and phone numbers remain shielded from client-side payloads, even within administrative views.

---

## 2. Core Operational Modules

```mermaid
flowchart TD
    subgraph OfficerPortal["Officer Command Center (/officer)"]
        VQ["1. Verification Review Queue (M1)"]
        CW["2. Capacity Watchdog (M2)"]
        MW["3. Relationship Momentum (M8)"]
        AT["4. Program Reports & Audit Trail (M10)"]
    end

    subgraph DataLayer["Backend Server Actions (src/actions/officer.ts)"]
        Decide["decideVerification(requestId, decision, reason)"]
        Nudge["nudgeMentorship(mentorshipId)"]
        CapacityToggle["toggleMentorAcceptance(mentorId, accepting)"]
        AuditAppend["AuditLog.create(officerId, actionType, targetId, reason)"]
    end

    subgraph Persistence["Authoritative Storage"]
        VR[("VerificationRequest")]
        MC[("MentorCapacity")]
        M[("Mentorship")]
        AL[("AuditLog (Immutable)")]
    end

    VQ --> Decide --> VR
    Decide --> AuditAppend --> AL
    CW --> CapacityToggle --> MC
    MW --> Nudge --> M
```

### 2.1 Verification Review Queue (Module M1)
- **Component:** `src/app/(app)/officer/` & verification queue tab
- **Capabilities:**
  - Tabular list of pending, verified, and rejected alumni degree verification requests.
  - Document inspection displaying graduation year, claimed degree, and embedded secure document preview.
  - **Mandatory Justification Reason:** Officers cannot approve or reject an alumnus without providing a non-empty justification string (minimum 3 characters).
  - Approving updates `VerificationRequest.status = "verified"` and unlocks the mentor's public profile in the discovery directory.

### 2.2 Capacity Watchdog (Module M2)
- **Component:** `src/app/(app)/officer/` & capacity watchdog tab
- **Capabilities:**
  - Live saturation meter displaying `activeMentees / maxMentees` across alumni mentors.
  - Color-coded workload indicators:
    - 🟢 Available ($< 80\%$ capacity)
    - 🟡 Near Capacity ($80\% - 99\%$)
    - 🔴 Saturated ($100\%$ capacity)
  - Emergency intake toggle allowing officers to pause/resume incoming requests on behalf of mentors.

### 2.3 Relationship Momentum & Inactivity Watchdog (Module M8)
- **Component:** `src/app/(app)/officer/` & momentum tab
- **Capabilities:**
  - Continuous health scoring engine classifying active pairings:
    - 🟢 Healthy: Activity $\le 7$ days
    - 🟡 At Risk: 8–13 days without progress
    - 🔴 Stalled: $\ge 14$ days of zero milestone or message activity
  - Automated or manual **Engagement Nudge** dispatched via Resend to both participants, protected by a 7-day cooldown guard.

### 2.4 Accredited Program Reports & Immutable Audit Trail (Module M10)
- **Component:** `src/app/(app)/officer/` & audit reports tab
- **Capabilities:**
  - Program-wide KPI dashboard (Active Mentorships, Completion Rate, Student Satisfaction).
  - Chronological audit log viewer displaying administrative decisions, target user IDs, timestamps, and the **mandatory reason strings**.
  - One-click privacy-shielded CSV export for university accreditation reporting.

---

## 3. Server Actions & Security Architecture

All data operations are handled via typed Next.js Server Actions in `src/actions/officer.ts`:

1. `getOfficerDashboardData()`:
   - Authenticates officer session token (`access_token`).
   - Verifies role (`alumni_relations_officer` or `administrator`).
   - Scopes all queries strictly by `institutionId`.
2. `decideVerification(requestId, decision, reason)`:
   - Validates that `reason` is non-empty and trimmed.
   - Updates `VerificationRequest` document.
   - Appends an immutable `AuditLog` entry recording `{ officerId, actionType, targetId, reason, createdAt }`.
3. `sendNudgeEmailAction(mentorshipId)`:
   - Verifies 14-day inactivity threshold and 7-day nudge cooldown.
   - Dispatches transactional email via Resend to mentee and mentor.
4. `updateCapacityLimits(mentorId, maxMentees, acceptingRequests)`:
   - Updates mentor capacity thresholds under Redis mutex lock.

---

## 4. Multi-Tenant & Privacy Compliance

- **Tenant Isolation:** Every query explicitly enforces `institutionId: officer.institutionId`. Cross-tenant data inspection is impossible.
- **Invariant 2 Compliance:** Serializers scrub personal alumni email addresses and phone numbers. The officer interface displays only academic identifiers, graduation years, and internal user IDs.
