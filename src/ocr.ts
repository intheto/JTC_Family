// The separate page confines OpenCV's dynamic code generation to a short-lived document.
export function recognize(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.src = "/recognize.html";
    function dispose() {
      window.removeEventListener("message", receive);
      clearTimeout(timer);
      frame.remove();
    }
    function receive(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== frame.contentWindow)
        return;
      dispose();
      if (typeof e.data?.text === "string") resolve(e.data.text);
      else reject(Error("OCR unavailable"));
    }
    const timer = setTimeout(() => {
      dispose();
      reject(Error("timeout"));
    }, 120000);
    window.addEventListener("message", receive);
    frame.onload = () =>
      frame.contentWindow?.postMessage(file, location.origin);
    document.body.append(frame);
  });
}
