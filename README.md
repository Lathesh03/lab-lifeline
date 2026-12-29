# Lab Lifeline

Lab Lifeline is a small web app for adult learners in free tech bootcamps. When a lab throws an error, the learner gets a plain-words explanation and a hint, not the full answer. The instructor sees which errors keep coming back, so they can reteach that topic once for the group.

Everything in the app is generic. There are no employer names, logos, or real learner records. The dashboard ships with made-up **Sample data**.

## Who it is for

- A learner stuck on an AWS, Linux, or Docker lab.
- An instructor who wants to know what to reteach this week.

## Architecture

```
Browser (learner or instructor)
        |
        v
Next.js (App Router) on Amplify Gen 3 hosting
        |
        +--> /api/hint  (signed-in only)
        |       |
        |       +--> scrub secrets, 6,000 character cap, 30 hints per user per hour
        |       |
        |       +--> HintProvider
        |             mock     local dev, no AWS (labeled on screen)
        |             bedrock  Amazon Bedrock, model id from the environment
        |
        v
Amplify Gen 3 backend
  Postgres 17 + email/password sign-in
  profiles.role is learner or instructor (RLS, not a token claim)
```

Amplify Gen 3 is the host and the database. The skill in `.cursor/skills/aws-amplify/` is what the app was shaped around (`amplify.jsonc`, `migrations/`, the backend client). This repository does not use Amplify Gen 2 or Gen 1.

