# Moving local saves from an older guide

Open [Move your guide saves](../transfer.html) in the desktop browser where you previously used Gambit. Save the export bookmark and run it while viewing your original trusted local file. A transfer is optional. If the same saves already appear in v9, leave them in place.

The bookmark reads the earlier guide’s notes, character libraries (v1–v3), game lineups (v1–v3), saved replays, strategy preferences and win target. It uses the browser’s local download feature and does not change browser storage. Keep the JSON private. It may include hidden identities and choices from saved games.

In v9 open **Game formats → Saved games → Local data and backups**. Export a backup first. Choose **Restore backup** and review the confirmation. The guide imports missing storage keys only. It cannot merge two collections of notes or two character libraries. Use a fresh profile to inspect an older collection separately if v9 already contains edits. Keep the original guide and backups until you verify your notes, characters, lineups, strategies and saved games.

## Verification

The offline Chrome test uses a temporary browser with isolated storage and synthetic data. Run it from this source folder with Playwright available to Node. Set `PLAYWRIGHT_PATH` to an existing package directory if needed. `OLD_GUIDE` can point to a v8 file and `GUIDE` to the v9 file.

```sh
node qa-v9-transfer.cjs
```

The default run passed using the sibling v8 guide and `dist/gambit-characters.html#formats`. It checked that the exported bookmark URL ran in the old document, skipped unrelated keys, honored cancellation and preserved the original data. It restored a review note, a custom character, an eight-seat lineup, an aggressive strategy and a saved replay with the same verdict. It also verified transfer of the win target, cancellation of an import, an existing destination note, a repeated restore and no outbound requests.

The test executes the bookmark URL with a temporary link in the old test document. It does not automate the browser’s bookmarks bar. Policies that block bookmarklets may prevent the transfer. The bookmark cannot access a different browser profile or recover cleared storage. Invalid JSON, unavailable storage and backups larger than 8 MB stop the export. The guide’s existing restore process needs sufficient free browser storage and a compatible data format.
