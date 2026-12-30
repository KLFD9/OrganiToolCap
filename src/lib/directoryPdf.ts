import svgpath from "svgpath";
import { marks } from "./brandMarks";
import { capBrand } from "./capBrand";
import { groupDirectory } from "./directoryEditions";
import { jsPDF } from "jspdf";
import { applyPdfMetadata } from "./pdfExport";
import type { Contact } from "./contactCard";

// Les logos CAP embarqués sont des tracés monochromes, sans transformation.
function drawLogo(pdf: jsPDF, section: string) {
  const brand = capBrand(section);
  const svg = marks[brand.logo];
  const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
  const scale = Math.min(42 / Number(w), 15 / Number(h));
  const top = 21 - scale * Number(h) / 2;
  pdf.setFillColor(brand.logo === "engine" ? brand.accent : "#472F74");
  for (const [, path] of svg.matchAll(/<path[^>]*?\sd="([^"]+)"/g)) {
    svgpath(path).abs().unarc().unshort().scale(scale).translate(14, top).iterate((segment, _, x, y) => {
      switch (segment[0]) {
        case "M": pdf.moveTo(segment[1], segment[2]); break;
        case "L": pdf.lineTo(segment[1], segment[2]); break;
        case "H": pdf.lineTo(segment[1], y); break;
        case "V": pdf.lineTo(x, segment[1]); break;
        case "C": pdf.curveTo(segment[1], segment[2], segment[3], segment[4], segment[5], segment[6]); break;
        case "Q": pdf.curveTo((x+2*segment[1])/3, (y+2*segment[2])/3, (segment[3]+2*segment[1])/3, (segment[4]+2*segment[2])/3, segment[3], segment[4]); break;
        case "Z": pdf.close(); break;
      }
    });
    pdf.fill();
  }
}

export function directoryPdf(rows: Contact[], title: string, compact = false) {
  const pdf = new jsPDF({ format: "a4", compress: true });
  const purple = "#472F74";
  applyPdfMetadata(pdf, { title: "Annuaire téléphonique", subtitle: title || "Contacts professionnels" });
  let y = 0;
  let section = "";
  const lineHeight = compact ? 4.25 : 5;
  const padding = compact ? 3 : 6;
  const primary = compact ? 10 : 11;
  function label(value: string, x: number, top: number, size: number, color: string, bold = false) {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    pdf.text(value, x, top);
  }
  function header() {
    drawLogo(pdf, section);
    pdf.setFillColor(capBrand(section).accent).rect(60, 16, 0.9, 10, "F");
    label("Annuaire téléphonique", 65, 23, 19, "#25222a", true);
    const date = new Date().toLocaleDateString("fr-FR");
    label(date, 174, 22, 10, purple, true);
    const heading = [section, title.trim() === "Nouvel organigramme" ? "" : title].filter(Boolean).join("   /   ").replace(/\s+/g, " ").trim();
    if (heading) {
      pdf.setFont("helvetica", "normal").setFontSize(10);
      const width = pdf.getTextWidth(heading);
      label(heading, 14, 35, width > 180 ? 1800 / width : 10, "#52525b");
    }
    label("NOM ET FONCTION", 16, 43, 8, purple, true);
    label("TÉLÉPHONE ET E-MAIL", 112, 43, 8, purple, true);
    pdf.setDrawColor(purple).setLineWidth(0.35).line(14, 46, 196, 46);
    y = 47;
  }
  const groups = rows.some(row => row.entity?.trim()) ? groupDirectory(rows) : [["", rows] as const];
  groups.forEach(([entity, members], index) => {
    if (index) pdf.addPage();
    section = entity;
    if (entity) pdf.outline.add(null, entity, { pageNumber: pdf.getNumberOfPages() });
    header();
    members.forEach((row, i) => {
      function lines(text: string, size: number, width: number, bold = false): string[] {
        pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
        return text.trim() ? pdf.splitTextToSize(text.trim(), width) : [];
      }
      const names = lines(row.name.trim() || "Sans nom", primary, 89, true);
      const phones = lines(row.phone.trim() || "—", primary, 80, true);
      const left = names.concat(lines([row.role, row.department].filter(Boolean).join(" · "), 9, 89));
      const right = phones.concat(lines(row.email, 9, 80));
      const phone = row.phone.replace(/[\s.()-]/g, "");
      const tel = /^\+?\d{4,15}$/.test(phone) ? "tel:" + phone : "";
      const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) ? "mailto:" + encodeURIComponent(row.email.trim()).replace("%40", "@") : "";
      const length = Math.max(left.length, right.length, 2);
      if (y + length * lineHeight + padding > 278 && y > 47) {
        pdf.addPage();
        header();
      }
      // Peindre le fond entier avant le texte, y compris pour les fiches multipages.
      let start = 0;
      while (start < length) {
        const count = Math.min(length - start, Math.floor((278 - y - padding) / lineHeight));
        if (count < 1) {
          pdf.addPage();
          header();
          continue;
        }
        const height = count * lineHeight + padding;
        if (i % 2 === 0) pdf.setFillColor("#f5f2fa").rect(14, y, 182, height, "F");
        for (let j = start; j < start + count; j++) {
          const baseline = y + (compact ? 5 : 7) + (j - start) * lineHeight;
          if (left[j]) label(left[j], 16, baseline, j < names.length ? primary : 9, j < names.length ? "#25222a" : "#52525b", j < names.length);
          if (right[j]) {
            label(right[j], 112, baseline, j < phones.length ? primary : 9, j < phones.length ? purple : "#52525b", j < phones.length);
            const url = j < phones.length ? tel : mail;
            if (url) pdf.link(112, baseline - 3.3, pdf.getTextWidth(right[j]), lineHeight, { url });
          }
        }
        y += height;
        start += count;
      }
    });
  });
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor("#dedbe6").line(14, 281, 196, 281);
    label("Usage interne   /   " + rows.length + (rows.length === 1 ? " fiche" : " fiches"), 14, 287, 9, "#52525b");
    label(p + " / " + pages, 178, 287, 9, purple, true);
  }
  return pdf;
}
