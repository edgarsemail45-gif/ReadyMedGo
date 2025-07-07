// src/lib/docGen.js  (ES‑module)
import fs from 'fs';
import path from 'path';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { DOMParser } from '@xmldom/xmldom';

export function fillTemplate(templatePath, dataObj) {
  const content = fs.readFileSync(templatePath, 'binary');
  const zip     = new PizZip(content);
  const doc     = new Docxtemplater(zip, { parser: tag => ({ get: s => dataObj[s] ?? '' }) });

  doc.render();                                  // ⬅️ fills every {{tag}}
  return doc.getZip().generate({ type: 'nodebuffer' });
}
