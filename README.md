# 🎾 Oxshott Tennis Club · Club Night

**Check-in, fair doubles and singles draws, live scores and leaderboards for club nights, all from members' phones.**

One web link for the whole club. Members tap their name when they arrive and see their court. They say or type the score when they come off. The organiser draws each round with one tap, and every phone updates within seconds.

---

## 📍 Start here

| I want to… | Read | Time |
|---|---|---|
| **Put it online for the first time** | **[Setup guide](docs/SETUP.md)** | 10 minutes, once |
| **Run a club night** (organiser) | [Organiser guide](docs/ORGANISER_GUIDE.md) | 5-minute read |
| **Play at a club night** (members) | [Member guide](docs/MEMBER_GUIDE.md) | 2-minute read |
| **Fix something** | [Troubleshooting & FAQ](docs/TROUBLESHOOTING.md) | As needed |
| **Change the code** | [Technical notes](docs/TECHNICAL.md) | Developers only |

---

## ✅ What it does

### For members: no account, no password, no app to install

- **Schedule.** Club sessions every Tuesday, Wednesday and Saturday. Tap **I'm coming** so the organiser knows numbers.
- **Check in on arrival.** Tap your first name.
- **Your court.** See every court and who's on it, with ladder positions (e.g. `#4 Sam & #11 Jo v #6 Alex & #9 Priya`). Your court is highlighted.
- **Scores by voice or typing.**
  - Tap **Speak** and say *"court 3, six four"*, or type two numbers.
  - You confirm the names and score before it saves.
- **Who's with who.** Everyone's partners and opponents, round by round.
- **Leaderboard** for tonight, and a **Season table** for 30 days, 3 months, 12 months or all time.
- **Private exclusion.** Name **one** person you'd rather not play with or against. The draw never puts you on the same court, and nobody else can see your choice.

### For the organiser: one password

- **Club ladder** ranked best to worst. Paste the whole list at once, then move, edit or archive players.
- **Weekly schedule** and default courts. Sessions are created automatically a few weeks ahead.
- **Up to 7 courts per session**, each **Doubles**, **Singles** or **Not in use**.
- **One-tap draw** for each round (3–4 rounds a night):
  - fair sit-outs;
  - no repeat partners and few repeat opponents;
  - balanced pairs (stronger with weaker);
  - exclusions always honoured.

  Choose the format: **Level courts** (strongest on court 1), **Mixed courts** or **Pure random**.
- **On-the-night fixes:**
  - check in late arrivals;
  - swap players;
  - redraw or delete a round;
  - correct any score;
  - **Finish session**, which locks the scores.

---

## ⚡ Setup at a glance

> The full click-by-click version, with what you should see at each step, is in the **[Setup guide](docs/SETUP.md)**.

1. **[vercel.com](https://vercel.com) → Add New → Project →** import this repository. Add the environment variable **`ADMIN_PASSWORD`**, then **Deploy**.
2. **Storage → Create Database → Neon (Postgres) → Connect** to the project.
3. **Deployments → ⋯ → Redeploy.**
4. Open **`https://YOUR-SITE.vercel.app/club/admin`**, log in and paste the ladder (best first, one name per line).
5. Send members **`https://YOUR-SITE.vercel.app/club`**.

No code, no command line, nothing to install.

---

## 🔗 The links

| Page | Address | Who |
|---|---|---|
| **Home**: today, schedule, results | `/club` | Everyone. **This is the link to share.** |
| A session: check in, courts, scores, leaderboard | `/club/s/<number>` | Everyone (reached from Home) |
| Season table | `/club/season` | Everyone |
| My exclusion | `/club/me` | Each member, privately |
| Organiser console | `/club/admin` | Organiser only |

The bare address sends people straight to `/club`.

---

## 🗓️ A club night in six taps (organiser)

1. Open tonight's session and go to **Organise**. Check the courts, then **Save layout**.
2. Members **check in** on their phones. Use **Check someone in** for anyone without a phone.
3. **Draw round 1.**
4. Players enter scores. The leaderboard updates live.
5. **Draw round 2**, **3**, **4**. Late arrivals are included automatically.
6. **Finish session.**

The detail, and a table of what to do when things go wrong, is in the **[Organiser guide](docs/ORGANISER_GUIDE.md)**.

---

## 💷 Cost

Normally **£0**: Vercel's free **Hobby** plan plus Neon's free database. A tennis club's usage is far inside both allowances. See the [FAQ](docs/TROUBLESHOOTING.md#faq).

---

## 🔒 Privacy & security

- **Members don't log in.** This is deliberate, to keep the night fast. Anyone with the link can check in and enter scores while a session is live, so share it with members only.
- **Only the organiser** can change the ladder, schedule, courts or draw, or correct a score after the session is finished.
- **The organiser password is never in the code.** It lives only in Vercel's environment variables. Login uses a signed, httpOnly cookie valid for 30 days.
- **Exclusions are write-only.** The public pages and the API never reveal them, not even to the member who set one. Only the organiser can see them.
- **Your data stays in your database:** the Neon database attached to your Vercel project. Nothing is sent anywhere else.

---

## 💻 Run it on your own computer (optional)

Requires [Node.js](https://nodejs.org) 18.18 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000/club>. No database setup is needed: a built-in one is saved in `.clubdata/`. The organiser password is **`clubadmin`** unless you set `ADMIN_PASSWORD` in `.env.local` (see `.env.example`).

---

## 📁 What's in this repository

```
app/club/          the pages members and the organiser use
app/api/club/      the server API
lib/club/          the rules, the draw, the database, the score parser
components/club/   shared screen components
docs/              setup, organiser, member, troubleshooting and technical guides
```
