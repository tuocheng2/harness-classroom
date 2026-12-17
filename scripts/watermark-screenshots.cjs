// SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
// SPDX-License-Identifier: Zlib
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const author = '科学城春蕾学校 · 信息科技李老师';
const watermark = `Harness Classroom | Copyright 2026 ${author} | Zlib`;
const screenshots = [
  'docs/screenshots/teacher-overview.png',
  'docs/screenshots/teacher-students.png',
  'docs/screenshots/teacher-submissions.png',
  'docs/screenshots/student-classroom.png',
  'docs/screenshots/student-upload.png',
];

const crcTable = new Uint32Array(256);
for (let index = 0; index < crcTable.length; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  crcTable[index] = value >>> 0;
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(name, data) {
  const type = Buffer.from(name, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([length, type, data, checksum]);
}

function textWatermarkChunk() {
  return pngChunk('iTXt', Buffer.concat([
    Buffer.from('Copyright\0\0\0\0\0', 'ascii'),
    Buffer.from(watermark, 'utf8'),
  ]));
}

function addWatermark(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!bytes.subarray(0, 8).equals(signature)) throw new Error(`Not a PNG image: ${file}`);

  const chunks = [];
  let offset = 8;
  let inserted = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + length + 12;
    if (end > bytes.length) throw new Error(`Corrupt PNG chunk: ${file}`);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    const isOldCopyright = type === 'iTXt' && data.subarray(0, data.indexOf(0)).toString('ascii') === 'Copyright';
    if (!isOldCopyright) {
      if (type === 'IEND' && !inserted) {
        chunks.push(textWatermarkChunk());
        inserted = true;
      }
      chunks.push(bytes.subarray(offset, end));
    }
    offset = end;
  }
  if (!inserted || offset !== bytes.length) throw new Error(`PNG end marker missing: ${file}`);
  const watermarked = Buffer.concat([bytes.subarray(0, 8), ...chunks]);
  fs.writeFileSync(path.join(root, file), watermarked);
  return crypto.createHash('sha256').update(watermarked).digest('hex');
}

const assets = screenshots.map(file => ({ path: file, sha256: addWatermark(file) }));
const manifest = { author, license: 'Zlib', watermark, assets };
fs.writeFileSync(path.join(root, 'docs/screenshots/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Embedded the attribution watermark in ${assets.length} screenshots and updated the integrity manifest.`);
