# File backup at base

Notes for the base operator. Appended to the Importing & Exporting chapter of the user guide by `test/e2e/playwright/generate-guide.js`.

## The file backup chip

Base can keep a second copy of the whole race as a file in a folder you choose (Chrome or Edge on a laptop or desktop). Tap the chip in the base header, then **Choose folder…**. After a pause in entries (30 seconds unless you change it) the race is saved there, and at least every 5 minutes while entries keep coming.

- **Backed up 09:05** — the file has everything up to then.
- **Backup due** — new entries are waiting for the next save.
- **Gold chip** — the file backup isn't working. Nothing is lost: every entry is still saved in the browser. Only the second copy has stopped. Base keeps trying every minute and on each new entry.
- **Backup paused — tap to allow** — Chrome needs your OK again, usually after a restart. Tap the chip.
- **Last backup 09:05 (downloaded)** — you saved a copy through Download backup now. The chip stays gold until the folder works again.

## The gold banner on Receive

If the backup still fails on the second try, or a change has gone 5 minutes without being saved to the file, a gold **File backup isn't working** banner appears at the top of Receive. It never appears during a call or a correction; it waits until you press Complete or Cancel. It shows when the last backup was and what has changed since, and the cause:

- **Allow** — Chrome needs permission again. Tap it, then allow access.
- **Choose the folder again** — the folder was moved, deleted or blocked. Pick it (or a new one).
- **Try again** — after freeing space ("This device is out of space") or for any other cause.
- **Download backup now** — saves a copy through the browser's downloads straight away. It counts as a backup: the banner stays away until 5 minutes of new changes build up. Not offered when the device is out of space, because the download needs the same disk.
- **Hide for 15 min** — the banner comes back after 15 minutes if the backup still isn't working. The chip stays gold.

After Allow, Choose the folder again or Try again, base saves straight away.

## Restoring from the file

On another device: Race management → Import race → Import configuration, and choose the backup file. A file with records from a different race is refused, and nothing is restored. If the device already holds another race whose record numbers clash, the restore is refused too, so import on a cleared device.
