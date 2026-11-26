# Local editorial preview

This project is intentionally absent from `../index.yaml` order. Text blocks
remain the editor's TODOs. Add `places`, `people` and `sources` to the map,
tree and final scenes respectively; their bilingual fields are validated by
the shared model. Coordinates are percentages on the schematic map, not GPS.
No family relationships or village locations are inferred from the skeleton.

From `web/`, after `npm ci`:

```sh
npm run data
SANKOFA_PREVIEW_FEATURES=afro-abkhazians node scripts/build-features.ts ../content public/data public/media
npm run dev
```

Open `/ru/features/afro-abkhazians/`. Missing paintings have a neutral placeholder.
The same generated data works with `npm run build && npm run preview` and
`npm run e2e -- e2e/afro-abkhazians.spec.ts`. Preview data is local only: never
upload that build. Run `npm run data` without the environment variable before
a production build; this removes hidden feature data and media. The preview
feature never enters the public catalogue, sitemap, feed or SEO pages.

Import the artist's PNG layers (requires `cwebp` on PATH):

```sh
node scripts/import-afro-abkhazians-art.mjs
```

An optional argument overrides the input directory. Only filenames declared
in the YAML are imported, losslessly with alpha preserved. Missing files are
reported as pending. Rebuild the feature data after importing.

Calm mode can be switched on in the toolbar. The operating system's
reduced-motion preference always takes precedence, as in the shared Kit. Map pins are native buttons. Tree entries with `scene` navigate to
that scene; parent names remain visible alongside generation groupings.
