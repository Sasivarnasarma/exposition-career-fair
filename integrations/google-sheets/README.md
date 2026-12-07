# Private Google Sheets mirror

The database remains authoritative. New registrations and verification, bin, restore and purge changes queue a one-way update. Google Sheets edits do not update the app. No candidate login is needed.

## Deploy the receiver

1. Create a **private** spreadsheet owned by the organising team. Give access only to authorised organisers; do not publish it or enable public link sharing.
2. Open **Extensions → Apps Script** and paste [Code.gs](Code.gs) into the editor. Use one script project per destination sheet, so all writes share the same script lock.
3. In **Project Settings → Script Properties**, add:
   - `SPREADSHEET_ID`: the spreadsheet ID from its URL.
   - `SYNC_SECRET`: a new random secret of at least 32 characters (maximum 256).
   - `SHEET_NAME`: `Registrations` (optional; this is the default).
4. Choose **Deploy → New deployment → Web app**. Execute as the spreadsheet owner, and allow **Anyone** to reach the endpoint. The endpoint validates signed server requests before opening the sheet; the spreadsheet itself stays private. If your Workspace policy forbids anonymous web apps, use an approved Sheets API integration instead.
5. Authorise the script's spreadsheet access and copy its `/exec` deployment URL. Do not use the `/dev` test URL. Keep the deployment URL and secret out of source control, browser code and logs.
6. Set these server variables locally and in the Vercel **Production** environment:

```dotenv
GOOGLE_SHEETS_SYNC_ENABLED="false"
GOOGLE_SHEETS_WEBHOOK_URL="https://script.google.com/macros/s/DEPLOYMENT_ID/exec"
GOOGLE_SHEETS_SYNC_SECRET="REPLACE_WITH_A_NEW_RANDOM_SECRET"
```

7. Apply the reviewed database migration with `pnpm db:deploy` before deploying the app. It creates the queue and advances editions using the previous notice version; historical consent records are preserved.
8. Review the updated Privacy Notice and approve use of the sheet for existing candidates. Confirm that existing consent and organiser policy permit this administration copy before backfilling.
9. Set `GOOGLE_SHEETS_SYNC_ENABLED="true"`, redeploy, then use a synthetic registration to verify delivery, verification updates and removal. Remove the test record through the app and confirm its sheet row disappears.
10. In **Candidates → Google Sheets sync**, choose an event and select **Sync existing registrations**. Confirm the action. It queues batches of 100, including removal of records in the bin. If interrupted, repeat the import; rows are keyed by registration ID, so repeat imports do not duplicate them.

The receiver creates a managed `Registrations` tab and hidden `_SyncState` tab. Do not rename headers, alter registration IDs/revisions, delete the state tab or reuse the managed tabs for unrelated data. Sorting entire rows is supported. Use a separate tab for organiser notes and formulas. Hiding a tab is an organisational aid, not access control.

## Delivery and recovery

- New registrations attempt delivery immediately after the response. A Google failure never rolls back a successful registration.
- Jobs store IDs and revisions, not copies of candidate details. Each attempt reads the current database record. Bin and missing/purged records send an ID-only deletion.
- Signed requests expire after five minutes. A script lock serialises writes. Repeated and older revisions are acknowledged without overwriting a newer row. Formula-like user input is escaped and cells use text formatting.
- The existing protected daily `/api/internal/email-jobs` cron recovers **both** independent queues. Configure `CRON_SECRET` on Vercel and enable **Fluid Compute**: this route uses Hobby's five-minute function limit. Sheets delivery continues one job at a time until no eligible jobs remain, or four minutes have elapsed; the last minute is reserved for the in-flight job and response. The response reports cumulative `processed`, `synced`, `failed` and `stopReason` (`no-eligible-jobs`, `time-limit` or `disabled`). A run is no longer capped at three Sheets jobs. Jobs waiting for backoff and terminal failures are not forced into another attempt. Large backlogs may still require another run. Email recovery remains capped at three jobs independently. New submissions attempt their own job immediately. The local `pnpm sheets:work` command still handles up to three jobs per invocation.
- Open the super-admin **Sheet sync** tab, choose an event/status and apply filters. Pending rows show when they become eligible for retry; this is not a guaranteed delivery time.
- **Sync now** is available to authorised admins on each candidate and sync record. It immediately attempts that record and waits for acknowledgement. A durable job is still kept for recovery, but success is shown only after Google confirms the current revision. Failed attempts remain queued. A record already being processed cannot be started twice.
- After eight unsuccessful attempts, the job needs manual attention. Check Script Properties, deployment access, quotas and headers, then use **Sync now**. An HTTP 200 without the correct acknowledgement is a failure.
- Apps Script quotas and execution limits apply. Provider acceptance confirms a sheet write; users with access can still alter it later. The mirror is eventually consistent, not an atomic transaction spanning PostgreSQL and Google.
- Update a script by deploying a **new version of the existing deployment**. Rotating secrets requires updating both Script Properties and the server configuration. Pending work can then be retried.
- Pausing sync leaves changes queued. A replacement spreadsheet requires importing existing records again. Database restores must preserve queue revisions; after a rollback, reconcile into a fresh sheet/state or establish a new revision baseline before enabling delivery.

## Retention and support

The organising team owns access, support and deletion **90 days after the event**, including spreadsheet copies, downloads and provider history/backups. Bin and purge actions remove current rows; spreadsheet version history and downloaded copies require separate handling under Google/organiser retention policy. Minimal ID/revision tombstones prevent late requests from resurrecting deleted rows and contain no candidate names or contact information.

Automatic delivery is disabled by default, and Vercel previews cannot drain the production sheet queue. Never enable a local or preview deployment against real candidate data unless the destination and disclosure have been authorised.

## Verification

`pnpm test` executes the actual receiver in a mocked Apps Script runtime, including signing, replay/order, formula safety and partial-write recovery. `pnpm sheets:verify --scoped-shared-database` exercises database queue/lease/lifecycle behaviour with simulated delivery, creating and deleting only its own test scope. Neither test contacts Google. A real deployment smoke test remains necessary after setup.

Google references: [Web apps](https://developers.google.com/apps-script/guides/web), [script locks](https://developers.google.com/apps-script/reference/lock/lock-service), [HMAC utilities](https://developers.google.com/apps-script/reference/utilities/utilities), [quotas](https://developers.google.com/apps-script/guides/services/quotas).
