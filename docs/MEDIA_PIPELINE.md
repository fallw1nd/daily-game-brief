# Media Pipeline

Media enrichment runs after Canonical publication and is nonblocking. It opens traceable source pages, verifies subject/image identity, normalizes accepted assets, updates the same edition, and dispatches Pages when data changes.

Current recovery schedule is 11:10 `Asia/Shanghai`; exact-edition enrichment is also dispatched immediately after Canonical publication. Production timing belongs in `docs/SCHEDULED_TASK_PROMPT.md`, not historical migration notes.

Cover identity is confirmed from the opened page's product title metadata against the record's exact English/Chinese title and registered aliases. URLs, descriptions, and partial title matches do not establish product identity. Existing covers are left alone during normal runs; for a bounded repair, run `node scripts/enrich-media.mjs --apply --edition=2026-09-29-daily --revalidate-cover-id=upcoming-end-of-abyss`. This reopens only that cover's source page in the selected edition. A confirmed product mismatch removes that one bad cover and resolves it from that record's configured sources; a fetch failure or indeterminate page title retains the current cover. If that record has no real cover yet, the same bounded request fills it from its configured sources instead of preserving an empty cover. The media workflow's manual dispatch accepts the same optional `edition_id` and `record_id` pair. Omitting `record_id` keeps the normal media flow.

## Required state

New v2 news/calendar items need either:

- verified media with meaningful Chinese `alt`, `credit`, HTTPS `sourceUrl`, `kind`, and verified `aspect` when relevant; or
- explicit `image_status` / `cover_status: "unavailable"` with a specific reason.

Store repository assets under `public/media/briefs/YYYY/MM/<edition-id>/`; prefer JPEG/WebP below 500 KB. News art is normalized to 16:9. Covers preserve their source orientation.

## Source order

### Covers

Prefer the first verified same-title source available:

1. PlayStation Store, Hong Kong/Simplified Chinese first, then other Hong Kong locales and other regions;
2. Nintendo eShop / official Nintendo product page;
3. Microsoft/Xbox Store, Steam, publisher store/media room;
4. reliable retailer/media/game database only when the exact source page is opened and subject/edition identity is clear;
5. bounded web-search discovery as a last resort when configured.

Xbox roundup pages are discovery only: the resolver follows only an exact-title HTTPS link to an Xbox product-store page and independently checks that product’s metadata. It does not treat a matching roundup anchor as sufficient identity evidence.

Xbox product pages may expose their real cover through the exact `ProductDetailsHeaderBoxArt` image rather than social metadata. The extractor accepts that element only on Xbox/Microsoft product-store paths, requests a usable size from the official Microsoft image host, and still requires the product-title identity gate before saving any image. Host-scoped `Buy`/Xbox platform chrome and numeric HTML entities are normalized; edition and sequel differences remain significant. Explicit official aliases require a traceable same-product link, not fuzzy title matching.

PlayStation product pages supply a structured `Product` image; product URLs must match its exact SKU, and its name must agree with the opened page's title metadata. A single Product on a concept page still needs the same exact-title check. Prefer that product's usual square cover over arbitrary page backgrounds or upsell images. Normalize only known language-availability suffixes such as `(中英韩文版)` or `(韩语, 简体中文, 繁体中文, 英语)` on PlayStation Store; retain edition, add-on and sequel distinctions.

The order is a reliability preference, not a shape requirement. Square, portrait, and landscape art are all valid when identity/provenance is verified. When a missing cover exposes a verified product source, save that source in `config/media-catalog.json` so later normal enrichment can reuse it without another search. A missing image is repaired directly within these provenance checks; do not substitute unrelated art or change the production schedule.

### Editorial images

Stop at the first valid match:

1. image from the exact official or selected reliable report page;
2. thumbnail from the exact primary official YouTube upload;
3. same-person verified photo for person-led stories;
4. official same-game key art, cover, screenshot, or platform/publisher artwork;
5. bounded web-search discovery of source pages;
6. explicit unavailable reason.

Fallback art may depict the confirmed subject rather than the exact event, but never a merely similar person/game, unrelated stock, fan art, watermarked composite, or search thumbnail.

For an exact selected 4Gamer report, a missing, undersized, or unsuitable social image can fall back to at most three static full-size gallery images explicitly linked by the same article. The original social image remains first; these candidates must pass the normal image fetch, dimension, and encoding checks. This does not apply to covers, searched pages, other articles, or animated gallery images.

## Search-assisted discovery

When configured, DeepSeek/web search is discovery only. It returns candidate **source pages**; repository code still opens each HTTPS page, confirms the story subject, extracts the page image, and applies normal response/type/size/dimension checks. Search output never becomes trusted media by itself.

MobyGames, LaunchBox, Glitchwave, Gavas, Refuge, and similar databases may help identify an edition but are not automatically approved asset origins. Final media still needs an opened, traceable source with acceptable reuse/provenance.

## Automatic checks

`npm run media:audit` is read-only; `npm run media:enrich` applies to the selected/latest edition.

The tool:

- accepts HTTPS only and rejects local/private targets;
- limits HTML/image response sizes;
- requires usable dimensions;
- crops news art to 16:9;
- preserves cover orientation;
- normalizes accepted assets into the repository when possible;
- records a specific unavailable reason instead of forcing a mismatch.

A media failure must not block a valid Canonical edition or alter facts. Verified media found later may revise only media state/assets for that same edition.

## Front-page list previews

During a production build, `scripts/lib/reader-thumbnails.mjs` uses the existing Sharp dependency on local editorial images in the seven most recent issues plus the latest readable English issue if it falls outside that set. The reader references the smaller files through a Vite virtual module. Eligible previews preserve aspect ratio, are at most 480px wide, use WebP quality 84 and must be smaller than the original.

For the Chinese front page, `virtual:reader-lead` supplies the current local cover path and, when smaller, an 840px WebP (quality 86). The hint and the image share the same `srcset` and `sizes` so the browser chooses just one file for the screen and its pixel density. The reader requests it at low priority while its modules load. Section links, archive searches, editions, topics, English and other readers skip this hint. The loaded issue remains authoritative, including if its cover has changed since the build.

The thumbnail build emits hashed assets only. Keep canonical JSON, source attribution, credits, alt text and original media unchanged. Article detail, calendar and offline weekly reader retain their originals. The build and reader match previews with `assetKey` (owner, kind, source URL and file path). A corrected source at the same path bypasses the old preview, while translated alt text reuses it. Missing lead or list previews fall back once to the original. Development and older issues work with no preview map.
