/*
 * Reading and writing ZIP files (.jar, .aar, .apk) without a package or a Java start.
 * An entry is { name, method, crc, size, packed }: packed bytes are copied as they are, so nothing is compressed twice.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = zlib.crc32 || ((buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; });

/** Entries of a ZIP file; folders are left out. */
function readZip(file) {
    const buf = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
    let end = buf.length - 22;
    while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
    if (end < 0) throw new Error('Not a ZIP file: ' + (Buffer.isBuffer(file) ? 'data' : file));
    const out = [];
    let p = buf.readUInt32LE(end + 16);
    for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
        if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Damaged ZIP file: ' + (Buffer.isBuffer(file) ? 'data' : file));
        const packedSize = buf.readUInt32LE(p + 20);
        const nameEnd = p + 46 + buf.readUInt16LE(p + 28);
        const name = buf.toString('utf8', p + 46, nameEnd);
        const local = buf.readUInt32LE(p + 42);
        const data = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        if (!name.endsWith('/')) {
            out.push({ name, method: buf.readUInt16LE(p + 10), crc: buf.readUInt32LE(p + 16), size: buf.readUInt32LE(p + 24), packed: buf.subarray(data, data + packedSize) });
        }
        p = nameEnd + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    }
    return out;
}

const unpack = (e) => (e.method === 0 ? e.packed : zlib.inflateRawSync(e.packed));

/** store: true keeps the data uncompressed, as Android wants it for some files. */
function entry(name, data, store = false) {
    return { name, method: store ? 0 : 8, crc: crc32(data), size: data.length, packed: store ? data : zlib.deflateRawSync(data) };
}

function writeZip(file, entries) {
    const parts = [];
    const index = [];
    let offset = 0;
    for (const e of entries) {
        const label = Buffer.from(e.name, 'utf8');
        const common = Buffer.alloc(26);
        common.writeUInt16LE(20, 0);
        common.writeUInt16LE(0x800, 2); // names are UTF-8
        common.writeUInt16LE(e.method, 4);
        common.writeUInt16LE((1 << 5) | 1, 8); // 1980-01-01: the same input gives the same file
        common.writeUInt32LE(e.crc, 10);
        common.writeUInt32LE(e.packed.length, 14);
        common.writeUInt32LE(e.size, 18);
        common.writeUInt16LE(label.length, 22);
        parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, label, e.packed);
        const tail = Buffer.alloc(14);
        tail.writeUInt32LE(offset, 10);
        index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, label);
        offset += 30 + label.length + e.packed.length;
    }
    const directory = Buffer.concat(index);
    const end = Buffer.alloc(22);
    end.write('PK\x05\x06', 0, 'latin1');
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    fs.writeFileSync(file, Buffer.concat([...parts, directory, end]));
}

/** Unpacks into a folder. Names that would leave the folder are refused. */
function extract(file, dir) {
    for (const e of readZip(file)) {
        const to = path.join(dir, e.name);
        if (!to.startsWith(path.resolve(dir) + path.sep)) throw new Error('Unsafe name in ' + file + ': ' + e.name);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, unpack(e));
    }
}

module.exports = { readZip, writeZip, entry, unpack, extract };
