/*
 * The "Libraries" window of the site and the extension: well-known libraries, the search in Google Maven and
 * Maven Central, versions, and adding or removing them in a project.
 */
const fs = require('fs');
const path = require('path');
const { get, repositories, compareVersions, needsDevice, KNOWN, PROCESSORS, LibraryError } = require('./androidLibs');
const { readGradle, editGradle } = require('./gradleFile');

const COORD = /^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+(?::[A-Za-z0-9_.+-]+)?$/;
const ga = (coord) => coord.split(':').slice(0, 2).join(':');
const tested = new Map(KNOWN.flatMap(([, ...list]) => list).concat(PROCESSORS.map(([, c]) => c)).map(c => [ga(c), c]));

const GROUPS = {
    ui: ['Ekran ve görünüm', 'Screens and looks'], images: ['Resim ve animasyon', 'Pictures and animation'], data: ['Veri ve JSON', 'Data and JSON'],
    net: ['İnternet', 'Internet'], tools: ['Yardımcı araçlar', 'Helpers'], parts: ['Uygulama yapısı', 'Structure of the app']
};
/** [name, libraries, group, Turkish, English]; without a version it is the one of KNOWN, which the tests use. */
const LIST = [
    ['Material Components', ['com.google.android.material:material'], 'ui', 'Google’ın hazır düğme, kart, menü ve temaları', 'Buttons, cards, menus and themes by Google'],
    ['ConstraintLayout', ['androidx.constraintlayout:constraintlayout'], 'ui', 'Öğeleri birbirine bağlayan esnek yerleşim', 'Flexible layout that ties views together'],
    ['RecyclerView', ['androidx.recyclerview:recyclerview'], 'ui', 'Uzun listeler', 'Long lists'],
    ['CardView', ['androidx.cardview:cardview'], 'ui', 'Gölgeli, yuvarlak köşeli kart', 'Card with a shadow and round corners'],
    ['ViewPager2', ['androidx.viewpager2:viewpager2'], 'ui', 'Kaydırılan sayfalar', 'Pages to swipe through'],
    ['SwipeRefreshLayout', ['androidx.swiperefreshlayout:swiperefreshlayout'], 'ui', 'Aşağı çekerek yenileme', 'Pull down to refresh'],
    ['FlexboxLayout', ['com.google.android.flexbox:flexbox:3.0.0'], 'ui', 'Satıra sığmayanı alta geçiren yerleşim', 'Layout that wraps like text'],
    ['Toasty', ['com.github.GrenderG:Toasty:1.5.2'], 'ui', 'Renkli ve simgeli Toast mesajları', 'Toasts with colours and icons'],
    ['MPAndroidChart', ['com.github.PhilJay:MPAndroidChart'], 'ui', 'Çizgi, sütun ve pasta grafikleri', 'Line, bar and pie charts'],
    ['SDP', ['com.intuit.sdp:sdp-android:1.1.1'], 'ui', 'Ekrana göre büyüyen ölçüler (@dimen/_16sdp)', 'Sizes that grow with the screen (@dimen/_16sdp)'],
    ['SSP', ['com.intuit.ssp:ssp-android:1.1.1'], 'ui', 'Ekrana göre büyüyen yazılar (@dimen/_16ssp)', 'Text sizes that grow with the screen (@dimen/_16ssp)'],
    ['Splash Screen', ['androidx.core:core-splashscreen'], 'ui', 'Açılış ekranı', 'Screen while the app starts'],

    ['Glide', ['com.github.bumptech.glide:glide'], 'images', 'İnternetten ve dosyadan resim yükler, saklar', 'Loads and keeps pictures from the internet and files'],
    ['Picasso', ['com.squareup.picasso:picasso'], 'images', 'Tek satırda internetten resim', 'Pictures from the internet in one line'],
    ['CircleImageView', ['de.hdodenhof:circleimageview'], 'images', 'Yuvarlak profil resmi', 'Round profile picture'],
    ['Lottie', ['com.airbnb.android:lottie'], 'images', 'JSON dosyasından animasyon', 'Animations from JSON files'],
    ['Shimmer', ['com.facebook.shimmer:shimmer'], 'images', 'Yüklenirken parlayan yer tutucu', 'Shining placeholder while something loads'],
    ['ZXing', ['com.google.zxing:core'], 'images', 'QR kod ve barkod üretir, okur', 'Makes and reads QR codes and bar codes'],
    ['ZXing Android Embedded', ['com.journeyapps:zxing-android-embedded:4.3.0'], 'images', 'Kamerayla QR kod okuma ekranı', 'Screen that scans QR codes with the camera'],

    ['Gson', ['com.google.code.gson:gson'], 'data', 'JSON ile Java nesnesi arasında çevirir', 'Turns JSON into Java objects and back'],
    ['Room', ['androidx.room:room-runtime'], 'data', 'SQLite veritabanı, sorguları denetlenir', 'SQLite database with checked queries', ['androidx.room:room-compiler']],
    ['Moshi', ['com.squareup.moshi:moshi'], 'data', 'Küçük JSON kitaplığı', 'Small JSON library'],
    ['Jackson', ['com.fasterxml.jackson.core:jackson-databind'], 'data', 'Çok seçenekli JSON kitaplığı', 'JSON library with many options'],
    ['Preference', ['androidx.preference:preference'], 'data', 'Hazır ayarlar ekranı', 'Ready-made settings screen'],

    ['Retrofit', ['com.squareup.retrofit2:retrofit', 'com.squareup.retrofit2:converter-gson'], 'net', 'Web servisini Java arayüzü olarak çağırır', 'Calls a web service as a Java interface'],
    ['OkHttp', ['com.squareup.okhttp3:okhttp'], 'net', 'HTTP istekleri', 'HTTP requests'],
    ['Volley', ['com.android.volley:volley'], 'net', 'Kısa JSON ve metin istekleri', 'Short requests for JSON and text'],
    ['jsoup', ['org.jsoup:jsoup'], 'net', 'Web sayfasından bilgi okur (HTML)', 'Reads information from web pages (HTML)'],
    ['WebKit', ['androidx.webkit:webkit'], 'net', 'WebView için ek özellikler', 'More features for WebView'],

    ['Lifecycle', ['androidx.lifecycle:lifecycle-viewmodel', 'androidx.lifecycle:lifecycle-livedata', 'androidx.lifecycle:lifecycle-runtime'], 'parts', 'ViewModel ve LiveData', 'ViewModel and LiveData'],
    ['Fragment', ['androidx.fragment:fragment'], 'parts', 'Ekran bölümleri', 'Parts of a screen'],
    ['Navigation', ['androidx.navigation:navigation-fragment', 'androidx.navigation:navigation-ui'], 'parts', 'Ekranlar arası geçiş haritası', 'Map of the ways between screens'],
    ['WorkManager', ['androidx.work:work-runtime'], 'parts', 'Uygulama kapalıyken de yapılan işler', 'Work that is done even when the app is closed'],
    ['EventBus', ['org.greenrobot:eventbus'], 'parts', 'Sınıflar arası mesaj', 'Messages between classes'],
    ['RxJava', ['io.reactivex.rxjava3:rxjava', 'io.reactivex.rxjava3:rxandroid'], 'parts', 'Veri akışları ve iş parçacıkları', 'Streams of data and threads'],
    ['Dagger', ['com.google.dagger:dagger:2.56.2'], 'parts', 'Nesneleri kendiliğinden bağlar', 'Connects objects for you', ['com.google.dagger:dagger-compiler:2.56.2']],

    ['Timber', ['com.jakewharton.timber:timber'], 'tools', 'Daha kolay Logcat', 'Easier Logcat'],
    ['Dexter', ['com.karumi:dexter:6.2.3'], 'tools', 'İzin istemeyi kısaltır', 'Asks for permissions in a few lines'],
    ['Joda-Time', ['joda-time:joda-time:2.14.0'], 'tools', 'Tarih ve saat hesabı', 'Dates and times'],
    ['Commons Lang', ['org.apache.commons:commons-lang3:3.18.0'], 'tools', 'Metin ve sayı yardımcıları', 'Helpers for texts and numbers'],
    ['Guava', ['com.google.guava:guava:33.4.8-android'], 'tools', 'Google’ın koleksiyon ve yardımcı sınıfları', 'Collections and helpers by Google'],
    ['Biometric', ['androidx.biometric:biometric'], 'tools', 'Parmak izi ve yüz tanıma', 'Fingerprint and face']
];
const full = (c) => (c.split(':').length > 2 ? c : tested.get(c));
const CATALOG = LIST.map(([name, libs, group, tr, en, processors = []]) => ({ name, group, tr, en, libs: libs.map(full), processors: processors.map(full), device: libs.map(full).some(needsDevice) }));

