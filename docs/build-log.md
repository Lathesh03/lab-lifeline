# Build log

Proof that the AWS Amplify skill from the AWS Agent Toolkit was installed and used to build Lab Lifeline.

## 2026-12-08 — Lathesh's PC

- Installed AWS CLI 2.43.4.
- Ran `aws agent-toolkit add-skill --skill-name aws-amplify`.
- Installed aws-amplify (v3) for Claude Code at `C:\Users\lathe\.claude\skills\aws-amplify` and for Cursor at `C:\Users\lathe\.cursor\skills\aws-amplify`.
- Confirmed with `aws agent-toolkit list-installed-skills`.
- Screenshot: [docs/proof/2026-12-08-amplify-skill-install.png](proof/2026-12-08-amplify-skill-install.png).

## 2026-12-08 — cloud agent

- Installed AWS CLI 2.43.5 (`aws --version`: aws-cli/2.43.5).
- `aws sts get-caller-identity` and `aws amplifygen3 app list` both failed with no AWS credentials. No Amplify app, backend, IAM change, Bedrock integration, or deploy was created.
- `aws agent-toolkit add-skill --skill-name aws-amplify --agent cursor` installed aws-amplify (v3) to `~/.cursor/skills/aws-amplify`. `aws agent-toolkit list-installed-skills` showed that path. The install did not ask for AWS credentials.
- Vendored that folder into `.cursor/skills/aws-amplify/`. The installer did not include a license file. The Apache-2.0 `LICENSE` in that folder is copied from the toolkit repository (https://github.com/aws/agent-toolkit-for-aws, `main` branch) so the notice stays with the skill.
- Read `.cursor/skills/aws-amplify/SKILL.md` and used Amplify Gen 3 only.
- Docker is not installed on this machine. Followed `references/backend-local-setup.md`: did not install Docker, and did not run `aws amplifygen3 local run` (it needs Docker). Did not switch to a cloud backend, because that would create an app in the account and there are no credentials.
- `aws amplifygen3 local init --type fullstack --app lab-lifeline --skip-install` wrote `amplify.jsonc` (`references/getting-started.md`, `references/backend-start.md`, `references/backend-local-setup.md`). The deploy block uses `npx @aws-amplifygen3/adapter-nextjs` and output `.amplify`.
- `aws amplifygen3 local migration create --description "create lab lifeline tables"` created `migrations/20261208200948_create_lab_lifeline_tables.sql` (`references/backend-migrations-create.md`). SQL in that file adds `profiles`, `error_reports`, and `hint_steps`, with grants and row level security in the same file (`references/backend-auth-grants-rls.md`, `references/backend-auth-policies.md`). `local migration apply` was not run, because the local stack is not running.
- Sign-in code follows `references/backend-sdk-server.md` and `references/backend-page-with-login.md` (`next.config.ts` inlines `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`). The hint route follows `references/integration-aws.md` (Vercel AI SDK `ai` plus `@ai-sdk/amazon-bedrock`, model id from `BEDROCK_MODEL_ID` or `AI_MODEL_ID`, region from `BEDROCK_REGION`). It was not connected: `aws amplifygen3 integration connect bedrock` creates an account resource and needs credentials plus a yes.
- Local `npm run dev` uses the mock hint provider because `BEDROCK_REGION` is unset. The screen says so.

Not run, on purpose: `aws amplifygen3 create`, `aws amplifygen3 deploy`, `aws amplifygen3 integration connect bedrock`, `aws amplifygen3 local run`, `aws amplifygen3 local migration apply`.

## 2026-12-16 — escalating hints and local times

- Hint 2 was paraphrasing Hint 1. The coach prompt now says what each level must add, quotes facts taken from the scrubbed error, and includes the earlier hints. A reply that repeats an earlier hint, skips those facts, or pastes a command is retried once. If it still misses, the stored hint is a grounded sentence from the same ladder the mock provider uses. Still no full policy or command. Scrubbing, the 6,000-character cap, the hourly limit of 30, sign-in, and the model id from `AI_MODEL_ID` or `BEDROCK_MODEL_ID` are unchanged.
- Instructor times were formatted in the server zone, so 2:27 PM US Eastern showed as 7:27 PM. Report times now render in the viewer's zone. An inline script corrects the server HTML before paint, which is the Next.js pattern that avoids a hydration mismatch.
- A new preview backend has no users, so the documented demo passwords were rejected. The first sign-in with those passwords creates the account. `instructor@example.com` may store the instructor role.
- An explicit deny (service control policy, resource policy, permissions boundary, or session policy) was coached like a missing Allow. Those hints now say an Allow cannot override it, name the policy type in the error, and point an admin at that place. An assumed role is described as a role, not a user.
- Preview clocks stayed on UTC. Database timestamps use `+00:00`, and the browser script only accepted a `Z` suffix, so it never ran and the server text stayed. The script now accepts offsets, and the clock also updates to the viewer's zone after the page loads.
- A traceback with a later exception (for example a KMS failure after a Step Functions deny) is mentioned at each hint level.
- A systemd log with an SELinux AVC denial was coached as an ordinary file-permission problem, and Hint 2 talked about the first path in the log. An AVC denial is now its own case: the hints name the denied permission and file, and they still mention a later Permission denied on the program the service tried to start.

## 2026-12-25 — light and dark mode, and a quieter layout

- The header now has a light/dark toggle. The first visit follows the computer. A click is stored in the browser. An inline script sets the theme before first paint so the page does not flash the other mode.
- Colors moved onto tokens so cards, inputs, hints, and the dashboard stay readable in both modes. The page background is one wash on `html`, which removes the faint left-edge seam.
- Hint 1 from Bedrock sometimes arrived as `for./deploy.sh`. The learner view inserts the missing space before a relative path. Stored hints and the hint tests are unchanged.
- Light mode is now black on white. Dark mode is white on black. Buttons, bars, and badges use the same two colors, with gray for muted labels and borders.

## 2026-12-25 — QA fixes for scrubbing and the sample banner

- A paste that said `secret` and then a 40-character AWS secret key kept the secret. The scrubber now removes that form as well as `aws_secret_access_key=...`.
- The instructor banner said every report was made-up sample data even when real reports were listed too. It now says that only some rows are sample data when the list is mixed.
- Account IDs and ARNs stay in the stored error. Hints use those values, and they are not treated as secrets.
