---
target: independent ingredient activation UI
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
timestamp: 2026-11-27T13-58-00Z
slug: apps-pos-app-components-inventory-workspace-tsx
---
### Design Health Score

| # | Heuristic | Score | Key issue |
|---|---|---:|---|
| 1 | Visibility of system status | 3/4 | Progress and item states are visible; count review can end in an unclear error. |
| 2 | Match between system and real world | 3/4 | Persian dates, Toman, ingredient units and unknown-versus-zero states fit the café workflow; “گردش موجودی” remains abstract jargon. |
| 3 | User control and freedom | 3/4 | Sections, drafts, edits and filters are clear; posted counts have no undo. |
| 4 | Consistency and standards | 3/4 | RTL layout, charcoal/amber palette and familiar form controls are consistent. |
| 5 | Error prevention | 3/4 | Draft and post stages add protection; reconciliation problems surface late. |
| 6 | Recognition rather than recall | 3/4 | Names and states are visible, while order-reconciliation decisions stay inside a disclosure. |
| 7 | Flexibility and efficiency | 2/4 | Keyboard controls and multi-select exist, but there is no fast guided or batch workflow. |
| 8 | Aesthetic and minimalist design | 3/4 | The visual system is cohesive, though the count view is dense and its history competes with the task. |
| 9 | Error recovery | 2/4 | Retry is available, but the observed message does not explain the problem or safe next step. |
| 10 | Help and documentation | 2/4 | Contextual guides and field hints help; the guides are collapsed and there is no task-focused help search. |
| **Total** |  | **27/40** | **Acceptable, at the upper end** |

### Design Specificity Verdict

**LLM assessment:** Moderately high specificity. Persian RTL copy, Tehran dates, Toman amounts, package and ingredient units, and the explicit distinction between uncounted stock and zero stock make this feel tied to this café’s inventory operation. The manager-card, form and history structure still resembles a generic dashboard.

**Deterministic scan:** `detect.mjs --json apps/pos/app/components/inventory-workspace.tsx` returned `[]` (zero findings, no rule names or locations).

**Visual evidence:** The fresh POS view showed the inventory workspace in Persian RTL, with stock and count states. The count form began from a single-item shortcut and showed 0 of 8 active materials counted. A separate 879 × 711 capture showed content clipped at the right edge of the purchase form. No detector overlay is claimed: the sub-agent browser could not expose a visible tab, and its available evaluation API was read-only, so mutable injection, the `[Human]` overlay and detector-console read were skipped.

### Overall Impression

The interface explains the most consequential inventory distinction well: “not counted” is not “zero.” The row-level activation action and progress indicator help make gradual setup feel manageable. The point of uncertainty is the high-stakes count path: reconciliation can fail without telling the operator what to resolve, while the count form and its long history compete for attention.

### What’s Working

- Unknown stock has its own status, value treatment and alert text; it is not silently represented as zero.
- Each stock row offers a direct initial-count action, and progress communicates the remaining setup.
- Open-order reconciliation is progressively disclosed, and posting uses a separate review step. The charcoal/amber treatment and RTL direction remain coherent.

### Priority Issues

- **[P1] Explain the activation boundary for multi-item opening counts.** The stock list says to count each material separately, but the count screen allows a draft across many materials. Users may not know whether selecting several items activates each independently. State that each included item begins tracking at its observed count and clarify that batch selection is a convenience; if the rule is strictly one at a time, enforce it in the opening-count path. **Suggested command:** `$impeccable clarify` or `$impeccable onboard`.
- **[P1] Make order-reconciliation failures actionable.** The live count view displayed a generic “this action is unavailable; refresh” error after loading candidates. Tell the operator which order check failed, whether entered values remain, and the safe recovery step; place the message beside the reconciliation control. **Suggested command:** `$impeccable harden`.
- **[P2] Put the active count task ahead of history.** The entry form and long count history appear as peer panels. Stack history below the entry area and collapse or summarize it while a draft is being built. **Suggested command:** `$impeccable layout`.
- **[P2] Guide the next ingredient.** The eight-item checkbox list exposes a large batch decision before the operator has established the one-material flow. Lead with the next uncounted item and clear “count another” progression; leave search as a secondary route. **Suggested command:** `$impeccable onboard`.

### Persona Red Flags

- **Alex, frequent operator:** Eight checkboxes, two values per material, order decisions, one shared reason, then draft and post create a long repeated task. There is no obvious guided sequence or faster route.
- **Jordan, first-time manager:** “گردش موجودی” is abstract; the collapsed guide can be missed, and the observed error does not say what information needs updating.
- **Sam, keyboard and screen-reader user:** Associated labels, progress text and textual statuses are helpful. Long tab sequences through stock choices and a horizontally scrolling table need focus and scope announcements when reconciliation changes.

### Minor Observations

- Four progress metrics repeat information already present in the progress sentence.
- “گردش فعال” is less concrete than “موادی که شمارش اولیه دارند.”
- The stock table has a 640 px minimum width and scrolls horizontally. The hint says to drag; keyboard scrolling should be equally clear.
- The count selector’s eight materials are the clearest visible decision point above four choices.
- The review did not include a separate breakpoint sweep, so narrow-screen stacking should be checked before treating responsive behavior as settled.

### Questions to Consider

- Does a bulk opening count match the promise that each ingredient activates independently?
- Could the next uncounted ingredient become the primary action, with progress remaining visible?
- Can the post review summarize the affected open-order components and show what each decision changes?
