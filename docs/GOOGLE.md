# Google Calendar: setup and manual test

The CRM creates its own calendar, "Lacus CRM – Follow-ups", in Júlio's Google account and keeps one event in it per open reminder. A completed or canceled reminder deletes its event. The CRM never reads or changes other calendars.

## Scopes (checked against Google's documentation on 2026-11-19)

- `https://www.googleapis.com/auth/calendar.app.created`: according to the Calendar API authorization page, "Make secondary calendars, and see, create, change, and delete events on them". The references for `calendars.insert`, `calendars.get` and `events.*` list this scope.
- `openid email`: only to show the connected account.
- Known limit: `calendarList.list` does **not** accept `calendar.app.created` (only `calendar`, `calendar.readonly`, `calendar.calendarlist` and `calendar.calendarlist.readonly`). That is why the CRM stores the `calendar_id` and reuses it on reconnect; it does not look the calendar up by name.
  If the `google_connections` row is deleted from the database, the next connection creates a new calendar and the old one is orphaned (delete it by hand at calendar.google.com).
- **Renaming the calendar** at calendar.google.com is safe: the CRM uses the stored `calendar_id`, writes the name only when it creates the calendar and never changes it afterwards. Only deleting the calendar (or the `google_connections` row) makes the CRM create a new one, with the default name "Lacus CRM – Follow-ups".

## Step by step in Google Cloud

Use the Google Cloud project you already have (do not create another one).

1. **APIs & Services → Library**: search for "Google Calendar API" and click **Enable**.
2. **Google Auth Platform** (console menu). If it is the first time, click **Get started**.
   - **Branding**: app name ("Lacus CRM"), support email and developer email. If you fill in the app domain links, use the public pages `https://lacuscrm.juliolmuller.com/about` (home page), `/privacy` (privacy policy) and `/terms` (terms of service).
   - **Audience**: user type **External**. Under "Test users", add your Gmail while the app is in testing.
   - **Data Access**: **Add or remove scopes** and check `.../auth/calendar.app.created`. The `openid` and `email` scopes are already basic.
3. **Clients → Create client**: type **Web application**, name "Lacus CRM". Under **Authorized redirect URIs** enter exactly:
   - `http://localhost:3000/api/google/callback`
   - `https://lacuscrm.juliolmuller.com/api/google/callback`

   No wildcard: that is why the connection only works locally and in production (in preview the screen shows "Disponível apenas em produção", meaning "Only available in production").

4. Copy the **Client ID** and the **Client secret** into the `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` variables (`.env.local` and, in production, the project variables on Vercel). Never commit these values.
5. **Publish the app** (Audience → **Publish app** / "In production"). See the next section.

## Why publish to "In production"

Google policy (Google Auth Platform, "Publishing status", consulted on 2026-11-19):

- In **Testing**, a test user's authorization expires in **7 days**, and so does the refresh token (the exception is an app that requests only name, email and profile, which is not the case here). In practice Calendar would stop syncing every week, with `invalid_grant`.
- In **In production**, the app is available to any Google account and the refresh token does not expire by age. For personal use, the "Google hasn't verified this app" screen is acceptable: click **Advanced → Go to Lacus CRM (unsafe)**. Unverified apps are capped at 100 new users; here it is 1.
- Google verification is required for sensitive/restricted scopes and to display a name/logo; it is not needed for personal use.

If Google revokes access anyway (password changed, access removed at myaccount.google.com/permissions, 6 months without use), the CRM detects `invalid_grant`, marks the connection as `needs_reauth` and shows the "Reconectar" (Reconnect) banner.

## Environment variables

| Variable                                   | Use                                                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth client credentials                                                                                       |
| `TOKEN_ENCRYPTION_KEY`                     | AES-256-GCM encryption of the tokens (`openssl rand -base64 32`); tokens are stored as `v1.<iv>.<tag>.<texto>` |
| `NEXT_PUBLIC_APP_URL`                      | base of the redirect (`<url>/api/google/callback`) and of the event links                                      |
| `CRON_SECRET`                              | authenticates `/api/jobs/*` (`followups`, `resume-deals`)                                                      |

## Event description and the ready-to-send message

