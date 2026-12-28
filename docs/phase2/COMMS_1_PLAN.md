# Communication upgrade: architecture and implementation plan

**Status: written before any code changed (27 December 2026).** Voice notes, one-to-one calls, Pod meetings.
Results, tests and set-up are in [COMMS_1_REPORT.md](COMMS_1_REPORT.md).

## 1. What exists, and what it means for this work

| Finding | Consequence |
|---|---|
| The browser talks only to Ceempod. Supabase is called from the server; session cookies are HttpOnly; the CSP has `connect-src 'self'`. | Voice audio goes through Ceempod's own address. Only call media goes to the provider, and the CSP opens for that one provider only when calls are configured. |
| No service-role key anywhere in the app; a lint rule and a test forbid it. | Storage is used **as the signed-in member**, under row-level security. No provider webhooks: they would need a privileged writer. |
| Every table is private. Members reach data only through functions that take the member from `auth.uid()` and answer "not found" to outsiders. | Meetings follow the same pattern. |
| `private.can_send(conversation, member)` already holds the messaging rules: current Pod member, or a direct pair who share a Pod, no block either way, neither account closing. | It is the **one** authorisation rule for voice notes, calls and meetings, so they can never be looser than messages. |
| Each Pod has one conversation. | Every meeting belongs to a conversation. Direct calls and Pod meetings share one model. |
| Supabase Realtime is off; the Inbox has no live updates. | Incoming calls use a light poll of Ceempod's own address, while someone is signed in. |
| Reports are about one message; the assigned safety reviewer reads exactly that message. | A voice note **is** a message, so reporting works unchanged. That reviewer can also listen to that one note while the report is assigned to them. |
| Tasks and check-ins are real; the "project" page is a planner kept in the browser tab only. | Meetings link to tasks now. Projects, check-ins and decisions wait for a stored model. |
| No per-member counts in a Pod (W-7). | Attendance says who came. No totals, percentages or minutes per person. |
| `Permissions-Policy` blocks camera and microphone. | It must allow them for Ceempod's own pages only. |
| Production needs all configuration on Vercel; previews may not use a hosted database. | Both features are **off until switched on** by environment variables. |

## 2. Provider decision: LiveKit Cloud

| | LiveKit | Daily | Build our own |
|---|---|---|---|
| Interface | Ours: an SDK that supplies tracks | Ours or prebuilt | Ours |
| Accounts for members | None | None | None |
| Way out | Open-source server (Apache-2.0): same API self-hosted | Proprietary | n/a |
| Access | Short signed tokens made on our server, one room each | Tokens | Everything to build |
| Local tests | The real server runs in a container | Hosted only | n/a |
| Running it | Managed, or self-hosted later | Managed | TURN, SFU, regions, on-call |

LiveKit wins on two points that matter here: the same server can be run in CI, in line with "no hosted service in tests", and
leaving the hosted service does not mean rewriting the app.

Provider code sits in two files: `lib/calls/livekit.ts` (server: tokens, closing rooms, removing people) and
`features/calls/media/livekit.ts` (browser: tracks). Everything else uses the two small
interfaces beside them, and a unit test fails if any other file imports the SDK.

## 3. Data model

```
conversations 1─* voice_notes *─1 messages        voice_erasures (files still to delete)
conversations 1─* meetings 1─* meeting_participants *─1 members
                  meetings 1─* pod_tasks (meeting_id, optional)
```

- **meetings**: `kind` direct/pod, `media` audio/video, status `scheduled → live → ended`, `ringing → live → ended`,
  or `declined`, `missed`, `cancelled`. At most one open call per conversation.
- **meeting_participants**: invitation, response, first joined, last seen, left. Its random id is the identity given to the
  provider, so the provider never receives a name, email address or account id.
- Later links (decisions, check-ins, projects) each need only a nullable `meeting_id`, as tasks have now.

## 4. Security design

1. The server checks the session; the database checks membership, blocks and state again on every step.
2. Tokens: made on the server, two minutes to use, one room, one identity, no admin, no recording, no data channel.
3. Someone already connected is not disconnected by an expired token. So leaving a Pod, a block, a decline or an end also
   removes them from the room through the provider's server API, and every remaining participant's heartbeat repeats it.
4. Voice files: private bucket, random names, format, size and duration checked from the bytes, no public or signed URL.
5. Limits in the database and in the app. No recording, transcription or AI analysis exists in the code.

## 5. Stages

A foundation · B voice notes · C one-to-one calls · D Pod meetings · E scheduling, history, attendance, follow-up tasks.
A stage is done only when its database, unit and browser checks pass.
