/**
 * PDF'ten satır satır metin çıkarır (pdf.js, yalnızca gerektiğinde yüklenir).
 * Aynı yükseklikteki metin parçaları soldan sağa birleştirilir; sütunlu raporlar için
 * parçaların x konumları da döner (bkz. `ZirveSatir`).
 */
import type { ZirveSatir } from '@muhasebe/shared';

export async function pdfSatirlari(dosya: File, ilerleme?: (sayfa: number, toplam: number) => void): Promise<ZirveSatir[]> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const yukleme = pdfjs.getDocument({ data: new Uint8Array(await dosya.arrayBuffer()), verbosity: 0 });
  const doc = await yukleme.promise;
  const satirlar: ZirveSatir[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const sayfa = await doc.getPage(p);
      const icerik = await sayfa.getTextContent();
      const gruplar: { y: number; parcalar: { x: number; w: number; s: string }[] }[] = [];
      for (const it of icerik.items) {
        if (!('str' in it) || !it.str.trim()) continue;
        const y = it.transform[5] as number;
        let g = gruplar.find((x) => Math.abs(x.y - y) < 2.5);
        if (!g) gruplar.push((g = { y, parcalar: [] }));
        g.parcalar.push({ x: it.transform[4] as number, w: it.width, s: it.str });
      }
      gruplar.sort((a, b) => b.y - a.y);
      for (const g of gruplar) {
        g.parcalar.sort((a, b) => a.x - b.x);
        satirlar.push({ metin: g.parcalar.map((x) => x.s.trim()).join(' '), parcalar: g.parcalar });
      }
      sayfa.cleanup();
      ilerleme?.(p, doc.numPages);
    }
  } finally {
    void yukleme.destroy();
  }
  return satirlar;
}