/* ---------- search ---------- */
const HOUR = 3600e3;
const kept = new Map();
/** The answer of a repository, kept for an hour; failures are not kept. */
function once(url) {
    const old = kept.get(url);
    if (old && Date.now() - old.at < HOUR) return old.data;
    const data = get(url).then(b => (b ? b.toString('utf8') : ''));
    kept.set(url, { at: Date.now(), data });
    data.catch(() => kept.delete(url));
    return data;
}
const stable = (v) => !/(?:alpha|beta|rc|cr|snapshot|dev|eap|preview|(?:^|[.-])m\d)/i.test(v);
const newest = (list) => { const s = list.filter(stable); return (s.length ? s : list).slice().sort(compareVersions).pop() || ''; };
const GOOGLE = 'https://dl.google.com/dl/android/maven2/';

/** All versions, newest first: { versions, latest } where latest is the newest finished one. */
async function versions(name) {
    if (!COORD.test(name)) throw new LibraryError(`"${name}" is not a library name. Write group:artifact. / Kütüphane adı grup:ad biçiminde olmalı.`);
    const [group, artifact] = name.split(':');
    for (const repo of repositories(group)) {
        const xml = await once(`${repo}${group.replace(/\./g, '/')}/${artifact}/maven-metadata.xml`);
        const list = [...xml.matchAll(/<version>\s*([^<\s]+)\s*<\/version>/g)].map(m => m[1]);
        if (list.length) return { versions: [...new Set(list)].sort(compareVersions).reverse(), latest: newest(list) };
    }
    return { versions: [], latest: '' };
}

