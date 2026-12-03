# Local editorial preview

This project is intentionally absent from `../index.yaml` order. The final editorial text is bilingual. Places, people and sources are validated
by the shared model. `geography.json` records researched coordinates and a
simplified OpenStreetMap coastline and Kodor course (ODbL 1.0). Run
`node scripts/build-afro-abkhazians-map.mjs` from `web/` to regenerate the
SVG paths and map percentages using the same geographic bounds.

The tree uses one-based generations; `generation` is optional only when
parents are absent. Co-parents without ancestry share their partner's row.
Diana is in generation 6; no undocumented parent link is inferred.

Layer descriptions follow the supplied scene brief. Final image files are
still pending; check these descriptions against the delivered layers before
publication. The declared asset list remains unchanged.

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
