# MaanSathi

A free mental wellbeing companion website. Visitors tell the AI how they feel and get warm, practical suggestions grounded in CBT, DBT, ACT, behavioural activation and self-compassion. It also has mood check-ins with a 14-day chart, guided breathing, 5-4-3-2-1 grounding, a CBT thought record with AI reframing, a gratitude log, a skills toolkit, a small-steps planner, a safety plan and crisis helplines.

Visitors don't sign in to anything. Everything they save stays in their own browser.

## How it works

```
public/index.html   the whole website (design, tools, chat screen)
api/chat.js         a small server function: takes the chat, calls Google's Gemini AI, streams the reply back
lib/prompts.js      MaanSathi's therapist instructions (kept on the server)
server.js           only for running it on your own computer
```

The AI key lives only on the server, so visitors can never see or misuse it. Each visitor is limited to 6 messages a minute and 60 a day, so one person can't use up the free quota.

## Put it online for free (about 15 minutes, no credit card)

You'll make three free accounts: Google AI Studio, GitHub and Vercel.

### 1. Get a free Gemini API key
1. Go to https://aistudio.google.com and sign in with a Google account.
2. Click **Get API key**, then **Create API key**.
3. Copy the key and keep it private. Don't put it in any file or share it.

### 2. Put the code on GitHub
1. Make a free account at https://github.com.
2. Click **New repository**, name it `maansathi`, and click **Create repository**.
3. On the new page, click **uploading an existing file**.
4. Drag in everything inside this `maansathi-site` folder: the `api`, `lib` and `public` folders, plus `package.json`, `server.js` and `README.md`.
5. Click **Commit changes**.

### 3. Deploy on Vercel
1. Go to https://vercel.com and sign up with your GitHub account on the free **Hobby** plan.
2. Click **Add New**, then **Project**, and import your `maansathi` repository.
3. Open **Environment Variables** and add:
   - Name: `GEMINI_API_KEY`
   - Value: the key from step 1
4. Click **Deploy**.

After about a minute you get a public link like `https://maansathi.vercel.app`. Anyone can open it and chat, with no sign-in.

## Optional settings (Vercel, then Settings, then Environment Variables)

| Name | What it does | Default |
|---|---|---|
| `GEMINI_MODEL` | Which Gemini model to use. If Google retires a model, put the new name here. | `gemini-3.5-flash-lite` |
| `RATE_PER_MINUTE` | Messages one visitor can send per minute | `6` |
| `RATE_PER_DAY` | Messages one visitor can send per day | `60` |

After changing a setting, redeploy from the **Deployments** tab.

## Good to know

- **It stays free.** If the free Gemini quota for the day runs out, visitors see "MaanSathi has had a lot of messages just now" until it resets. Google does not charge you, as long as you never add billing to your AI Studio project.
- **Privacy.** On the free tier, Google may use chats to improve its products. The site tells visitors not to share names or other identifying details.
- **Not a replacement for care.** MaanSathi says clearly that it is an AI and not a therapist. When someone writes about suicide or self-harm, it shows crisis helplines. Please check the helpline numbers on the Get help page are still current before you present it.

## Run it on your own computer (optional)

Install Node.js 20 or newer from https://nodejs.org, then in this folder run:

```powershell
$env:GEMINI_API_KEY = "your-key-here"
npm start
```

Then open http://localhost:3000.
