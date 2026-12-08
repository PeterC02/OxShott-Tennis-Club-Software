# Troubleshooting & FAQ

Find the message or symptom you're seeing.

## Setup problems

### "The club database isn't connected yet"

The app can't find a database.

1. In Vercel, open the project and the **Storage** tab. Is a Neon database listed?
   - **No:** do [Setup Step 3](SETUP.md#step-3-add-the-database).
   - **Yes:** click it, then **Connect Project** (or check **Projects** inside the database page), and make sure *this* project is connected for **Production**.
2. **Redeploy:** **Deployments → ⋯ → Redeploy**. Connecting a database only takes effect after a redeploy.

### The organiser login says the password is wrong, or login is disabled

- Check **Settings → Environment Variables** has `ADMIN_PASSWORD`, spelled exactly like that in capitals, ticked for **Production**.
- After adding or changing it you must **redeploy** (**Deployments → ⋯ → Redeploy**).
- Passwords are case-sensitive. Check you haven't added a space at the end.

### I can't find the repository when importing into Vercel

On the **Import Git Repository** screen, click **Adjust GitHub App Permissions** (or **Configure GitHub App**). Then grant Vercel access to **OxShott-Tennis-Club-Software**.

### The deployment failed (red "Error")

- Open the failed deployment and read the **Build Logs**; the last red lines say why.
- If you didn't change any code, click **Redeploy**. Most one-off failures are network blips.
- If it keeps failing after a code change, roll back: **Deployments**, open an older deployment marked **Ready**, then **⋯ → Promote to Production**.

### The site is slow to load first thing

The free Neon database goes to sleep when nobody uses it. It wakes on the first visit, which can take a couple of seconds. After that it's quick.

---

## On the night

### A member's name isn't in the check-in list

They aren't on the ladder, or they've been archived. In **`/club/admin` → Ladder**:

- **Add players** to add them;
- or **Archived players → Restore** to bring them back.

### "Check-in is open" isn't showing / members can't check in

- Check-in opens **on the day** of the session.
- It's closed for sessions that are **Finished** or **Cancelled**. Use **Reopen session** if you need it again.

### Members can't enter scores

- Members can enter scores only while the session is **live**, which means after round 1 is drawn and before **Finish session**.
- The organiser can always enter or correct scores.

### Speak button missing, or voice doesn't understand

- Voice works in **Chrome** and **Safari** on most phones. If there's no **Speak** button, tap the text box and use the **microphone key on the keyboard** instead.
- Say the court first, then the score: *"court three, six four"*. Words like "love", "nil", "six-four" and "six to four" all work.
- You always see the result, with the names, before it saves. If it's back to front, tap **Wrong way round**.

### Phones aren't updating

- Pages refresh themselves every few seconds while they're open.
- If a phone has been asleep or lost signal, pull down to refresh.
- *"No connection. Check your signal and try again."* means the phone is offline. Club Wi-Fi or moving nearer the clubhouse usually fixes it.

### The draw shows a ⚠ warning

An exclusion couldn't be honoured because of the numbers available, for example only 4 people present and two of them exclude each other. Use **Swap players** to fix it by hand. Only the organiser sees this warning.

### Someone checked in by mistake / the wrong person tapped

On the **Check in** tab, tap the name again to undo.

---

## FAQ

### How much does this cost?

Normally **nothing**:

- Vercel's **Hobby** plan is free.
- Neon's **Free** database plan is free.

A club's usage is far inside both allowances. Vercel's Hobby plan is meant for non-commercial use; if the club wants a formal arrangement, Vercel's **Pro** plan is the paid option.

### Where is our data, and is it backed up?

- Everything (ladder, sessions, check-ins, scores, exclusions) is stored in the Neon Postgres database attached to your Vercel project.
- Neon keeps a short automatic restore history.
- The software itself is in this GitHub repository. Redeploying never touches the data.

### Can more than one person be the organiser?

There's one organiser password. Anyone who knows it can log in on their own phone; each stays logged in for 30 days. To remove access, change the password (see [Setup → Change the organiser password](SETUP.md#change-the-organiser-password)). Changing it logs everyone out.

### Could a stranger mess with the scores?

Only if they have the link, and then only while a session is live. They can't touch the ladder, the draw or finished sessions. The organiser can correct any score. Share the link with members only.

### Can members see who has excluded whom?

**No.** The public pages and the public API never return exclusions. Only the organiser can see them, in the console.

### Can we change the days or times?

Yes: **`/club/admin` → Schedule & courts**. Upcoming sessions update when you save. For one-off extra sessions, use **Sessions → Add an extra session**.

### Can we do singles?

Yes. Set any court to **Singles**, either as the default in **Schedule & courts** or for one night in the session's **Organise** tab. Doubles and singles courts can run side by side.

### What happens with odd numbers?

The draw fills as many courts as it can, in court order, and the rest sit out for that round. Sit-outs rotate, so nobody sits twice before everyone has sat once (as far as numbers allow).

### We need more than 7 courts.

The app supports up to 7 courts per session. A developer can raise the limit in the code; see [Technical notes](TECHNICAL.md).

### How do I reset everything and start again?

In Vercel: **Storage → your database → Settings → Delete**. Then create a new one (Setup Step 3) and redeploy. ⚠ This permanently erases all players, sessions and scores.
