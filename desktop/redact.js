import { Document } from './mu/mupdf.js';

export function redact(bytes,regions) {
  let doc;
  try {
    doc = Document.openDocument(bytes, 'application/pdf').asPDF();
    if (!doc || doc.needsPassword()) throw Error('无法读取 PDF 或需要密码');
    for (const [number, boxes] of Object.entries(regions)) {
      const page = doc.loadPage(Number(number)-1);
      if (page.getAnnotations().some(a => a.getType()==='Redact'))
        throw Error('页面已有待应用的删改批注，请先处理');
      const [left,top,right,bottom] = page.getBounds();
      for (const [x,y,w,h] of boxes) {
        const rect = [Math.max(left,x),Math.max(top,y),Math.min(right,x+w),Math.min(bottom,y+h)];
        if (!rect.every(Number.isFinite) || rect[2]<=rect[0] || rect[3]<=rect[1])
          throw Error('删改区域超出页面');
        page.createAnnotation('Redact').setRect(rect);
      }
      page.applyRedactions(false,2,1,0);
      page.destroy();
    }
    const output = doc.saveToBuffer('garbage=4,compress');
    try {
      return output.asUint8Array().slice().buffer;
    } finally {
      output.destroy();
    }
  } finally {
    doc?.destroy();
  }
}
