import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public/ort", { recursive: true });
for (const suffix of [".jsep", ""])
  for (const ext of ["mjs", "wasm"]) {
    const file = "ort-wasm-simd-threaded" + suffix + "." + ext;
    copyFileSync(
      "node_modules/onnxruntime-web/dist/" + file,
      "public/ort/" + file,
    );
  }
