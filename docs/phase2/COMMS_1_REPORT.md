# Communication upgrade: report

Voice notes, one-to-one calls and Pod meetings, inside the Inbox and the Pod workspace. Plan: [COMMS_1_PLAN.md](COMMS_1_PLAN.md).
Nothing here is live: both features are **off** until their settings are added, and the two migrations are not applied anywhere
but a throwaway local database.

## 1. What members get

| Where | What |
|---|---|
| Inbox conversation | Text as before; record, listen back, send and play voice notes; audio and video calls; recent calls; missed calls |
| Pod, Meetings tab | Start a meeting now, plan one, answer an invitation, join, cancel, history with who came, add a follow-up task |
| Every signed-in page | Incoming call card with ring; "meeting on now"; "rejoin here"; the call shrinks to a bar while the member works |

## 2. How access works

- One rule decides everything: `private.can_send`, the rule for sending a message in that conversation. Current Pod members; or
  two people who share a Pod with no block either way. The database checks it on every step, not only on joining.
- A join token is made on the server after that check. It lasts two minutes, opens one room for one person, and gives no admin,
  recording or data rights. It carries random ids only: the provider never gets a name, email address or account id.
- An expired token does not disconnect someone who is already in. So leaving a Pod, blocking or ending a call also removes people
  from the room through the provider's server API, and the others' heartbeats repeat it if it fails.
- Voice files are in a private bucket. Ceempod's server reads them as the signed-in member, so the storage policy decides each
  time. There is no public or signed link. Format, length and size are read from the bytes; files with video are refused.
- A voice note is a message, so reporting is unchanged. The assigned safety reviewer can also listen to that one note while the
  report is assigned to them.
- No recording, transcription or AI analysis exists in the code.

## 3. Database changes (two new migrations, no existing one edited)

- `20261227120000_comms_voice_notes.sql`: `private.voice_notes`, `private.voice_erasures`, the private `voice-notes` bucket
  (4 MB; WebM, Ogg or MP4 audio), three storage policies, three functions; `voice` added to what conversations and assigned
  reports return.
- `20261227130000_comms_calls_meetings.sql`: `private.meetings`, `private.meeting_participants`, optional `pod_tasks.meeting_id`,
  triggers that act when someone leaves a Pod or blocks, fourteen functions.

Database limits: 20 voice notes in 10 minutes, 100 a day; 5 calls to one person in 10 minutes, 50 a day; 10 planned meetings per Pod.

## 4. Switching it on (each step needs the founder's approval)

1. Apply the two migrations to the project. Storage must be on in that project.
2. Voice notes: set `VOICE_NOTES=on`.
3. Calls: create a LiveKit project, then set `LIVEKIT_URL` (`wss://…`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on the server.
   Mark the secret as sensitive. With any of the three missing or malformed, calls stay hidden and their addresses answer 404.
4. First, update the privacy policy (section 7).

To switch off: remove the settings. Messages, history and stored notes stay.

## 5. Provider and cost

LiveKit Cloud. The same server is open source (Apache-2.0), so it runs in our tests and could be self-hosted without rewriting the
app. Packages: `livekit-client` 2.26.3 and `livekit-server-sdk` 2.21.0, exact versions.

**The prices below come from secondary sources; livekit.com could not be opened from the build environment. Confirm them on
the [pricing page](https://livekit.com/pricing) before choosing a plan.** Sources: [Orb](https://www.withorb.com/pricing-atlas/livekit),
[UsagePricing](https://usagepricing.com/blueprint/livekit).

| Plan | Per month | Participant minutes included | Data included | Beyond that |
|---|---|---|---|---|
| Build | $0 | 5,000 | 50 GB | hard limits; about 100 people at once |
| Ship | $50 | 150,000 | 250 GB | $0.0005 a minute, $0.12 a GB |
| Scale | $500 | 1,500,000 | not confirmed | $0.0004 a minute, $0.10 a GB |

Estimate for one Pod of 5 meeting for 45 minutes a week: about 1,000 participant minutes a month. With everyone's camera on at
roughly 0.8 Mbit/s per picture, about 23 GB a month; audio only, about 1 GB. So **data, not minutes, runs out first**: the free
plan covers about 2 such video Pods or 5 audio Pods, and Ship about 10 video Pods before extra data at about $3 per Pod a month.

Two other costs: voice notes use about 0.4 MB a minute of Supabase Storage; and each open signed-in tab asks for news every
5 seconds (15 when hidden), about 720 requests an hour, which counts towards Vercel's function use.

## 6. Tests

Run on 27 December 2026 on Linux with Chromium, against a throwaway local Supabase stack and a real LiveKit server (1.14.1).

| Checks | Result |
|---|---|
| New: voice notes, calls, dropped connections, Pod meetings in real browsers (`npm run test:comms-real`) | 45 of 45 |
| Database (pgTAP), 106 of them new | 1,436 of 1,436, plus 38 post-run and fixture assertions |
| Database API (Vitest) | 38 of 38 |
| Unit, 17 new | 259 of 259 |
| Rules and guards | 65 of 65, 620 of 620 |
| Existing app, page, registration, CSP and accessibility checks | 561, 68, 62, 12, 21: none failed |
| Existing real-stack checks: onboarding, profile, learn, review, Pods, workspace, messaging, reports, people, ventures, MFA | none failed |
| Types, lint, formatting, build, secret scan of the browser bundle, `npm audit` (production packages) | clean |

The browser checks found four defects, now fixed: some video never appeared when a camera was announced before its picture
arrived; the preview player had no width; an empty sound element was left behind after a reconnection; and the camera button's
visible and spoken names differed.

Two existing safety tests were extended, not loosened. The database-boundary test used to allow no web requests in app code. It now
allows one file, which refuses every address except this site's own `/api/`, and it also limits which two files may use the call
provider. The lists of approved database functions gained the new names.

Not run: GitHub CI (nothing is pushed), Safari and Firefox, the C1 email checklist (it needs a mail catcher), and the Windows-only
visual baselines. The repository's database wrapper runs only on GitHub's machines or a verified Docker Desktop, so the containers
here were started directly, and five suites ran from temporary copies that load the same fixture files. The generated types file was
extended by a script that reproduces the existing entries exactly; CI's own drift check is still to run.

## 7. Known limits, and decisions still needed

- **Privacy policy (decision needed before launch).** Version 1.0 does not mention voice notes, calls, or LiveKit as a processor.
  The text was not changed.
- **No alert when Ceempod is closed.** A call rings only while the member has Ceempod open. Push notifications are a separate piece of work.
  A ring can take up to 5 seconds to appear, 15 in a hidden tab.
- **Speech in a call cannot be reported as such**, because nothing is recorded. Members can block, leave, and report messages.
- **A Vercel preview cannot be used for a full check as things stand**: the app only accepts a hosted database in production.
  A controlled trial needs either a local stack or a decision about a separate staging project.
- Real phones and Safari were not tested; Chromium with phone emulation was. iPhone recording (MP4) is covered by file tests only.
- Files uploaded around the app, straight to Storage with a member's own session, are limited to declared audio types and size,
  but their bytes and stated length are not checked. They play as audio or not at all.
- If the connection drops after an upload finishes, the member is told to check the conversation first; sending again could duplicate it.
- App-side rate limits are per server instance, as before; the database limits hold everywhere.
- Someone who joins a Pod after a meeting was planned can join it but is not on its list or notified in advance.
- Moments when the provider is unreachable leave no one ringing, but there is no automatic fallback provider.
- Links from meetings to check-ins, decisions and projects are designed (one optional `meeting_id` each), not built: projects and
  decisions are not stored yet.
