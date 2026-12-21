type Line = { text: string; poly: [number, number][]; score: number };

// Ignore small blurbs and bylines. Keep adjacent large lines in reading order.
export function readCover(items: Line[]) {
  const lines = items
    .map(({ poly, text, score }) => {
      const [a, b, c] = poly;
      const length = (p: number[], q: number[]) =>
        Math.hypot(p[0] - q[0], p[1] - q[1]);
      return {
        text: text.trim(),
        height: Math.min(length(a, b), length(b, c)),
        y: a[1],
        x: a[0],
        score,
      };
    })
    .filter((l) => /[\p{L}\d]/u.test(l.text))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const imprint = lines
    .slice()
    .reverse()
    .find(
      (l) =>
        /(출판사|출판|문고|문학사|북스|도서출판|출판그룹)/.test(l.text) &&
        l.text.length <= 25,
    );
  const candidates = lines.filter(
    (l) =>
      l !== imprint && !/(지음|글쓴이|옮김|그림|지은이|옮긴이)$/.test(l.text),
  );
  const weight = (line: (typeof lines)[number]) =>
    line.height * Math.sqrt(line.score);
  const main = candidates.reduce<(typeof lines)[number] | undefined>(
    (best, line) => (!best || weight(line) > weight(best) ? line : best),
    undefined,
  );
  const title = main
    ? candidates
        .filter(
          (l) =>
            l.height >= main.height * 0.72 &&
            Math.abs(l.y - main.y) < main.height * 2.4,
        )
        .map((l) => l.text)
        .join(" ")
    : "";
  return { title: title.slice(0, 120), publisher: imprint?.text ?? "" };
}

export async function thumbnail(file: File) {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 400 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.52, 0.32]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.startsWith("data:image/jpeg;base64,") && data.length <= 90000)
        return data;
    }
    throw Error("Cover too large");
  } finally {
    image.close();
  }
}
