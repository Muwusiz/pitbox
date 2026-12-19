# Pitbox sync server

Keeps a shared garage the same on every phone. It runs on Cloudflare's free plan: a Worker that answers requests and one Durable Object for each garage. Nothing in this folder contains keys. They're stored as secrets in Cloudflare.

Run every command here from the `server` folder.

## Setting it up

1. Run `npm install`.
2. Run `npx wrangler login` and approve it in the browser.
3. Run `npm run deploy`. It prints the server's address. If it isn't the one in `src/sync/api.ts`, change it there.
4. Pick a server password of at least 16 characters and store it with `npx wrangler secret put SETUP_CODE`. The app asks for it when someone starts a shared garage. People who are invited don't need it.

Keep the password somewhere other than your phone, such as a password manager. Don't give it to anyone: it can take over every garage on the server.

To let other people start garages, store a second password with `npx wrangler secret put START_KEY`, also at least 16 characters. It goes in the same field in the app, but it can't recover a garage.

To keep the password for tests on your PC, put `SETUP_CODE=...` in a file called `.dev.vars`. Git ignores that file.

## Getting back into your garage

After deleting the app or losing the phone, install Pitbox, open Settings > Recover my garage and enter the garage's recovery code. You become the owner again, and the phone you used before is shut out. Changes that phone hadn't sent yet are lost.

Pitbox shows the recovery code when you start sharing, and the owner finds it later under Settings > Recovery code. A garage started with Pitbox 0.2.1 has no code until its owner makes one there.

Without the code, anyone in the garage can invite you back as a member.

If you've lost the server password, store a new one with `npx wrangler secret put SETUP_CODE`. Garages that already exist keep working.

## Test versions (optional)

People in one garage can run newer code inside the installed app, with separate test cars. Nobody else can see or get it.

1. Store that garage's id with `npx wrangler secret put DEV_GARAGE`.
2. Store an upload key of at least 32 characters with `npx wrangler secret put UPLOAD_KEY`, and put the same key in `upload-key.txt` next to the signing key.
3. From the main folder, run `node scripts/release/publish-test.mjs`.

On the phone, tap the version in Settings five times. Settings > About then has a button to go back.

The signing key (`private-key.pem`) belongs to the certificate in `certs/`. Pitbox only runs test versions signed with it, so keep it off the server and out of Git. The script looks in `Documents/Pitbox keys/test-version`, or in the folder named by `PITBOX_KEYS`. After losing it, a new pair needs a normal release.

To turn this off, run `npx wrangler secret delete DEV_GARAGE`.

## Reading reports

Settings > Report a problem and Suggest a change send a short text here, with the Pitbox and iOS versions and nothing about who sent it. Anyone with the app can send them, 20 a day each.

- `npm run reports` prints the new ones.
- `npm run reports -- --done 12` marks everything up to number 12 as read.
- `npm run reports -- --all` prints every one, read or not.

It uses the server password in `.dev.vars`.

## Photos in R2 (optional)

Without R2, photos are stored with the garage, which has room for about 850 MB. At around 0.6 MB a photo, that's roughly 1,400 photos. R2 has 10 GB free and may ask for a card.

1. In the Cloudflare dashboard, turn on R2.
2. Run `npx wrangler r2 bucket create pitbox-photos`.
3. Add this to `wrangler.jsonc`, after the line with `migrations` (that line then needs a comma at the end):

   ```jsonc
   "r2_buckets": [{ "binding": "PHOTOS", "bucket_name": "pitbox-photos" }]
   ```

4. Run `npm run deploy`.

New photos go to R2 from then on. Earlier ones stay where they are and keep working.

## Nightly backups to GitHub (optional)

1. On GitHub, create a **private** repo, for example `pitbox-backup`. The server refuses to back up to a public one.
2. Open Settings > Developer settings > Personal access tokens > Fine-grained tokens and generate a token:
   - Repository access: only the backup repo.
   - Repository permissions: Contents, read and write. Nothing else.
   - Pick an expiry date. When it passes, backups stop and Settings in Pitbox says so.
3. Run `npx wrangler secret put GITHUB_REPO` and enter `your-name/pitbox-backup`.
4. Run `npx wrangler secret put GITHUB_TOKEN` and paste the token.

The server backs up at 09:00 UTC if something changed that day. The first backup comes after the next change. Each backup is one commit, so earlier days can be recovered. Photos already in the repo aren't sent again.

## Restoring a backup

This needs the backup repo and this one, but not Cloudflare.

1. Download the backup repo. For an earlier day, open that day's commit on GitHub first and download from there.
2. It has one folder for each garage, with `base.json` in it. Run:

   ```
   npm run restore -- path/to/that/folder garage.json
   ```

3. Get `garage.json` onto the iPhone, for example through iCloud Drive or AirDrop.
4. In Pitbox, open Settings > Import data and pick the file. Import is off while you're in a shared garage, so leave it first.

## Checking it

- `npm run typecheck`
- `npm run test:local` runs the server on your PC with a stand-in for GitHub and checks everything, backups included.
- `npm test -- https://your-server` checks a live server with a garage that it deletes afterwards. It needs `.dev.vars`.
