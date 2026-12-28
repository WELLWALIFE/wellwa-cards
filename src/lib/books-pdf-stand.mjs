// In tests: stands where lib/render-page.ts is. There is no browser there; the document that would be printed is kept to be read.
export const browserAvailable = () => globalThis.pdfStand?.on ?? false;
export const htmlToPdf = async (html, sheet) => { globalThis.pdfStand.docs.push({ html, sheet }); return Buffer.from("%PDF-1.4 TEST"); };
