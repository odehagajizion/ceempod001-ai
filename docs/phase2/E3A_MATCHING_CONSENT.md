# E3a: consent for Pod suggestions (4 December 2026)

**Spec:** E3 Pod Engine spec v1, approved 25 November 2026 (PE-1, PE-3, PE-4, PE-6, PE-14, PE-16; §4 and §7 for E3a).
**Branch:** `phase-2/e3a-matching-consent`, local only, stacked on R-26. **Migration:**
`supabase/migrations/20261206120000_e3a_matching_consent.sql`. **Test:** `supabase/tests/database/170_matching_consent.test.sql`
(46 assertions).

> **Status: NOT EXECUTED against a database.** This branch does not have the local-engine opt-in
> (`phase-2/local-engine-verification`), and the database suites run only through the project's wrappers. What has
> run: `tsc --noEmit` (clean) and `npm run test:unit` (168/168, including the new `tests/unit/matching.test.ts` and the
> E3a cases in `tests/unit/pod.test.ts`). Before merge, these must pass: `db:reset`, `db:lint`, `db:test` (including
> 170 and the run-2 cleanup checks) and `db:types:check`. Then regenerate the types in a separate `chore(E3a)` commit,
> as in earlier batches. Until then, the four new RPCs are called with `as never`.

**Decision R-19 still stands.** E3a records consent only. Nothing reads it, no Pods are suggested, and the master
switch is off. The engine is E3b. Turning suggestions on is the founder's recorded decision after the E3c fairness
review.

## What this adds
| Piece | Behaviour |
|---|---|
| `private.matching_consent` | Append-only history (member, given, when). The latest row is the current state, and no row means **off**. Saving the same choice again adds nothing. Rows go only with the account (R-26 cascade). Direct updates and deletes are refused. |
| `private.pods.open_to_suggestions` | The Founder's "Open to suggested members" setting, **off** by default. It is shown only to the Founder (`get_pod`) and never on the public card. |
| `private.pods.interests` | Optional, up to 2, from the onboarding interest list, with no repeats (column check, 23514). It is on the public Pod card (Discover and the Pod page). |
| `private.feature_settings` | `pod_suggestions = false`. No API role can read or change it, and no function turns it on. Any change (by an operator) is audited as `feature.switched`. It is never deleted. |
| `set_matching_consent(bool)`, `get_my_matching_consent()` | The member's own choice, taken from `auth.uid()`; setting it requires completed onboarding. The read returns `on`, `changed_at` and `suggestions_live`. |
| `set_pod_suggestions(pod, bool)`, `set_pod_interests(pod, text[])` | Founder only, open Pods only. Outsiders get "not found" (R-20), and other members get "only the Founder". |
| Audit and access log | `matching.consent_given`, `matching.consent_withdrawn` (no details); `pod.suggestions_changed` and `pod.interests_changed` (only the new value). |

## Screens
- **Privacy settings** has a "Pod suggestions" panel (spec §5 copy). Turning it on asks for confirmation first; turning it off applies at once. While the switch is off, it says "Ceempod is not suggesting Pods yet". If the choice cannot be read, it says so, and nothing can be changed. It never shows "off" by mistake.
- **Pod page, Overview tab (Founder, open Pod):** "Suggestions and interests" saves the setting and the interests from one form.
- **Discover and the Pod page** show a Pod's interests when it has any.

## Known limits
- The Pod settings form makes two calls (setting, then interests). If the second fails, the first is already saved, and the page shows the error. The database audits each change on its own, so nothing is recorded wrongly.
- PE-3's "withdrawing deletes stored suggestions" has nothing to delete yet. Snapshots arrive in E3b, and withdrawal must delete them there (spec §7, E3b tests).
- No API tests (`tests/db/api`) or real-stack browser checks were added for E3a. Spec §7 asks for browser checks only in E3b.