async function inGoogle(words) {
    const groups = [...(await once(GOOGLE + 'master-index.xml')).matchAll(/<([\w.-]+)\s*\/>/g)].map(m => m[1]);
    const fit = (g) => words.reduce((n, w) => n + (g.split('.').pop() === w ? 3 : g.includes(w) ? 1 : 0), 0);
    const near = groups.filter(g => fit(g) && !/^(?:com\.android\.tools|androidx\.compose|android\.arch)/.test(g)).sort((a, b) => fit(b) - fit(a) || a.length - b.length).slice(0, 8);
    const found = await Promise.all(near.map(async (group) => {
        const xml = await once(`${GOOGLE}${group.replace(/\./g, '/')}/group-index.xml`);
        return [...xml.matchAll(/<([\w.-]+)\s+versions="([^"]+)"/g)].map(([, artifact, list]) => ({ name: `${group}:${artifact}`, version: newest(list.split(',')) }));
    }));
    return found.flat();
}
/** It looks for one piece of text, so "joda time" is asked as "joda-time", "joda" and "time". */
async function inCentral(words) {
    const asked = [...new Set([words.join('-'), ...words])].slice(0, 4);
    const answers = await Promise.all(asked.map(w => once(`https://central.sonatype.com/solrsearch/select?q=${encodeURIComponent(w)}&rows=30&wt=json`)));
    return answers.flatMap(a => (JSON.parse(a || '{}').response || {}).docs || []).filter(d => COORD.test(`${d.g}:${d.a}`) && !/^org\.(?:webjars|mvnpm)/.test(d.g)).map(d => ({ name: `${d.g}:${d.a}`, version: d.latestVersion || '' }));
}
/** Takes "implementation 'a:b:1.0'" too, as web pages show it. */
const nameIn = (text) => { const m = /[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+(?::[A-Za-z0-9_.+-]+)?/.exec(text); return m ? m[0] : ''; };

/** { items: [{ name, version, device }], offline } for the words the user types; the best matches first. */
async function search(text) {
    const exact = nameIn(text);
    if (exact) {
        const [group, artifact, version] = exact.split(':');
        const { latest } = await versions(`${group}:${artifact}`);
        return { items: latest || version ? [{ name: `${group}:${artifact}`, version: version || latest, device: needsDevice(exact) }] : [] };
    }
    const words = text.toLowerCase().split(/[^a-z0-9.-]+/).filter(w => w.length > 1);
    if (!words.length) return { items: [] };
    const answers = await Promise.allSettled([inGoogle(words), inCentral(words)]);
    if (answers.every(a => a.status === 'rejected')) throw answers[0].reason;
    const score = ({ name }) => {
        const [group, artifact] = name.toLowerCase().split(':');
        return 6 - 8 * words.filter(w => !name.toLowerCase().includes(w)).length + words.reduce((n, w) => n + (artifact === w ? 8 : artifact.startsWith(w) ? 5 : artifact.includes(w) ? 3 : 0) + (group.split('.').pop() === w ? 4 : group.includes(w) ? 1 : 0), 0)
            + (tested.has(name) ? 6 : 0) + (/^androidx\./.test(group) ? 1 : 0) - (/-(?:ktx|testing|lint|bom|samples?)$|compose|kotlin|multiplatform|-(?:ios|js|web|linux|macos|watchos|tvos|mingw|wasm|jvm|desktop)/.test(artifact) ? 4 : 0);
    };
    const all = new Map(answers.flatMap(a => (a.status === 'fulfilled' ? a.value : [])).filter(i => i.version).map(i => [i.name, i]));
    return { items: [...all.values()].map(i => ({ ...i, device: needsDevice(i.name), n: score(i) })).filter(i => i.n > 0).sort((a, b) => b.n - a.n || a.name.length - b.name.length).slice(0, 40).map(({ n, ...i }) => i) };
}

/* ---------- the project ---------- */
/** What the project asks for itself: { file, dependencies, annotationProcessors }. */
function declared(project) {
    if (project.kind === 'gradle') {
        const g = readGradle(project.rootDir);
        const of = (test) => (g ? g.entries.filter(e => test(e.conf)).map(e => e.coord) : []);
        return { file: g ? path.relative(project.rootDir, g.file).split(path.sep).join('/') : '', dependencies: of(c => c !== 'annotationProcessor'), annotationProcessors: of(c => c === 'annotationProcessor') };
    }
    return { file: 'android-project.json', dependencies: project.dependencies, annotationProcessors: project.annotationProcessors };
}

/** Names without a version get the tested or the newest one. Unknown libraries are refused before anything is written. */
async function complete(coord) {
    const name = String(coord || '').trim();
    if (!COORD.test(name)) throw new LibraryError(`"${name}" is not a library name. Write group:artifact:version. / Kütüphane adı grup:ad:sürüm biçiminde olmalı.`);
    if (name.split(':').length === 2 && tested.has(name)) return tested.get(name);
    const known = [...tested.values(), ...CATALOG.flatMap(c => [...c.libs, ...c.processors])].includes(name);
    if (known) return name;
    const found = await versions(ga(name));
    const version = name.split(':')[2] || found.latest;
    if (!found.latest && !(await exists(name))) throw new LibraryError(`${name} was not found in Google Maven, Maven Central or JitPack. / Bu kütüphane bulunamadı.`);
    // JitPack builds branches and commits that are not in its list.
    if (found.versions.length && !found.versions.includes(version) && !(await exists(`${ga(name)}:${version}`))) throw new LibraryError(`${ga(name)} has no version ${version}. The newest is ${found.latest}. / Bu sürüm yok, en yenisi ${found.latest}.`);
    return `${ga(name)}:${version}`;
}
async function exists(name) {
    const [group, artifact, version] = name.split(':');
    if (!version) return false;
    for (const repo of repositories(group)) if (await get(`${repo}${group.replace(/\./g, '/')}/${artifact}/${version}/${artifact}-${version}.pom`)) return true;
    return false;
}

/** add and processors: names with or without a version; remove: names. Returns { file, before, text }; the caller writes it. */
async function change(project, { add = [], processors = [], remove = [] }) {
    const libs = await Promise.all(add.map(complete));
    const tools = await Promise.all(processors.map(complete));
    // The code generator of a library has to have its version.
    for (const [i, c] of tools.entries()) {
        const same = libs.find(l => l.split(':')[0] === c.split(':')[0]);
        if (same) tools[i] = `${ga(c)}:${same.split(':')[2]}`;
    }
    const gone = remove.map(ga);
    // Without its library a code generator has nothing to do.
    const now = declared(project);
    const groupOf = (c) => c.split(':')[0];
    const left = [...now.dependencies.filter(c => !gone.includes(ga(c))), ...libs].map(groupOf);
    gone.push(...now.annotationProcessors.map(ga).filter(c => gone.some(g => groupOf(g) === groupOf(c)) && !left.includes(groupOf(c))));
    if (project.kind === 'gradle') {
        const g = readGradle(project.rootDir);
        if (!g) throw new LibraryError('This project has no app/build.gradle file. / Projede app/build.gradle dosyası yok.');
        return { file: g.file, before: g.text, text: editGradle(g, { add: [...libs.map(coord => ({ coord, conf: 'implementation' })), ...tools.map(coord => ({ coord, conf: 'annotationProcessor' }))], remove: gone }) };
    }
    const file = path.join(project.rootDir, 'android-project.json');
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    let meta;
    try { meta = before.trim() ? JSON.parse(before) : {}; } catch (e) { throw new LibraryError(`android-project.json has a mistake: ${e.message}`); }
    for (const [key, fresh] of [['dependencies', libs], ['annotationProcessors', tools]]) {
        const old = (Array.isArray(meta[key]) ? meta[key] : []).filter(c => typeof c === 'string');
        const list = old.filter(c => !gone.includes(ga(c))).map(c => fresh.find(n => ga(n) === ga(c)) || c);
        list.push(...fresh.filter(n => !list.some(c => ga(c) === ga(n))));
        if (list.length) meta[key] = list; else delete meta[key];
    }
    const indent = (/^([ \t]+)"/m.exec(before) || [0, '  '])[1];
    const text = JSON.stringify(meta, null, indent) + (/\n$/.test(before) || !before ? '\n' : '');
    return { file, before, text: before.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text };
}

module.exports = { CATALOG, GROUPS, search, versions, declared, change };
