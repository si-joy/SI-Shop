# Database backups

## Automatic (every night)

GitHub makes a full, password-locked copy of the Neon database every night
at about 2:47 AM (Bangladesh time) and keeps each copy for 30 days.

Where: GitHub → this repository → **Actions** → **Database backup** →
choose a day → **Artifacts** → download `lumiso-db-…`.

Run one now: **Actions → Database backup → Run workflow**.

If a night fails, GitHub emails you.

## Manual (any time)

Admin → **Settings** → **Download backup**. This saves every table as one
JSON file on your computer (not encrypted, keep it private).

## Restore a nightly backup

Only when data was really lost. Ask for help if unsure.

1. Unzip the downloaded artifact. You get `lumiso-YYYY-MM-DD_HHMM.dump.gpg`.
2. Unlock it (asks for BACKUP_PASSWORD):

   ```
   gpg --output lumiso.dump --decrypt lumiso-YYYY-MM-DD_HHMM.dump.gpg
   ```

3. Best: restore into a **new Neon branch** first and check the data there.
   In Neon → Branches → Create branch, copy that branch's connection string, then:

   ```
   pg_restore --no-owner --no-privileges --clean --if-exists \
     --dbname "NEW_BRANCH_CONNECTION_STRING" lumiso.dump
   ```

4. When the data looks right, point `DATABASE_URL` in Hostinger to that
   branch (or restore the same way into the main branch).
