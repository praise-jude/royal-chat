# Deployment guide

## Web
1. Commit and `git push` to `main`. GitHub Actions ("Deploy web") builds and runs the restricted deploy script on the server.
2. Database migrations are **not** run by the deploy. Apply a new file in `db/` *before* pushing code that needs it:
   `scp db/0NN_name.sql server:/tmp/ && ssh server 'sudo -u postgres psql -v ON_ERROR_STOP=1 -d royalchat -f /tmp/0NN_name.sql'`
3. The service is `royal-chat` (systemd, 127.0.0.1:3300, stop timeout 5 s). Cloudflare Tunnel exposes it.

## Phone (Android)
`cd royal-chat-mobile && npx eas build -p android --profile preview` → install link on expo.dev (account judeewah, project royal-chat).

## Backup (database)
Manual: `sudo -u postgres pg_dump -d royalchat --no-owner | gzip > /var/backups/royalchat/royalchat-$(date +%Y%m%d-%H%M).sql.gz` (directory is root-only, 700). Uploaded files live in the `UPLOAD_DIR` of the service and must be copied separately (`rsync`/`tar`).
**Pending decision:** an automatic nightly backup (cron) with 14-day retention and an off-server copy. Not installed yet.

## Rollback
- **Code**: `git revert <commit>` and push (a normal deploy), or redeploy a previous commit.
- **Database**: migrations are additive (new tables/columns). Rolling code back does not require undoing them. To restore data: `gunzip -c backup.sql.gz | sudo -u postgres psql -d <new empty database>`, check it, then swap. Never restore over the live database without a fresh backup first.
- **Phone**: install the previous APK from expo.dev builds.
