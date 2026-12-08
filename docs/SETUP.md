# Setup guide: online in 10 minutes

You do this **once**. You need:

- a **GitHub account** that can see this repository (you already have one if you're reading this on GitHub);
- about **10 minutes**;
- a **password** you'll use as the organiser. Pick something long, such as `ServeAndVolley-Oxshott-2027`. Write it down somewhere safe.

You don't need to install anything, use a command line or write any code.

> **Words used below**
> - **Vercel** is the website that runs the app for you, free.
> - **Neon** is the database that stores everyone's names, sessions and scores. You create it from inside Vercel in two clicks.
> - **Deploy** means "put the latest version online".

---

## Step 1: Create a Vercel account (skip if you have one)

1. Go to **<https://vercel.com/signup>**.
2. Choose **Hobby** (the free plan) and enter your name.
3. Click **Continue with GitHub** and approve the access it asks for.

✅ **You should now see** your Vercel dashboard.

---

## Step 2: Import this repository

1. On the Vercel dashboard click **Add New…**, then **Project**.
2. Under **Import Git Repository**, find **OxShott-Tennis-Club-Software** and click **Import**.
   - **Can't see it?** Click **Adjust GitHub App Permissions** (or **Configure GitHub App**). Allow Vercel to access this repository, then come back.
3. On the **Configure Project** screen:
   - **Framework Preset** should already say **Next.js**. Leave it.
   - **Root Directory**: leave it as `./`.
   - Leave **Build and Output Settings** alone.
4. Open **Environment Variables** and add one:

   | Key | Value |
   |---|---|
   | `ADMIN_PASSWORD` | *your organiser password* |

   Click **Add**.
5. Click **Deploy**.

⏳ Wait about a minute.

✅ **You should now see** *"Congratulations!"* and a preview of your site.

> **Don't worry yet** if opening the site now shows *"The club database isn't connected yet"*. Step 3 fixes that.

---

## Step 3: Add the database

1. Click **Continue to Dashboard**, or open the project from your Vercel dashboard.
2. Click the **Storage** tab at the top.
3. Click **Create Database**, choose **Neon** (shown as *Serverless Postgres*), and click **Continue**.
4. Accept the terms if asked, keep the suggested name and region, choose the **Free** plan, and click **Create**.
   - **Region tip:** pick a London or Europe region if offered. Pages will load faster in Oxshott.
5. When asked which project to connect, choose **this project**. Tick **all** environments (Production, Preview and Development), then click **Connect**.

✅ **You should now see** the database listed under the Storage tab. Under **Settings → Environment Variables** you'll find a set of new variables beginning `DATABASE_URL` / `POSTGRES_`. Vercel added them for you; **don't edit them**.

---

## Step 4: Redeploy (so the app picks up the database)

1. Click the **Deployments** tab.
2. On the top deployment, click the **⋯** (three dots) on the right, then **Redeploy**, then **Redeploy** again to confirm.

⏳ Wait about a minute.

✅ **You should now see** a green **Ready** status.

---

## Step 5: Find your link

On the project's **Overview** tab, under **Domains**, you'll see something like:

```
oxshott-tennis-club-software.vercel.app
```

That's your site. The two addresses that matter:

| Who | Address |
|---|---|
| **Members** | `https://oxshott-tennis-club-software.vercel.app/club` |
| **Organiser** | `https://oxshott-tennis-club-software.vercel.app/club/admin` |

(Use your own domain if it differs.)

✅ **Open the members link.** You should see the club's home page with upcoming Tuesday, Wednesday and Saturday sessions.

---

## Step 6: Log in as organiser and load the ladder

1. Open **`…/club/admin`** on your phone or computer.
2. Enter your organiser password and tap **Log in**. Your phone stays logged in for 30 days.
3. In the **Ladder** tab, find **Add players**. Paste your ladder **best player first, one per line**, as *First Surname*:

   ```
   Alex Morgan
   Sam Patel
   Jo Fraser
   …
   ```
4. Tap **Add players**.

✅ **You should now see** the ladder numbered `#1`, `#2`, `#3`… in your order.

Then check the **Schedule & courts** tab. The defaults are:

- Tuesday 19:00, Wednesday 19:00 and Saturday 14:00;
- 7 doubles courts;
- 4 rounds;
- **Level courts** format.

Change anything that's wrong and tap **Save schedule & courts**.

---

## Step 7: Share it with members

Send members the **members link** (`…/club`) with a short note, for example:

> Club nights now run on our phones. Bookmark this: **https://YOUR-SITE.vercel.app/club**
> When you arrive, open it, tap *Check in* and tap your name. Your court appears on the *Courts* tab. Enter your score when you come off (type it, or tap *Speak* and say "six four").
> Optional: set one person you'd rather not be drawn with or against at …/club/me. It's private.

You can also print or forward the [Member guide](MEMBER_GUIDE.md), or put a QR code of the link on the clubhouse noticeboard. Any free QR generator works.

**🎾 Done.** Read the [Organiser guide](ORGANISER_GUIDE.md) before your first night.

---

## Optional extras

### Use a nicer address (e.g. `clubnight.oxshotttennis.co.uk`)

1. In Vercel, open **Settings → Domains → Add**.
2. Type the address you want.
3. Vercel shows one DNS record to add at whoever manages the club's domain. Add it there.

Usually live within an hour.

### Change the organiser password

1. **Settings → Environment Variables**: find `ADMIN_PASSWORD`, click **⋯ → Edit**, change the value and save.
2. **Deployments → ⋯ → Redeploy.**

This logs out every device that was logged in as organiser.

### Let a second person run club nights

There is one organiser password. Give it to the person running the night and change it when you need to.

### Updates to the software

If someone pushes a change to the **main** branch of this repository on GitHub, Vercel puts it online automatically within about a minute. Your data is untouched: it lives in the database, not in the code.
