"use client";
import { useState } from "react";

/** Resizes images in the browser (max 1600 px, JPEG 0.82) so uploads stay under the 4.5 MB request limit. */
export function ImageInput({ name, max = 1600, budgetBytes = 4_000_000 }: { name: string; max?: number; budgetBytes?: number }) {
  const [info, setInfo] = useState("");
  async function shrink(f: File): Promise<File> {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return f;
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && f.size < 900_000) return f;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : f;
  }
  return (
    <>
      <input
        name={name}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={async (e) => {
          const input = e.currentTarget;
          const files = Array.from(input.files ?? []);
          if (!files.length) return setInfo("");
          setInfo("Ottimizzo le immagini…");
          const out = await Promise.all(files.map(shrink));
          const dt = new DataTransfer();
          out.forEach((f) => dt.items.add(f));
          input.files = dt.files;
          const total = out.reduce((a, f) => a + f.size, 0);
          setInfo(`${out.length} immagini, ${(total / 1e6).toFixed(1)} MB${total > budgetBytes ? " — troppo grandi in totale: caricane meno per volta" : ""}`);
        }}
      />
      {info ? <span className="muted">{info}</span> : null}
    </>
  );
}
