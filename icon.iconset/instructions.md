# App Icon

## Source image requirements

- **Format:** PNG
- **Size:** 1024×1024 pixels (minimum)
- **Shape:** The image should fill the full canvas — macOS applies its own rounded-rect mask on top
- **Transparency:** Avoid transparency; use a solid background color

Save your source image as `source.png` in this directory.

## Regenerating icons

After replacing `source.png`, run:

```bash
./icon.iconset/generate.sh
```

This uses macOS `sips` to resize `source.png` into all 10 required sizes for a `.iconset` folder. Electrobun's build then converts the `.iconset` to `.icns` automatically.

## Regenerating source.png from Lucide

To regenerate the default icon (Lucide PenLine, white on dark gray):

```bash
bun run icon.iconset/generate-source.ts
```

Then run `generate.sh` to create all sizes.
