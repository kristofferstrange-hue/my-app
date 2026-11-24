# Setup guide — your part (≈30–45 min, one time)

Three legs: **1. tools on your machine → 2. GitHub repo → 3. free Cloudflare hosting**.
After that you only talk to the Scrum Master.

> **Machine choice.** Use a personal machine and personal accounts unless IT has approved
> Claude Code and GitHub for company use. Docker Desktop also needs a paid licence in companies
> with more than 250 employees. This stack does not need Docker, so skip it.

---

## 1. Install the tools

| Tool | Why |
|---|---|
| Git | version control |
| GitHub CLI (`gh`) | create repo, set secrets, trigger deploys |
| Node.js LTS | the app stack and `wrangler` (Cloudflare CLI, installed per project by the team) |
| Python 3 | runs `scripts/backlog.py` |
| Claude Code | runs the agent team |
| VS Code (optional) | read what the team writes |

### macOS
```bash
# Homebrew, if missing: https://brew.sh
brew install git gh node python
brew install --cask visual-studio-code        # optional
curl -fsSL https://claude.ai/install.sh | bash
```

### Windows (PowerShell)
```powershell
winget install --id Git.Git -e
winget install --id GitHub.cli -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Python.Python.3.12 -e
winget install --id Microsoft.VisualStudioCode -e   # optional
irm https://claude.ai/install.ps1 | iex
```
Close and reopen the terminal afterwards so PATH updates.

### Verify
```bash
git --version && gh --version && node -v && python3 --version && claude --version
```
(On Windows use `python --version` if `python3` isn't found.)

### One-time Git identity
```bash
git config --global user.name  "Kristoffer <surname>"
git config --global user.email "you@example.com"   # same email as your GitHub account
git config --global init.defaultBranch main
```

---

## 2. GitHub account + repo

1. Sign up at **github.com/signup** (free) and turn on two-factor authentication
   (Settings → Password and authentication).
2. Log the CLI in:
   ```bash
   gh auth login        # GitHub.com → HTTPS → Yes (authenticate Git) → Login with a web browser
   ```
3. Create the project from the scaffold and push it as a **private** repo:
   ```bash
   mkdir -p ~/code && cd ~/code
   unzip ~/Downloads/agent-team.zip && mv agent-team my-app && cd my-app
   git init && git add -A && git commit -m "Agent team scaffold"
   gh repo create my-app --private --source=. --push
   ```
   Private is fine. The app is public through Cloudflare, not through GitHub.
4. Recommended: protect `main` against force-push and deletion.
   Repo → Settings → Rules → Rulesets → New branch ruleset → target `main` →
   tick *Restrict deletions* and *Block force pushes*.

---

## 3. Free hosting: Cloudflare

**Why Cloudflare:** the free plan needs no credit card and doesn't sleep. Static files are free and
unlimited, server code gets 100,000 requests per day, and there is a free SQLite database (D1).
You get a public HTTPS URL like `https://my-app.<you>.workers.dev`.

| Option | Verdict |
|---|---|
| **Cloudflare Workers/Pages** | **Use this.** Free, always on, static + server + DB |
| GitHub Pages | Static sites only. On the free plan the repo must be public |
| Render free | Full backend, but it sleeps after 15 min idle (≈1 min wake-up) |
| Vercel Hobby | Good, but only for non-commercial use |
| Fly.io | No free tier for new accounts (short trial only) |

### Steps
1. Sign up at **dash.cloudflare.com/sign-up** (free, email only).
2. **Account ID:** Dashboard → *Workers & Pages*. It's shown in the right-hand sidebar
   (or in the URL after `dash.cloudflare.com/`). Copy it.
3. **API token:** profile icon → *My Profile* → *API Tokens* → *Create Token* →
   template **"Edit Cloudflare Workers"** → Account resources: your account → Zone resources:
   *All zones* → *Continue* → *Create Token*. Copy it. It is shown only once.
4. Store both as GitHub secrets. `gh` prompts for each value, so nothing ends up in shell history:
   ```bash
   cd ~/code/my-app
   gh secret set CLOUDFLARE_API_TOKEN     # paste token, Enter
   gh secret set CLOUDFLARE_ACCOUNT_ID    # paste account ID, Enter
   gh secret list                         # check both are there
   ```
5. In `team/PRODUCT.md`, mark both rows in "Accounts & secrets" as provided.

---

## 4. Launch the team

```bash
cd ~/code/my-app
claude
```
1. Accept the **"trust this folder"** prompt. Without it, the permission rules are ignored.
2. Type **`/sprint-start`**. The Scrum Master interviews you, and Sprint 0 ends with a walking
   skeleton on a public `workers.dev` URL.
3. When it asks to `git push` or deploy, approve. Once you trust the flow, move `git push` to
   `allow` in `.claude/settings.json`.

## Checklist
- [ ] Tools installed and `claude --version` works
- [ ] GitHub account with 2FA, `gh auth status` OK
- [ ] Private repo `my-app` pushed, `main` ruleset on
- [ ] Cloudflare account, token + account ID saved as GitHub secrets
- [ ] `claude` started in the repo, folder trusted, `/sprint-start` run
