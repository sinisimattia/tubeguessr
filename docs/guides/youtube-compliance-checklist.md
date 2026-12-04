# YouTube compliance checklist

tubeguessr runs on YouTube API Services, and a revoked API key switches the whole game off. This
checklist maps each rule in [RFC-0001 §3](../rfcs/0001-tubeguessr-game-design.md) to the code that
satisfies it, so that a change touching one of these places can be checked against the rule it
carries. The rules themselves live in the RFC; this page does not restate their reasoning.

Read it before launch and before any change to thumbnails, the reveal player, playlist storage or the
footer. Status is as of 2026-12-04.

## Checklist

| Rule | Where it is met | Status |
|---|---|---|
| Thumbnails only from the documented `snippet.thumbnails`, no undocumented endpoints | `apps/backend/src/youtube/adapters/YouTubeDataApiCatalog.ts` (`THUMBNAIL_PREFERENCE`), see [ADR-0014](../adrs/0014-rounds-show-thumbnails-not-the-youtube-player.md) | Met |
| YouTube identified as the source, never obscured | `apps/webapp/app/components/atoms/AppYouTubeCredit.vue`, used by `apps/webapp/app/components/organisms/RoundThumbnail.vue` | Met |
| No downloading, caching or re-hosting of audiovisual content | Thumbnails are linked, not copied: `thumbnailUrl` is stored, never the image (`apps/backend/src/playlist-imports/playlist-video-record.entity.ts`) | Met |
| Embedded player not covered or cropped, at least 200x200 | `apps/webapp/app/components/atoms/AppYouTubePlayer.vue`, shown only by `apps/webapp/app/components/organisms/RoundReveal.vue` | Met |
| API data cached for at most 30 days, then deleted | `apps/backend/src/playlist-imports/playlist-imports.service.ts` (`PLAYLIST_IMPORT_TTL_MS`, `purgeExpired`, hourly timer) | Met for imports |
| Private, deleted and non-embeddable videos dropped | `apps/backend/src/youtube/adapters/YouTubeDataApiCatalog.ts` (`playable`) at import time | Met at import. Videos that change after import are not rechecked before expiry |
| "Made for kids" checked, tracking disabled for those | `apps/webapp/app/utils/youTubePlayerHost.ts` picks the privacy-enhanced host; `madeForKids` is stored in `apps/backend/src/playlist-imports/playlist-video-record.entity.ts` | Met |
| No rewarding users for viewing | Points reward guesses only; the player appears after the round at the reveal | Met by design |
| No live YouTube search during play | Search runs over the imported playlist, not the YouTube API | Met by design |
| Per-client limit on API quota spend | `apps/backend/src/throttling/throttling.config.ts` (`playlistImport` bucket) | Met |
| Quota not exhausted by the deployment as a whole | `apps/backend/src/playlist-imports/playlist-imports.service.ts` (`DEFAULT_PLAYLIST_IMPORT_DAILY_LIMIT`, `PLAYLIST_IMPORT_DAILY_LIMIT`) | Met for the default 10,000-unit quota |
| Link to YouTube's Terms of Service | `apps/webapp/app/components/organisms/AppFooter.vue` and `apps/webapp/app/pages/terms.vue` | Met |
| Privacy policy, and a statement that the app uses YouTube API Services | `apps/webapp/app/pages/privacy.vue`, linked from the footer, links Google's Privacy Policy | Met, copy needs the owner's review |
| YouTube branding shown | The play-button mark in `apps/webapp/app/components/atoms/AppYouTubeCredit.vue` | Met |

## Before the public launch

- The owner reads and approves the copy on `/terms` and `/privacy` (keys under `legal.*` in
  `apps/webapp/app/locales/en.json`), then removes the draft notice (`legal.reviewNotice`) from both
  pages. The copy is a plain description of what the app does, not legal advice.
- Re-check this page against the current YouTube API Services Developer Policies; the RFC records the
  date it last did.
- If the app starts storing anything new about players (accounts in gameplay, saved nicknames,
  analytics), update the privacy page in the same change.