The description lists, in this order: next action, phone, the plain WhatsApp link, the lead URL and the reminder notes. A reminder with a ready-to-send message (#115) appends a block:

- WhatsApp: `Mensagem pronta (WhatsApp): <wa.me link with the text>`.
- E-mail: `Mensagem pronta (e-mail): <mailto: link with the lead's e-mail, subject, BCC and body>`, then `Assunto:` and `Cco:` when set.
- When the lead lacks the phone or the e-mail: `Mensagem pronta (WhatsApp): sem telefone no lead` or `Mensagem pronta (e-mail): sem e-mail no lead` (never a broken link).
- Other: `Mensagem pronta:` with no link.
- Always followed by `Texto da mensagem:` and the text, so it stays readable (and copyable) when the link is not clickable.

Editing the message resets `sync_status` to `pending` like any other edit, so the event is rewritten on the next sync.

**Length guard.** Message links are percent-encoded, so a 1,500-character text with accents can reach about 9 KB. `buildEvent` keeps the description at or under 8,000 characters (`DESCRIPTION_MAX` in `src/lib/google/event.ts`): when the whole description is over the limit, whatever the cause (a huge next action can do it alone, even with a short link), it drops the link first and keeps the plain text, so a missing link on a long event is expected; if that is still too long, the free room (what is left after the fixed lines and the message text) goes first to the next action and then to the notes, each clipped with an ellipsis when it does not fit and left out entirely when no room is left (the message text always stays). `next_action` has no limit upstream, so a huge one can use all the room and the notes are then omitted; a description that already fits is never clipped. A BCC address is at most 254 characters (`BCC_ADDRESS_MAX`), which keeps the e-mail block bounded. The 8,000 figure is a conservative guard, not a measured Google limit: Calendar's `events` reference does not state a maximum for `description`, and no Google account was reachable from the development environment, so how Calendar renders (auto-links) `mailto:` and long `wa.me` URLs in descriptions on the web and in the Android app is **not verified** yet. The manual test below has steps for the owner to check it; if a link turns out not to be clickable, the plain text already covers it, and if the limit is lower, lower `DESCRIPTION_MAX`.

## Manual test (⏳ depends on the real credentials)

1. `bun run dev`, open `/settings#google` and click **Conectar Google Calendar** (Connect Google Calendar). Authorize (accept the unverified app screen, if it appears). It returns to `/settings?google=connected`, with the status "Conectado (seu e-mail)" (Connected, with your email).
2. In Google Calendar, check that the **Lacus CRM – Follow-ups** calendar exists (time zone America/Sao_Paulo).
3. **Create**: in `/leads/<id>` → **Lembretes** (Reminders) tab, create "Teste" with "Amanhã, 9h30" (tomorrow, 9:30). Within a few seconds the event "Follow-up: <lead> – Teste" appears in the calendar, with a description (next action, phone, WhatsApp link, lead link) and 10-minute and at-time alerts. The reminder's icon in `/reminders` turns green (synced).
4. **Edit**: in `/reminders` → **Editar** (Edit), change the title and the time. The event changes name and time in Calendar (no duplicate).
5. **Complete**: **Concluir** (Complete). The event disappears from Calendar and the reminder goes to **Concluídos** (Completed).
6. **Cancel** (Editar → Cancelar lembrete) and **deleting the lead** also remove the event.
7. **Deleted in Google**: create a reminder, delete the event directly in Calendar and edit the reminder in the CRM: the event is recreated (404/410 → recreate).
8. **Re-sincronizar tudo** (Re-sync everything) in `/settings#google`: with duplicate events in the calendar for the same reminder, only one is left.
9. **invalid_grant**: at myaccount.google.com/permissions remove the app's access, create or edit a reminder and run the job (or wait). The banner "O Google Calendar precisa ser reconectado" (Google Calendar needs to be reconnected) appears; **Reconectar** reactivates it and the pending reminders sync.
10. **Ready-to-send message** (⏳ verify and record the result here): create a reminder with a WhatsApp message and another with an e-mail message (with subject and BCC) on a lead that has a phone and an e-mail; check in Calendar on the web and on the phone that the `wa.me` and `mailto:` links are clickable and open WhatsApp and the mail app with the text filled in, and that a message at the 1,500-character limit still syncs (no error in the reminder's sync icon).
11. **Job**: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" -H "X-Run-Id: teste-1" http://localhost:3000/api/jobs/followups` returns `duplicate:false`; repeating with the same `X-Run-Id` returns `{"duplicate":true}`.

The automated tests (`bun run test:int`) cover the same steps against a simulated Google (in-memory fetch): create, edit, complete, 404/410, backoff, `invalid_grant` and re-sync.
