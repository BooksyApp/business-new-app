# App Store screenshots

`ios/ios-6.9/` (1320x2868, APP_IPHONE_67) and `ios/ios-6.5/` (1284x2778, APP_IPHONE_65). Order = file-name prefix 01, 02, ...
Source of truth: `booqi/brand/store-package/` (outside this repo); copy from there when the images change.

Upload: release workflow input `store_screenshots=true` runs `apps/mobile/scripts/asc-screenshots.js`: only the EDITABLE App Store
version, az (else primary) localization, only these two display types; never submits for review, never changes version/metadata/build.
Local check without network: `node apps/mobile/scripts/asc-screenshots.js --dry-run`.
Google Play has no API key here: upload by hand from `booqi/brand/store-package/<app>/play-*` (README there).
