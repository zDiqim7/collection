Good — images are built. But you only built two of four. `artex-worker` and `artex-egress-proxy` are build-only services that the runner instantiates per task, so your first task will die with `No such image: artex-egress-proxy:local` if you skip them. Do that first.

# 0. Finish the build

```bash
cd ~/ARTEX
docker compose --profile build-only build artex-worker artex-egress-proxy
```

CachyOS is native Linux, so you do **not** need the Docker Desktop overlay — host bind mounts enforce POSIX ownership and the isolation self-test passes.

# 1. Start the stack

```bash
docker compose up -d
docker compose ps
curl -sS http://127.0.0.1:8787/api/health
```

`postgres`, `artex` and `artex-runner` must all be `running`, not `restarting`, and health must return `{"ok":true}`. Ports 8787 and 8788 must be free — check with `ss -ltnp | grep -E '8787|8788'` if `up` fails.

# 2. Claim the install

```bash
docker compose logs artex | grep "Setup token"
```

Open `http://localhost:8787` → you land on `/setup` → paste the token → set the admin password. Do this promptly; the token is one-time and the console is otherwise unclaimed.

# 3. Give it a brain (required for anything to happen)

The console runs without an LLM, but no exploration happens without one. **System → LLM** → add a profile.

You're on Venice, so the simplest correct config is an OpenAI-format profile:

- Format: **OpenAI**
- Base URL: `https://api.venice.ai/api/v1` (must end in `/v1` for OpenAI format — this is the opposite of the Anthropic format, which takes the bare host)
- API key: your Venice key
- Click **↻** next to Model to load the catalog, pick a model with solid tool-calling
- **Test connection**, then save

Keyless local option: add an Ollama profile pointing at `http://host.docker.internal:11434/v1` and put `host.docker.internal:11434` in **System → Settings → LLM private endpoints**, otherwise the connection test refuses a private address.

Anthropic/OpenAI direct work too, via `.env` (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) or the same UI page.

# 4. Set concurrency

**System → Settings** → concurrent workers to at least **2** (default 3). A value of 1 serializes everything and makes the planner look stuck. Applies to tasks started afterwards.

# 5. Yes — it needs a target, and a declared scope

ARTEX has a **target gate** that's on by default for tasks with a company or asset rules: the agent can't touch a declared target you haven't approved. So the order is scope first, then task.

1. **Assets → Companies** → create a company (your lab, your domain, whatever).
2. Add scope rows: domains, subdomains, IPs, or ranges. In-scope assets are what the coverage graph counts.
3. Create the task, link the company, and declare the target.
4. Approve the target when the agent asks (or enable **Turbo** on that task to auto-approve only things inside the approved scope).

**Local lab reachability:** worker containers are separate from your host. If your target is a container or service on the host, add this to `.env` and `docker compose up -d artex` again:

```
ARTEX_TASK_EXTRA_HOSTS=host.docker.internal:host-gateway
```

Then scope and declare the target as `host.docker.internal:<port>`. Loopback and metadata IPs are refused, so `127.0.0.1` from inside a worker won't resolve to your host.

# 6. Set a budget

Unset means unlimited spend. In `.env`:

```
ARTEX_TASK_BUDGET_TOKENS=200000
ARTEX_TASK_BUDGET_TURNS=40
```

Practical floor: below 50,000 tokens **no worker starts at all**; 50k–70k gets one worker and then a forced wrap-up. 200k–500k is a reasonable first real run. Also set `ARTEX_NOISE_PROFILE=balanced` so you don't hammer anything.

# 7. Run and supervise

Start the task. What you'll actually see:

- **Sessions** — expand tool calls to see Command vs Output. That's where the truth is.
- **Approvals** — interception gate prompts, target approvals. Argv rules like `["git","push"]` can pre-clear recurring commands.
- **Exploration graph** — intents, facts, findings, and why each branch was taken.
- **Activity** — every gate flip and Turbo decision with who decided.

Expect most planner wake-ups to dispatch zero intents. That's normal — it means no new direction.

# 8. After the run

- **Findings** → each carries a POE level and verification status. `verified` requires a bound proof and verbatim evidence quotes.
- **Retester** agent re-runs a finding to confirm `Still reproducible` / `Fixed` / `Cannot confirm`.
- **Reports/exports** produce the deliverable with proof strength next to each status.
- Traffic store holds the captured request/response pairs; traffic is encrypted at rest with `keys/secret.key`.

# 9. Back it up now, not later

```bash
cp -r keys ~/artex-keys-backup
```

`keys/secret.key` encrypts every stored credential. A database dump without it restores nothing useful. `scripts/backup.sh --with-data` does db + data with rotation, but copy `keys/` separately by hand.

# Targets you can legally point it at

**Zero-setup, explicitly authorized for public scanning:**

- `scanme.nmap.org` — Nmap's own box, scanning authorized
- `testphp.vulnweb.com` — Acunetix's intentionally vulnerable test site
- `demo.testfire.net` — IBM's Altoro Mutual demo bank

**Deliberately vulnerable apps you host yourself (best for learning):**

- OWASP Juice Shop — `docker run -p 3000:3000 bkimminich/juice-shop`
- DVWA, bWAPP, OWASP WebGoat, Metasploitable 2/3, VulnHub images
- PortSwigger Web Security Academy labs (free, per-lab instances)

**Subscription labs:**

- HackTheBox, TryHackMe, Proving Grounds — each box has a VPN-reachable IP; put that IP in scope

**Your own real estate:**

- Your homelab, your VPS, your own domains/subdomains — the most realistic data

**Public programs:**

- HackerOne, Bugcrowd, Intigriti, YesWeHack — read the published scope and rules of engagement and copy only in-scope entries. Respect excluded assets and rate limits; that's what `ARTEX_NOISE_PROFILE` is for.

Start with Juice Shop or `testphp.vulnweb.com` on a low budget to validate the whole loop before you point it at anything that matters.

Want me to walk through creating the first task and scope entries or setting up the interception rules so it doesn't stall on approvals?
