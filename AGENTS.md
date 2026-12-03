# Architecture rules

- Keep apps and games in the existing catalog table with `item_type`; preserve `/game/$slug` for both so published links do not break.
- Keep downloaded versions and the manual/automatic preference on the device in `src/lib/downloads.ts` and `src/lib/updates.ts`; the browser cannot verify installation or bypass Android confirmation.
- Serve APKs through `/api/public/apk/$slug` so the response has the Android package MIME type and a filename; never describe this web flow as silent installation.
