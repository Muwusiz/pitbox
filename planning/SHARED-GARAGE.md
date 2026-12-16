# Shared garage plan

Status: released in 0.2.1 (15 December 2026). What's tested and what's left is in section 9.

Several people keep one garage together. A change on one phone shows up on the others within about a second while the app is open. Every phone keeps a full copy and works offline.

- **Cloudflare** runs the live sync.
- **A private GitHub repo** gets a nightly backup.

## 1. What people see

**Settings gets a "Shared garage" section.**
- **Share this garage:** uploads your garage and shows its recovery code to save.
- **Invite someone:** a QR code to scan with the iPhone's Camera app, plus a link to send that opens Pitbox with the invite filled in. Anyone in the garage can make one. It works once and expires after 24 hours.
- **People:** everyone in the garage by name. The owner can remove someone.
- **Recovery code:** the owner's way back in after a reinstall or on a new iPhone. Each garage has its own, and it opens only that garage. The owner can see it in Settings, or replace it, which stops the old one.
- **Recover my garage:** asks for the recovery code and nothing else. The owner's old phone is shut out. Everyone else comes back with a new invite.
- **Without the code,** someone in the garage can invite the owner back, but only as a member. Entering the code later (Use a recovery code) makes them the owner again.
- **Leave garage:** the cars stay on your phone as your own garage and stop syncing.
- **Status:** "Up to date", "3 changes waiting", "2 photos not synced" or "Offline", and the date of the last backup.

**One garage at a time.** Pitbox is either on your own garage or on a shared one, never both, and there is no switcher.
- **Joining** replaces the garage on your phone. If you have cars, the app asks first: add them to the shared garage, or join without them. Either way it saves a backup of your old garage on the phone first, and Settings can restore it after you leave.
- **Import data** is off while you're in a shared garage, so one person can't replace everyone's cars.

**History says who made each change:** "Dad · 22T → 24T".

**What is shared:** cars, photos, to-dos, servos, added ESCs, history and the order of the garage. Settings such as units and accent color stay on each phone.

**What it doesn't do:**
- No notifications and no syncing while the app is closed. It catches up when opened. Push notifications need a paid Apple developer account.
- No view-only members. Everyone in a garage can change everything.

## 2. How it fits together

```
iPhone  <── live connection ──>  Cloudflare Worker ──> one Durable Object per garage
(full copy, SQLite)                     │                (members, change log, SQLite)
                                        ├──> R2 (photo files, optional)
                                        └──> nightly ──> private GitHub repo
```

- **Worker:** the public address. Checks the phone's key and passes the request to the right garage.
- **Durable Object:** one small program and database per garage. It puts changes in a single order and sends them to every connected phone.
- **Photo files** are named by photo ID. A photo never changes after it's added. They're kept in the garage's Durable Object, which has room for about 850 MB, or in R2 if it's set up.
- The server code lives in `server/` in this repo. It contains no keys or account IDs.

## 3. Syncing

Pitbox already writes every change to `history` with a unique ID. Syncing sends those changes.

1. You make a change. It saves on the phone at once, exactly as now, and joins a waiting list.
2. When connected, the phone sends its waiting list. The server saves each change, gives it a number and sends it to the other phones.
3. A phone that was away asks for everything after the last number it saw.
4. Sending the same change twice does nothing, because the ID is already known.

**When two people change the same thing:** each separate thing (one field on one car, a car's name, one to-do's text) keeps its newest edit. Different fields on the same car never conflict. The losing edit stays in History.

- "Newest" means when the edit was made, not when it was uploaded, so an old offline edit can't overwrite a newer one.
- The server doesn't accept times in the future, so a phone with a wrong clock can't win every time.
- If one person deletes a car while another edits it, the car stays deleted and can be restored with the edit in it.

**Photos** upload after the change that added them. Other phones show the placeholder until the file arrives.

**First share:** the server gets a full copy of the garage in the existing export format, then changes after it. People who join download that copy and catch up from there.

**Older app versions:** a phone that receives a kind of change it doesn't know keeps it and applies it after the app is updated.

## 4. What has to change in the app

| Today | Needed |
|---|---|
| Built-in ESCs get a random ID on each phone | The same ID on every phone, with existing cars moved over |
| A new car's position isn't in its history row | Include it, so the car lands in the same place everywhere |
| Undo is replayed from the original row | Send the resulting value, so it applies without the original |
| Free up space deletes photos without recording it | In a shared garage, only the owner can remove photos for everyone |
| History has no author | Add who made the change |
| Nothing marks a garage as shared | A local or shared mode, and an automatic backup before joining |

Database changes only add tables and columns, as always. `expo-secure-store` is needed to keep keys in the Keychain. It's a native package, so this needs a new dev build.

## 5. Keys and safety

- **Each phone gets its own key** when it joins, kept in the iPhone's Keychain. It's never in the app's code, the database or an export.
- **The server stores only a hash of each key.**
- **Removing someone** disconnects them at once and stops their key. They keep whatever is already on their phone.
- **Creating a garage needs the server password,** or the start key if the server has one. The app and its code are public, so without either, strangers could fill your Cloudflare account.
- **The server password also recovers any garage on the server,** because Pitbox 0.2.1 recovers that way. It's as good as owning them all, so only you should have it. The server still calls it `SETUP_CODE`, its first name.
- **A recovery code** is 20 random letters and digits. The server stores only its hash. Whoever has the code can take over that garage, so replace it if it gets out.
- **Removing someone cancels every open invite,** in case they made one to come back with.
- **Limits** on photo size, number of photos and changes per minute keep a bug from using up the free allowance.
- The connection is encrypted. The data is readable to anyone who can get into your Cloudflare account or the backup repo.