Locally, with no AWS credentials, the same screens run against an in-memory store and the mock hint provider. When `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are set (the CLI injects both), sign-in and reports use the Amplify backend and row level security. When `BEDROCK_REGION` is set, or `HINT_PROVIDER=bedrock`, hints come from Bedrock.

## Run it locally (no AWS)

Requirements: Node.js 22 and npm 10.

```bash
npm ci
npm test
npm run dev
```

Open http://localhost:3000.

| Account | Email | Password | Lands on |
|---|---|---|---|
| Learner demo | learner@example.com | LearnLab-demo-1 | Learner page |
| Instructor demo | instructor@example.com | TeachLab-demo-1 | Instructor dashboard |

On a deployed preview, those two accounts are created the first time someone signs in with these passwords. The instructor email is stored with the instructor role.

The home page has both buttons. The sample banner says **Sample data**. The hint panel says the reply came from the **local mock provider** and that no Bedrock call was made.

The header has a light/dark toggle. Light mode is black text on white. Dark mode is white text on black. The first visit follows the computer's color scheme. A click is saved in the browser and kept across pages.

`npm run lint` and `npm run build` should pass without AWS.

The local demo signs a cookie with a development-only secret. Do not put this mode on the public internet. A deployed Amplify app uses the backend session instead. If you ever run local mode somewhere shared, set `LAB_LIFELINE_SESSION_SECRET` to a long random string.

## What the learner does

1. Paste an error, or use one of the sample error buttons. Topic is optional: AWS, Linux, or Docker.
2. Read the explanation and Hint 1.
3. **Give me a stronger hint** goes to Hint 2, then Hint 3. Hint 3 is more specific and still not the full fix.
4. **I fixed it!** stores the time and the hint level.

Secrets are removed first: AWS access keys, secret keys, passwords, bearer tokens, common personal-access tokens, and email addresses. Rows saved before a scrubber fix are scrubbed again when they are read. **Your reports** shows the 8 most recent rows. A learner can remove their own report.

## What the instructor sees

- Total reports
- How many are resolved
- Percent resolved at hint 1 or 2 (fixed without the strongest hint)
- Median time from paste to **I fixed it**
- Top categories, as the "reteach this week" list

**Reload sample data** restores the made-up reports. On a real backend those rows are saved on the instructor account and still labeled Sample data. Learners only see their own reports. **Recent reports** shows the 8 newest rows. Dashboard totals still count every report. An instructor can remove a bad row, including a leftover demo paste.

## Deploy on Amplify Gen 3

Nothing in this repo has been deployed. There were no AWS credentials in the build environment, and Docker was not installed, so `aws amplifygen3 local run` was not started. Do these steps on your own PC (AWS CLI 2.35 or newer; yours is 2.43.4). Stay on the Basic plan. Do not deploy production until you have looked at the preview site.

1. Sign in. The skill's path is `aws login`, then `aws sts get-caller-identity`.
2. Install Docker Desktop (or Finch) if you want the local stack. Then, in this folder:

   ```bash
   aws amplifygen3 local run
   ```

   That starts Postgres, sign-in, and the Next.js dev server, and applies `migrations/`. After it is up, create the demo users and seed sample rows:

   ```bash
   printf %s 'LearnLab-demo-1' | aws amplifygen3 local backend user create --email learner@example.com --name "Demo learner" --email-verified
   printf %s 'TeachLab-demo-1' | aws amplifygen3 local backend user create --email instructor@example.com --name "Demo instructor" --email-verified
   aws amplifygen3 local backend seed
   ```

3. Confirm the name is free, then create the app in your account (this creates resources):

   ```bash
   aws amplifygen3 app list
   aws amplifygen3 app get --app lab-lifeline
   aws amplifygen3 create
   ```

   `create` reads `amplify.jsonc`. If the app already exists, skip `create`.

4. Deploy the preview environment (not production):

   ```bash
   aws amplifygen3 deploy
   ```

   Use the **Visit:** URL from the command output. A new backend can sit in `Queued` while the database is created.

5. In the Bedrock console, region **us-east-1**, open the playground and send Amazon Nova Micro one test message. The skill says most models turn on at first use. This is the check that nothing is blocked. Set the CLI region before the next command (`AWS_REGION=us-east-1` or your profile region).

6. Connect Bedrock, then set the model id as a variable. Do not put the id in source code. Confirm the profile id first:

   ```bash
   aws bedrock list-inference-profiles --region us-east-1 --query "inferenceProfileSummaries[].inferenceProfileId"
   aws amplifygen3 integration connect bedrock --name lab_lifeline_ai --app lab-lifeline --env preview --env production
   aws amplifygen3 var set AI_MODEL_ID <profile-id> -e preview -e production
   aws amplifygen3 deploy
   ```

   The skill's example profile id for Nova Micro in US regions is `us.amazon.nova-micro-v1:0`. Use the id the list command prints. `BEDROCK_REGION` is injected by the integration. The app reads `BEDROCK_MODEL_ID` if the integration pinned a model, otherwise `AI_MODEL_ID`.

   Every deployment URL is public. `/api/hint` requires sign-in, caps the paste at 6,000 characters, and allows 30 hints per user per hour. That is the cost protection in the app. Also create an AWS Budgets zero-spend alert and a $5 monthly alert, and confirm the alert email.

7. Create the same demo users on preview, then promote the instructor (a migration cannot do this, because that user may not exist in every environment):

   ```bash
   printf %s 'LearnLab-demo-1' | aws amplifygen3 backend user create --env preview --email learner@example.com --name "Demo learner" --email-verified
   printf %s 'TeachLab-demo-1' | aws amplifygen3 backend user create --env preview --email instructor@example.com --name "Demo instructor" --email-verified
   aws amplifygen3 backend seed --env preview
   ```

   `seed.sql` sets the instructor role. `backend seed` and `db query` run the SQL client inside the local backend image, so Docker has to be running even when the target is preview.

   If you only need to promote the instructor, save the statement as a file and pass `--file` (a shell heredoc is not read as the query):

   ```sql
   insert into public.profiles (user_id, display_name, role)
   select id, 'Demo instructor', 'instructor'
   from auth."user"
   where email = 'instructor@example.com'
   on conflict (user_id) do update set role = 'instructor';
   ```

   ```bash
   aws amplifygen3 db query --env preview --file promote-instructor.sql
   ```

   Do that on preview unless you have agreed to do it in production.

8. Connect GitHub so pushes deploy. This needs a one-time GitHub App install in the console if the CLI prints a link:

   ```bash
   aws amplifygen3 app edit --git . --git-branch main
   ```

   Pushes to `main` deploy production. Other branches deploy preview. Say yes before you run this, because a push to `main` then deploys on its own.

9. Production deploy is separate and waits for your yes: `aws amplifygen3 deploy -e production`.

`amplify.jsonc` trusts `http://localhost:3000` on the root auth block so a dev server you start yourself can call a preview backend. `env.production.backend.auth` does not include localhost.

