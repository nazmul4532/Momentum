# Sign-in, family and phones

[Home](../README.md) · [Owner setup](getting-started.md) · [Daily use](user-guide.md)

## Sign back in

Open Momentum on the host PC. Enter your Momentum username and password, then choose **Sign in**. A linked Google account works on the PC and the private HTTPS phone address. Sessions expire after 12 hours or a server restart. If you see **Create owner account** unexpectedly, stop and check the Windows login and [database location](backups.md) before registering again.

**Admin** in the main navigation manages family access on the owner’s PC. **Account & security** manages personal sign-in and sessions. **Profile** manages training, volume, appearance and workout data. Open your initial at the top right and choose **Sign out** before another person uses the same browser. Changing your password ends all your sessions. **Sign out on all devices** is also available under Account.

## Invite someone with a password

1. As the owner on the PC, choose **Admin → Invite with a code → Create invite**.
2. Share the code privately. It works once for 24 hours. Use **Cancel pending invites** to invalidate unused codes.
3. The member selects **Have an invitation? Join here**, enters the code and creates their own credentials.
4. Each person has separate workouts, progress, coaching context, preferences and journal entries. **Disable access** signs a member out and preserves their records.

## Optional Google sign-in

1. Create your local owner account. Members can request approval through Google or choose a local account with an invitation and password. New Google members need owner approval.

2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), set up your app's branding and audience. If using External in testing, add family accounts as test users. Choose **Clients → Create client → Web application**. Add `http://127.0.0.1:8765/` under **Authorized redirect URIs**, including the trailing slash. For phones, also register the exact HTTPS address shown in Phone access, including port 8766 and the final slash. Keep the PC address. If the PC or tailnet name changes, update the registered phone address. Adding a redirect to the same web client does not require a new JSON upload. Download the JSON immediately and keep it private. If Momentum rejects it, check the client type, secret and redirect URI. Never paste the file in chat.

3. In the desktop app choose **Account → Set up Google sign-in**. Select the JSON file and confirm your Momentum password. Keep the downloaded file in secure storage. Only the owner can initialize the client. Existing password users sign in locally to their own Momentum account and choose **Account → Link Google** once. Confirm your Momentum password again, press **Link Google** and select your own Google account. Wait for Momentum to reopen. Check **Account → Google sign-in** for **✓ Linked**. Uploading the JSON alone leaves the account unlinked. On shared PCs use separate browser profiles and sign out of Google as well as Momentum.

   If verification reports a clock error, open **Windows Settings → Time & language → Date & time → Sync now**. Return to Momentum and start **Link Google** again. Momentum allows up to 15 seconds of clock drift for newly issued tokens and rejects expired tokens.
4. Next time use **Sign in with Google** on the PC or phone. Keep your local password for recovery if you have one. To enable both methods after joining through Google, sign in with Google on the PC and open **Account → Add a Momentum password** within five minutes. Pick a unique password, separate from Google. Saving it signs you out on all devices. Sign back in with either method on either device. Unlinking under Account signs you out everywhere. Google sign-in needs internet access. It uses [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), authorization code with PKCE, state and nonce. Login and linking request openid. Signup also requests profile for your display name. Momentum retains a digest of Google's subject ID and discards provider tokens. No workout information is sent to Google.

A new member can choose **Sign up with Google** on the welcome screen on the PC or phone. No invitation code or Momentum password is required. Momentum uses the Google profile name if available and generates a unique username. The owner sees this username and an approval reference. Names never link accounts. Edit your display name in Profile after approval. Verify their displayed reference under **Admin → Pending requests** before approving. Requests expire after 48 hours. After approval, the member uses **Sign in with Google**. Someone who already has a local profile should link it instead of requesting another account.

## Android and iPhone