## 6. GitHub backup

- Runs nightly, only if something changed. Each backup is one commit, so every earlier day can be recovered.
- Holds the garage data and the photo files. Photos already in the repo aren't uploaded again.
- A script turns any backup into a file that Import data can read, so a restore works without Cloudflare.
- Uses a GitHub key limited to that one repo, stored as a secret in Cloudflare. Phones never have it.
- If backups fail, for example because the key expired, the owner's phone says so.
- Deleted photos stay in the repo's history and keep taking space.

## 7. Your part

Accounts and keys are yours to create.

**Cloudflare, needed before S0 (about 10 minutes):**
1. Create a free account at https://dash.cloudflare.com/sign-up and confirm the email. You don't need a domain or a paid plan.
2. In the dashboard, open Workers & Pages and pick your workers.dev subdomain if it asks. It becomes part of the server's address, which can be seen in the app's public code, so don't use your full name.
3. Open Storage & databases > R2 > Overview and complete the checkout to turn R2 on. It's free up to 10 GB; use beyond that is billed. It may ask for a card. It's optional: without it, photos still sync, with less room.
4. On this PC, in PowerShell, run `npx wrangler login` and approve it in the browser.
5. Run `npx wrangler whoami`. It should show your account.

**Later, with exact steps in [server/README.md](../server/README.md):**
- Backups: create a private GitHub repo and a key that can only write to it, and enter both as Cloudflare secrets.
- R2, if you want room for more photos.

Never paste keys or codes into chat or commit them.

## 8. Milestones

| # | Milestone | Done when |
|---|---|---|
| S0 | **Proof:** a bare server and two connected clients | A change crosses between the iPhone and the web preview in under a second. The free limits, R2 sign-up and QR code from the Camera app are confirmed |
| S1 | **App groundwork:** section 4, with no sharing yet | Old databases and exports still open with nothing lost |
| S2 | **Sync engine,** tested without a network | Simulated phones making random edits offline, in any order, always end up identical |
| S3 | **Live garage:** share, invite, join, people, status | You and one other phone use it for a week without losing a change |
| S4 | **Photos** | Photos added on one phone appear on the other, including after being offline |
| S5 | **GitHub backup** | A garage is restored from the backup repo alone |

Backups come last, so until S5 keep using Export data.

### S0 results (15 December 2026)

- The bare server in `server/` runs at `pitbox-sync.pitboxx.workers.dev`. It refuses anyone without the key, stores a repeated change once, and gives a returning phone only what it missed.
- Between the iPhone and the web preview, a change and its reply took 157 to 318 ms, so about 0.1 to 0.16 s each way. Both were on the same internet connection.
- The free plan allows 100,000 requests and 13,000 GB-s a day for Durable Objects. WebSocket messages count towards the requests. Past a limit, syncing fails until midnight UTC; nothing is billed.
- Still to check: scanning a QR code with the Camera app, and turning on R2.

## 9. To decide

Decided: one garage at a time, either your own or a shared one.

Also decided: everyone in a garage can invite people.

1. **Should friends be able to create garages on your server?** With the start key they can, and they can't touch yours. They would use your Cloudflare allowance and your backup repo.

## 10. Version 1.0.0: sharing with nothing to type

The app comes with the start key built in, so "Share this garage" only asks for a name.

- **Build in the start key (`START_KEY`), never the server password.** Anyone can read a key out of a published app. The start key only starts garages, so reading it doesn't open anyone's garage.
- **The key doesn't keep strangers out.** It can be changed if it's misused, but older versions of the app then can't start garages.

Needed before that release:
- A limit on new garages per day and per internet address, and on the number of garages in total.
- A smaller photo allowance per garage.
- Deleting garages that nobody has opened for a long time, with a warning first.
- Backups for strangers' garages kept out of your private GitHub repo, or none at all.
- Turning off recovery with the server password, once nobody uses 0.2.1.
- A short privacy text: what the server stores, and who can read it.

## 11. Status (15 December 2026)

**Works, tested on the iPhone against the live server with a separate test database:**
- Joining from an invite link, with and without adding your own cars.
- Edits in both directions, with the name in History.
- Photos in both directions.
- Catching up after the app was in the background.
- Leaving, and the message when the owner stops sharing.

**Works, tested in two browsers against a server on the PC:** starting a garage, a wrong server password, inviting, joining with a pasted code, removing someone, offline edits on both sides, stopping.

**Works, tested in the web preview against a server on the PC:** starting a garage with the start key, recovering it on another phone with only its recovery code, a member inviting the owner back, and the code making that person the owner again. A garage started on the 0.2.1 server carries over with its people, changes, photos and open invites. Recovery codes haven't been tested on the iPhone yet.

**Works, tested on the iPhone against a server on the PC:** starting a garage, reconnecting after a restart with the key from the Keychain, and stopping. Finding a garage to recover also works, but the last step wasn't run there.

**Works, tested with a made-up garage:** a backup from the live server to the real GitHub repo, and the garage restored from that backup alone. The nightly timer itself has not run there yet.

**Not tested yet:**
- Scanning the QR code with the Camera app. The code itself reads correctly.
- R2.
- Two iPhones, and a week of real use (S3).
