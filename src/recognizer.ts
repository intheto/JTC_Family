import { readCover } from "./cover";
import { PaddleOCR } from "@paddleocr/paddleocr-js";

export async function recognize(file: File) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1700 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const det = "PP-OCRv5_mobile_det",
    rec = "korean_PP-OCRv5_mobile_rec";
  const ocr = await PaddleOCR.create({
    textDetectionModelName: det,
    textDetectionModelAsset: { url: "/models/" + det + ".tar" },
    textRecognitionModelName: rec,
    textRecognitionModelAsset: { url: "/models/" + rec + ".tar" },
    ortOptions: {
      backend: "wasm",
      numThreads: 1,
      wasmPaths: location.origin + "/ort/",
    },
  });
  try {
    const [result] = await ocr.predict(canvas, {
      textDetLimitSideLen: 1280,
      textDetLimitType: "max",
      textRecScoreThresh: 0.35,
    });
    return {
      cover: readCover(result.items),
      text: result.items
        .map((item) => item.text)
        .join("\n")
        .trim(),
    };
  } finally {
    canvas.width = canvas.height = 0;
    ocr.dispose();
  }
}

window.addEventListener("message", async (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== parent ||
    !(event.data instanceof File)
  )
    return;
  try {
    parent.postMessage(await recognize(event.data), location.origin);
  } catch {
    parent.postMessage({ error: true }, location.origin);
  }
});