1. Keep the desktop app open on an awake PC connected to the pinned personal tailnet. Connect your Android phone using [Tailscale for Android](https://tailscale.com/docs/install/android). On iPhone use the Tailscale app and Safari.

2. In the desktop owner account, select **Phone access → Enable HTTPS**. The PC must have MagicDNS and [HTTPS certificates](https://tailscale.com/kb/1153/enabling-https) enabled in its pinned Tailscale network. Issuing a certificate makes the PC DNS name public in certificate transparency logs. The app remains on the private network. Momentum requests the device certificate through Tailscale when you enable HTTPS and removes temporary certificate files after loading them.

   Open the new HTTPS QR address in regular Android Chrome. Sign in and choose **Install Momentum** under your avatar when offered, or **⋮ → Add to Home screen → Install**. If you only see a shortcut, check for HTTPS and leave incognito mode or in-app browsers. Remove the old HTTP shortcut after verifying the new installation. The installed app connects to the PC each time and does not cache personal responses. Re-enable HTTPS after restarting Momentum. If the machine or tailnet DNS name changes, reinstall from the new QR code.

3. Choose **Sign in with Google** for a linked account, **Sign up with Google** for a new account, or use your Momentum username and password. Alternatively, while signed in on the PC, choose **Account → Connect my phone → Create phone code**. On the phone, choose **Use a phone code from your PC**. The code works once within two minutes. Redeem it before signing out of the issuing PC session.
4. Wait for saves before switching devices. Live workout timers stay on the device that started them.

5. To keep the PC serving phones without leaving your data visible, choose **Account → Sign out & minimize**. This works until the PC sleeps, the network disconnects, or the app closes. AI starts on demand and unloads after 90 idle seconds. Enabling phone access alone does not start the model.

6. Use **Stop phone access** or close the desktop app to revoke remote sessions. Phone access starts off on every launch. The listener is bound only to the verified Tailscale IPv4 address on TCP 8766. Desktop access is on loopback TCP 8765. The app closes phone access if it detects the pinned tailnet has changed. The pin is stored at `%LOCALAPPDATA%\Momentum\tailnet-id`.

7. A Momentum invite grants no network permissions. Family members should use their own Tailscale identities. Only grant intended devices access to the PC on TCP 8766. Check [Tailscale sharing and network policy](https://tailscale.com/docs/features/sharing) before granting access. Do not forward ports, enable public tunnels or share the PC's Windows password. Phone access requires HTTPS. If the connection times out, check the active tailnet and firewall rules for that interface.

## After moving to a different PC

Phone access requires the intended Tailscale network identifier in `%LOCALAPPDATA%\Momentum\tailnet-id`. On the PC, inspect the current network before pinning it.

~~~powershell
$network = (tailscale status --json | ConvertFrom-Json).CurrentTailnet
$network | Select-Object Name,StableID
~~~

Only after confirming the intended personal network, save its ID. Keep this file out of Git.

~~~powershell
if (!$network.StableID) { throw 'No active tailnet ID' }
$network.StableID | Set-Content -Encoding ASCII "$env:LOCALAPPDATA\Momentum\tailnet-id"
~~~

## Privacy and recovery

The server stores account records in `%LOCALAPPDATA%\Momentum\family.sqlite3` on the host PC. Passwords are salted and hashed with PBKDF2-HMAC-SHA256. On Windows new journal writes and the Google client credentials use [Windows DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) tied to the host Windows login. Usernames, salted verifiers, revisions, invitation hashes and account mappings remain in SQLite. Anyone controlling your Windows session can access protected records. Old database copies, legacy records before their next save, non-Windows journals and JSON exports are unencrypted. Use a protected Windows account and disk encryption. Older phone or browser copies from the previous version are not remotely erased. Clear site data on devices you no longer use after backing up anything needed. AI runs locally and receives a fresh prompt with the signed-in member’s workout context. The model process is shared. It is not retrained on family journals.

There is no email password reset. Use another linked sign-in method if available. A recovery key decrypts an archive and cannot sign you in or change the account password. See [recovery](recovery.md) before restoring an older database.

## Disable or delete a member

On the owner PC, open Admin → Family members. Disable access signs the member out and keeps their data for later. Restore access lets them sign in again. Delete requires typing their username. It permanently removes the member’s sign-in, Google link, profile, activity, measurements, Coach history, preferences and private journal from this Personal installation. The owner cannot be removed here.

The [backup cleanup procedure](backups.md#member-deletion) runs at backup time. The cloud and Personal editions have independent databases. A deletion in one edition does not affect the other.
