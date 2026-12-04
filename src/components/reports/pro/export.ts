"use client";
// Slide export without third-party libraries: compose SVG → PNG (canvas), CSV, and a minimal
// Office Open XML writer that produces native .pptx decks (editable titles + chart images).

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

let measureCtx: CanvasRenderingContext2D | null = null;
function wrapText(text: string, font: string, maxW: number): string[] {
  measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
  if (!measureCtx) return [text];
  measureCtx.font = font;
  const words = text.split(/\s+/); const lines: string[] = []; let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (measureCtx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Compose a slide element into one standalone SVG string (charts + marked text). */
export function composeSvg(slide: HTMLElement, opts: { skipRoles?: string[] } = {}): { svg: string; w: number; h: number; top: number } {
  const box = slide.getBoundingClientRect();
  const skip = (el: Element) => !!opts.skipRoles?.includes(el.getAttribute("data-export-role") || "");
  const parts: string[] = [];
  let minY = Infinity, maxY = 0;
  slide.querySelectorAll<HTMLElement | SVGSVGElement>("[data-export], [data-export-text]").forEach(el => {
    if (skip(el) || el.closest("[data-export-skip]")) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = r.left - box.left, y = r.top - box.top;
    minY = Math.min(minY, y); maxY = Math.max(maxY, y + r.height);
    if (el instanceof SVGSVGElement) {
      const clone = el.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("x", String(x)); clone.setAttribute("y", String(y));
      clone.setAttribute("width", String(r.width)); clone.setAttribute("height", String(r.height));
      parts.push(new XMLSerializer().serializeToString(clone));
    } else {
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize) || 12, weight = cs.fontWeight, color = cs.color;
      const font = `${weight} ${size}px ${cs.fontFamily}`;
      const lh = parseFloat(cs.lineHeight) || size * 1.3;
      const lines = wrapText((el.innerText || "").replace(/\s+/g, " ").trim(), font, r.width + 2);
      const anchor = cs.textAlign === "right" ? "end" : cs.textAlign === "center" ? "middle" : "start";
      const tx = anchor === "end" ? x + r.width : anchor === "middle" ? x + r.width / 2 : x;
      lines.forEach((l, i) => parts.push(
        `<text x="${tx}" y="${y + (i + 0.78) * lh}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" ${cs.fontStyle === "italic" ? 'font-style="italic"' : ""}>${esc(l)}</text>`));
    }
  });
  if (!isFinite(minY)) minY = 0;
  const pad = 16, top = Math.max(0, minY - pad), h = Math.ceil(maxY - top + pad), w = Math.ceil(box.width);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 ${top} ${w} ${h}"><rect x="0" y="${top}" width="${w}" height="${h}" fill="#ffffff"/>${parts.join("")}</svg>`;
  return { svg, w, h, top };
}

export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("render failed")); img.src = url; });
    const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
    const ctx = c.getContext("2d")!; ctx.scale(scale, scale); ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("png failed")), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function toCsv(rows: (string | number)[][]): Blob {
  const cell = (v: string | number) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return new Blob(["\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}

// ─── Minimal ZIP (store, no compression) ─────────────────────────────────────
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder(); const chunks: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(e.buffer)] as BlobPart[], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

// ─── PPTX ────────────────────────────────────────────────────────────────────
export interface PptSlide { title: string; subtitle?: string; image: Uint8Array; imgW: number; imgH: number; bullets?: string[]; footer?: string }

const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
const EMU = 914400; // per inch
const SW = 12192000, SH = 6858000;
const emptyTree = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;

function textBox(id: number, name: string, x: number, y: number, cx: number, cy: number, paras: { text: string; sz: number; b?: boolean; color?: string; bullet?: boolean }[]) {
  const ps = paras.map(p => `<a:p>${p.bullet ? `<a:pPr marL="171450" indent="-171450"><a:buFont typeface="Arial"/><a:buChar char="•"/></a:pPr>` : ""}<a:r><a:rPr lang="en-US" sz="${p.sz}" b="${p.b ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${p.color || "1E293B"}"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${esc(p.text)}</a:t></a:r></a:p>`).join("");
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${ps}</p:txBody></p:sp>`;
}

function slideXml(s: PptSlide, n: number) {
  const m = 0.45 * EMU, titleH = 0.75 * EMU, subH = 0.3 * EMU;
  const hasB = !!s.bullets?.length;
  const areaX = m, areaY = m + titleH + subH + 0.12 * EMU, areaW = (hasB ? SW * 0.7 : SW) - 2 * m + (hasB ? m : 0), areaH = SH - areaY - 0.55 * EMU;
  const ratio = s.imgW / s.imgH; let iw = areaW, ih = iw / ratio; if (ih > areaH) { ih = areaH; iw = ih * ratio; }
  const parts = [
    textBox(2, "Title", m, m, SW - 2 * m, titleH, [{ text: s.title, sz: 2200, b: true }]),
    s.subtitle ? textBox(3, "Subtitle", m, m + titleH, SW - 2 * m, subH, [{ text: s.subtitle, sz: 1100, color: "64748B" }]) : "",
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="4" name="Rule"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${m}" y="${Math.round(m + titleH + subH + 0.04 * EMU)}"/><a:ext cx="${SW - 2 * m}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="9525"><a:solidFill><a:srgbClr val="1E293B"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`,
    `<p:pic><p:nvPicPr><p:cNvPr id="5" name="Chart ${n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(areaX)}" y="${Math.round(areaY)}"/><a:ext cx="${Math.round(iw)}" cy="${Math.round(ih)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
    hasB ? textBox(6, "Key messages", SW * 0.7 + 0.1 * EMU, areaY, SW * 0.3 - m - 0.1 * EMU, areaH, [{ text: "Key messages", sz: 1200, b: true, color: "2563EB" }, ...s.bullets!.map(b => ({ text: b, sz: 1050, bullet: true, color: "334155" }))]) : "",
    textBox(7, "Footer", m, SH - 0.42 * EMU, SW - 2 * m, 0.25 * EMU, [{ text: s.footer || "", sz: 800, color: "94A3B8" }]),
  ];
  return `${XML}<p:sld ${NS}><p:cSld><p:spTree>${emptyTree}${parts.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

const THEME = `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Snowplan"><a:themeElements><a:clrScheme name="Snowplan"><a:dk1><a:srgbClr val="1E293B"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="334155"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="29B5E8"/></a:accent1><a:accent2><a:srgbClr val="2563EB"/></a:accent2><a:accent3><a:srgbClr val="16A34A"/></a:accent3><a:accent4><a:srgbClr val="DC2626"/></a:accent4><a:accent5><a:srgbClr val="A8B0BC"/></a:accent5><a:accent6><a:srgbClr val="F59E0B"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="Snowplan"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Snowplan"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

export function buildPptx(slides: PptSlide[]): Blob {
  const enc = new TextEncoder(); const t = (s: string) => enc.encode(s);
  const rel = (items: [string, string, string][]) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join("")}</Relationships>`;
  const files: { name: string; data: Uint8Array }[] = [
    { name: "[Content_Types].xml", data: t(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`) },
    { name: "_rels/.rels", data: t(rel([["rId1", "officeDocument", "ppt/presentation.xml"]])) },
    { name: "ppt/presentation.xml", data: t(`${XML}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`) },
    { name: "ppt/_rels/presentation.xml.rels", data: t(rel([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ...slides.map((_, i) => [`rId${i + 2}`, "slide", `slides/slide${i + 1}.xml`] as [string, string, string]), [`rId${slides.length + 2}`, "theme", "theme/theme1.xml"]])) },
    { name: "ppt/slideMasters/slideMaster1.xml", data: t(`${XML}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${emptyTree}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`) },
    { name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: t(rel([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]])) },
    { name: "ppt/slideLayouts/slideLayout1.xml", data: t(`${XML}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`) },
    { name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: t(rel([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]])) },
    { name: "ppt/theme/theme1.xml", data: t(THEME) },
  ];
  slides.forEach((s, i) => {
    files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: t(slideXml(s, i + 1)) });
    files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: t(rel([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "image", `../media/image${i + 1}.png`]])) });
    files.push({ name: `ppt/media/image${i + 1}.png`, data: s.image });
  });
  return zip(files);
}
