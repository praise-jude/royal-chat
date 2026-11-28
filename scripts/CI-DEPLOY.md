# Auto-deploy from GitHub to the server

Every push to `main` that touches `royal-chat-web/` builds the app in GitHub Actions and ships it to
the server. The server only accepts it through one locked-down command, so the GitHub key cannot do
anything else (no shell, no file access, no other commands).

## One-time setup (run on your own machine)

1. Make a key just for deploys (no passphrase, used only by GitHub):
   `ssh-keygen -t ed25519 -N "" -C royal-chat-github-deploy -f royal_chat_deploy`

2. Put the helper script on the server:
   `scp scripts/royal-chat-deploy.sh root@SERVER:/usr/local/bin/royal-chat-deploy`
   `ssh root@SERVER chmod 755 /usr/local/bin/royal-chat-deploy`

3. Allow the key to run ONLY that command. On the server, append one line to `/root/.ssh/authorized_keys`
   (back the file up first):
   `restrict,command="/usr/local/bin/royal-chat-deploy" <contents of royal_chat_deploy.pub>`

4. Add repository secrets (GitHub > Settings > Secrets and variables > Actions):
   - `SERVER_HOST`        the server IP
   - `DEPLOY_SSH_KEY`     contents of `royal_chat_deploy` (the private file)
   - `SERVER_KNOWN_HOSTS` output of `ssh-keyscan -t ed25519 SERVER_IP`
   Then delete the local `royal_chat_deploy` files.

5. Push to `main`, or run the workflow by hand from the Actions tab.

## Rollback
A failed health check restores the previous build automatically. The last good build is kept in
`/opt/royal-chat.prev`; to go back manually: `systemctl stop royal-chat`, swap the two folders,
`systemctl start royal-chat`.
