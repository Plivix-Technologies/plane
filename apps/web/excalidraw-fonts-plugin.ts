/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { Plugin } from "vite";

/** Where the app finds the fonts of the whiteboards */
const FOLDER = "excalidraw";
/** 13 MB for Chinese handwriting. Without it, such text is drawn in a font of the device. */
const LEFT_OUT = "Xiaolai";

/** Puts the fonts that whiteboards draw with next to the app. Otherwise the library loads them from another website. */
export const excalidrawFonts = (): Plugin => ({
  name: "excalidraw-fonts",
  apply: "build",
  applyToEnvironment: (environment) => environment.name === "client",
  generateBundle() {
    const library = path.dirname(createRequire(import.meta.url).resolve("@excalidraw/excalidraw"));
    const fonts = path.join(library, "fonts");
    for (const file of readdirSync(fonts, { recursive: true, encoding: "utf8" })) {
      if (!file.endsWith(".woff2") || file.startsWith(LEFT_OUT)) continue;
      this.emitFile({
        type: "asset",
        fileName: `${FOLDER}/fonts/${file.split(path.sep).join("/")}`,
        source: readFileSync(path.join(fonts, file)),
      });
    }
  },
});