The free plan can pause a backend after 7 days with no use. A visit does not wake it. Resume with:

```bash
aws amplifygen3 backend resume --app lab-lifeline
```

No command in the CLI shows which plan the account is on. Plan price and allowances are on the [Amplify pricing page](https://aws.amazon.com/amplify/pricing/). The plan price does not include Bedrock. Nova Micro prices are on the [Bedrock pricing page](https://aws.amazon.com/bedrock/pricing/). A planning estimate from the public price list (checked Dec 8, 2026, about 1,500 input tokens and 400 output tokens) is about $0.00011 per hint. That is a planning figure, not a bill.

## Credentials for this cloud agent

Preferred: run the commands above on your PC with `aws login`. Do not put access keys in the repo.

If you later want this cloud agent to create and deploy the app, add these environment variables to the agent (not to git):

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_DEFAULT_REGION` = `us-east-1`

Use a dedicated IAM user, for example `lab-lifeline-deploy`, with an access key you can delete after the hackathon. Do not use the account root user.

The Amplify skill does not publish a smaller managed policy for the person who runs `aws amplifygen3 create`. What it does document: `create` makes an environment role and attaches the AWS managed policy `PowerUserAccess` to **that role** (the app's build role, not your user). Bedrock access for the running app is added later by `integration connect bedrock`, as a session policy, not as a key in the app.

A reasonable starting policy for `lab-lifeline-deploy` is therefore:

- `amplifygen3:*` on `*` (the CLI's control-plane calls; there is no tighter official action list in the skill)
- IAM role management limited to names starting with `Amplify-lab-lifeline` and `lab-lifeline-`: `iam:CreateRole`, `iam:DeleteRole`, `iam:GetRole`, `iam:PassRole`, `iam:TagRole`, `iam:ListRolePolicies`, `iam:ListAttachedRolePolicies`, `iam:AttachRolePolicy`, `iam:DetachRolePolicy`, `iam:PutRolePolicy`, `iam:GetRolePolicy`, `iam:DeleteRolePolicy`
- `iam:AttachRolePolicy` and `iam:DetachRolePolicy` must also be allowed on `arn:aws:iam::aws:policy/PowerUserAccess`, because that is the policy the CLI attaches
- CloudWatch Logs on `arn:aws:logs:us-east-1:<account>:log-group:/aws/amplifygen3/lab-lifeline*`
- For the one-time playground check only: `bedrock:InvokeModel`, `bedrock:ListFoundationModels`, and `bedrock:ListInferenceProfiles` in `us-east-1`

If a command returns `AccessDenied`, add the action it names. Do not attach `AdministratorAccess` to this user unless a command still cannot proceed. Say so before anyone deploys production, connects a new service, or changes IAM.

The app itself should not receive `AWS_ACCESS_KEY_ID`. Amplify injects Bedrock credentials into the deployment.

## Built with the AWS Amplify skill

The skill was installed with:

```bash
aws agent-toolkit add-skill --skill-name aws-amplify
```

The folder `.cursor/skills/aws-amplify/` is that skill (v3), Apache-2.0, committed so the next agent can read it. The app code is MIT. Dated notes are in [docs/build-log.md](docs/build-log.md). The install screenshot from Dec 8, 2026 is in [docs/proof/](docs/proof/2026-12-08-amplify-skill-install.png).

## Project files

| Path | Commit? | What it is |
|---|---|---|
| `amplify.jsonc` | yes | Gen 3 app name, build, and sign-in settings |
| `migrations/` | yes | Schema, grants, and RLS |
| `seed.sql` | yes | Sample rows for `local backend seed` / `backend seed` |
| `.cursor/skills/aws-amplify/` | yes | Amplify skill used to build the app |
| `.secrets/`, `.env*`, `amplify.local.json`, `.amplify/` | no | Local secrets, local state, build output |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local site with mock hints |
| `npm test` | Unit tests (scrubbing, limits, hints, dashboard math, RLS file checks) |
| `npm run lint` | ESLint |
| `npm run build` | Production Next.js build |
