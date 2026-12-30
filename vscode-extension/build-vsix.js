/*
 * Builds the installable extension: node vscode-extension/build-vsix.js
 * A .vsix file is a ZIP archive, written here without any package. The studio, the compatibility SDK
 * and the lessons are copied into bundled/, so the extension also works without the rest of the repository.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const EXT = __dirname;
const LAB = path.join(EXT, '..');
const BUNDLED = path.join(EXT, 'bundled');
const pkg = JSON.parse(fs.readFileSync(path.join(EXT, 'package.json'), 'utf8'));
const nls = JSON.parse(fs.readFileSync(path.join(EXT, 'package.nls.json'), 'utf8'));

/** Every file below a folder as [name with /, full path]. */
function walk(dir, skip = () => false, prefix = '') {
    return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
        const rel = prefix + e.name;
        if (skip(rel)) return [];
        return e.isDirectory() ? walk(path.join(dir, e.name), skip, rel + '/') : [[rel, path.join(dir, e.name)]];
    });
}

fs.rmSync(BUNDLED, { recursive: true, force: true });
const copy = (rel, skip = () => false) => fs.cpSync(path.join(LAB, rel), path.join(BUNDLED, rel), { recursive: true, filter: (f) => !skip(path.relative(LAB, f).split(path.sep).join('/')) });
copy('android-sdk/src');
copy('studio', (f) => f === 'studio/test');
copy('public/studio');
copy('public/studio.html');
copy('public/styles.css');

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (s) => s.replace(/^%(.*)%$/, (_, k) => nls[k]);
const TYPES = { png: 'image/png', json: 'application/json', js: 'application/javascript', java: 'text/plain', txt: 'text/plain', md: 'text/markdown', svg: 'image/svg+xml', css: 'text/css', html: 'text/html', xml: 'text/xml', vsixmanifest: 'text/xml' };
const files = walk(EXT, (f) => /^(build-vsix\.\w+|test|node_modules)$|\.vsix$|(^|\/)(\.git|__pycache__)$/.test(f));
files.push(['LICENSE', path.join(LAB, 'LICENSE')]);
for (const [name] of files) if (name !== 'LICENSE' && !TYPES[path.extname(name).slice(1)]) throw new Error('No content type for ' + name);

const entries = [
    ['[Content_Types].xml', Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${Object.entries(TYPES).map(([e, t]) => `<Default Extension=".${e}" ContentType="${t}"/>`).join('')}<Override PartName="/extension/LICENSE" ContentType="text/plain"/></Types>
`)],
    ['extension.vsixmanifest', Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${pkg.name}" Version="${pkg.version}" Publisher="${pkg.publisher}"/>
    <DisplayName>${xml(text(pkg.displayName))}</DisplayName>
    <Description xml:space="preserve">${xml(text(pkg.description))}</Description>
    <Tags>${xml(pkg.keywords.join(','))}</Tags>
    <Categories>${xml(pkg.categories.join(','))}</Categories>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${pkg.engines.vscode}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="${xml(pkg.repository.url)}"/>
    </Properties>
    <License>extension/LICENSE</License>
    <Icon>extension/${pkg.icon}</Icon>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/${pkg.icon}" Addressable="true"/>
  </Assets>
</PackageManifest>
`)],
    ...files.map(([name, full]) => ['extension/' + name, fs.readFileSync(full)])
];

/* ---------- ZIP ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // fixed, so the same sources give the same file
const parts = [];
const index = [];
let offset = 0;
for (const [name, data] of entries) {
    const label = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(0x800, 2); // names are UTF-8
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(DATE, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(label.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, label, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, label);
    offset += 30 + label.length + packed.length;
}
const directory = Buffer.concat(index);
const end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1');
end.writeUInt16LE(entries.length, 8);
end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(directory.length, 12);
end.writeUInt32LE(offset, 16);

const out = path.join(EXT, `${pkg.name}-${pkg.version}.vsix`);
fs.writeFileSync(out, Buffer.concat([...parts, directory, end]));
console.log(`VSIX_BUILT: ${out} (${fs.statSync(out).size} bytes, ${entries.length} files)`);
