# Operator guide

Use a staging instance with one Postiz organization first. The examples assume host nginx with the substitution module, Postiz exposed on loopback port 4007 and the add-on on loopback port 4191. Keep Postiz and its database private. Do not use the test database configuration in production.

## Install

1. Back up the entire Postiz database, roles and nginx configuration. Confirm you can restore them. Choose a maintenance window for trigger installation. Check the Postiz service and database names and network with docker compose. The Postiz web container must be reachable over HTTP from the add-on container, for example at http://postiz:5000.
2. From the repository directory, connect as the database owner with permission to create roles. The following commands assume psql already targets the correct Postiz database. Check the organization ID and make sure the role and schema names are unused.

```sh
psql -c 'SELECT current_database(), id, name FROM public."Organization"'
psql -c 'CREATE ROLE postiz_approvals LOGIN'
psql -c '\password postiz_approvals'
psql -v ON_ERROR_STOP=1 -1 -f schema.sql
```

The last command installs a dedicated schema and triggers on public."Post" and public."Comments". Use a transaction as shown. The role can read member email addresses, post metadata and settings through views and maintain add-on records. Never give the runtime the database owner password.

3. Prepare the configuration. Use the role password set above. Set org to the exact organization ID, connection.host to the Postgres service name, and smtp to a working STARTTLS account with a permitted sender. Set language to en or de. Keep the parent directory private and make the configuration readable by container UID 1000. On rootless Docker use the mapped UID. The Compose secret is backed by a host file.

```sh
mkdir -m 700 secrets
cp team.example.json secrets/team.json
# Edit secrets/team.json locally before starting.
chmod 600 secrets/team.json
sudo chown 1000 secrets/team.json
cat > .env <<'CONFIG'
PUBLIC_ORIGIN=https://social.example.org
POSTIZ_NETWORK=postiz_postiz-network
POSTIZ_URL=http://postiz:5000
CONFIG
docker compose config --quiet
docker compose up -d --build --wait
curl -fsS http://127.0.0.1:4191/_approvals/groups.js >/dev/null
```

Use the exact HTTPS origin without a trailing slash. The health check verifies the HTTP process only. The add-on shares a trusted Docker network with Postiz. Expose only the paths shown in nginx.conf.example. The editor route relays session cookies to the configured internal Postiz server for attribution. Do not point it at a third party.

4. Merge [nginx.conf.example](nginx.conf.example) with your existing configuration. The upstream and map belong in the http context. Merge the locations into the HTTPS server and the final commented directives into its existing root location. Preserve your security headers, access controls and WebSocket handling. Check for location conflicts, including a catch-all API route. Disable caching for /p/ and /_approvals/, including at any CDN. Require HTTPS, synchronize clocks and apply rate limits to guest writes. Validate with nginx -t before reloading nginx.

## Verify

- Open a new browser session and reload the calendar. Open **Edit group name** with an admin account. Confirm settings persist after reopening and a guest cannot access /_approvals/settings.
- Use a disposable group and test mailbox. Create a draft in the editor. Verify guest comments and approvals notify the intended recipients once each. Test a group outside the rollout.
- Turn on mandatory review for the test group. Confirm a fresh draft cannot enter the queue without approval. Approve an unchanged draft with a future date, schedule it and cancel it before publication. Test a content change and a second channel separately.
- Check docker compose logs and inspect postiz_approvals.deliveries for unsent messages. Do not use real client posts for write tests. Operate one worker replica. Define retention for names, recipients, decisions and logs before rollout.

## Update

Back up the database including postiz_approvals and its role. Keep the previous image and proxy config. Check the release notes and compare schema.sql with the installed version. It is a first-install script, not an idempotent migration. Never reapply it to an existing schema. If the schema differs, test a migration on a copy before upgrading. For code-only changes, check out the desired tag, run docker compose up -d --build --wait and repeat verification. To roll back, restore the previous image and matching proxy config. Restore database changes separately if needed.

## Disable and uninstall

Stopping the service alone leaves the queue trigger active. Coordinate the change with editors, switch off mandatory review, and back up the data. Run the following in the Postiz database to remove just the two triggers.

```sh
psql -v ON_ERROR_STOP=1 -1 -f disable.sql
```

Restore the previous nginx configuration, validate and reload it, then run docker compose down in this add-on directory. Verify the original editor and preview. Disable login for the dedicated database role when no longer used. The schema and audit records are retained. For permanent removal, review dependencies and backup retention with the database owner before dropping the schema or role.
