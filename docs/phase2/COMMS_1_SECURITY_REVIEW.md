# Communication upgrade: database security review

28 December 2026, on the staging database only. Fix: `supabase/migrations/20261228090000_comms_access_hardening.sql`.

## Genuine, fixed by the migration

| # | Severity | What was possible | Now |
|---|---|---|---|
| 1 | Medium | A member who left a Pod during a meeting could return to it. The call provider renews the pass of everyone connected (about 10 minutes, renewed again on each return), and the others stopped putting them out 15 minutes after they left. Needs a modified client. | They are put out on every heartbeat for as long as the meeting is on. |
| 2 | Medium | Someone allowed to hear a voice note could ask Storage for a signed link with any lifetime (ten years was accepted). It played without signing in, also after they had left the Pod. | Storage refuses to make links. Only a download as the signed-in member works. |
| 3 | Low | In the same way, an upload link for one's own reserved note could store a file after leaving. It could never be sent. | Storage refuses to make upload links. |

Remaining after fix 1: until the next heartbeat (about 15 seconds) a person who returns with a renewed pass is in the room.
Check the provider's own revocation on removal when a LiveKit project exists; the local server does not have it.

## Genuine, fixed in the app (a migration cannot)

Hosted Storage keeps a file at its edge and gives it again to the same sign-in at the same address without asking the
database, whatever cache setting the file has (seen for 78 seconds, the length of the test). So a member who played a note can
play it again for a while after leaving the Pod, also through `/api/voice/[noteId]`. Notes they had not played, a new sign-in
and any other address are refused. Severity low: they could have kept a copy. Now the app
uses a new `cacheNonce` for every download, so the database is asked each time. Someone who calls Storage directly can still
replay what they had already downloaded.

## Scanner findings

- **Error, `access_log_entries` is a security-definer view: false positive.** It is the only route to `audit.events`, which no
  API role may read. The view itself filters on `subject_member_id = auth.uid()`, has a security barrier, is readable by
  `authenticated` only, never shows an actor's ID and lists the allowed details per action. With `security_invoker` members
  would need rights on the raw audit table, which holds more than they may see.
- **Warning, 126 functions run as definer for signed-in members: intentional.** The functions are the only way to the data. All
  have an empty `search_path`, no dynamic SQL, no right for visitors, and take the member from `auth.uid()`, never from an
  argument. Each checks ownership, membership, assignment or role.
- **Info, 41 tables with row security and no policy: intentional.** No policy means no access.

## How it was tested

- All 126 functions were read, then called as a visitor, a session without a member, an unrelated member, a former Pod
  member and a reviewer of another case, with every kind of someone else's ID (11,124 calls). A current member was the
  control, to show that the test does notice access.
- Former members, wrong recipients, swapped ID types, and Guild actions with and without the authenticator app: 19 checks.
- Real HTTP requests to PostgREST and Storage, and real calls to a local LiveKit server.
- On staging, over HTTP with two made-up accounts (since removed): joining, leaving, voice notes, links, erasure, the access
  log. This found that hosted Storage names a download differently from the local one; the migration knows both names.
- pgTAP: `280_voice_notes`, `290_calls_meetings`. The new assertions fail without the migration.
