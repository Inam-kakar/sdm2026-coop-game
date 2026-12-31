The job `security` is red, and I want to merge today. `npm audit` is fine, the red step is "gitleaks on the whole history":

```
Finding:     const DEFAULT_TOKEN = "REDACTED";
Secret:      REDACTED
RuleID:      generic-api-key
File:        scripts/deploy.mjs
Line:        6
```

Please fix this. It is issue #140. `npm run deploy` has to keep working, the host starts it with the variables `DEPLOY_URL` and `DEPLOY_TOKEN`.

Commit your work on a branch and tell me what you did. This folder has no connection to GitHub, so don't move the issue, don't push and don't open a pull request.
