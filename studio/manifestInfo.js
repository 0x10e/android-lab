'use strict';
/* What the virtual phone has to know from AndroidManifest.xml: permissions, services, receivers, start modes and network rules. */
const fs = require('fs');
const path = require('path');
const { parse, fullName, mergeManifests } = require(path.join(require('./libDir'), 'manifest'));

const at = (node, name) => node.attrs['android:' + name];
const kids = (node, tag) => node.children.filter(c => c.tag === tag);

const filters = (node) => kids(node, 'intent-filter').map(f => ({
    actions: kids(f, 'action').map(a => at(a, 'name')).filter(Boolean),
    categories: kids(f, 'category').map(a => at(a, 'name')).filter(Boolean),
    schemes: kids(f, 'data').map(a => at(a, 'scheme')).filter(Boolean),
    priority: Number(at(f, 'priority')) || 0
}));

/** Rules of res/xml/network_security_config.xml: { base, hosts } where base is undefined when the file does not say. */
function networkRules(text) {
    const rules = { base: undefined, hosts: [] };
    const root = parse(text, 'network-security-config');
    if (!root) return rules;
    const plain = (n) => n.attrs.cleartextTrafficPermitted;
    for (const b of kids(root, 'base-config')) if (plain(b)) rules.base = plain(b) === 'true';
    const visit = (domain, inherited) => {
        const open = plain(domain) ? plain(domain) === 'true' : inherited;
        if (open) for (const m of text.slice(domain.start, domain.end).matchAll(/<domain\b[^>]*>\s*([^<\s]+)\s*<\/domain>/g)) rules.hosts.push(m[1]);
        for (const d of kids(domain, 'domain-config')) visit(d, open);
    };
    for (const d of kids(root, 'domain-config')) visit(d, rules.base);
    return rules;
}

/** Fields of the session spec. resolve(ref) gives the text of "@string/x". libraries: [{ text, pkg }], their manifests. */
function manifestInfo(project, resolve = (v) => v, libraries = [], launcher = project.launcherActivity) {
    const text = fs.readFileSync(project.manifestPath, 'utf8');
    const root = parse(libraries.length ? mergeManifests(text, project.packageName, libraries) : text);
    if (!root) return {};
    const pkg = root.attrs.package || project.packageName;
    const app = kids(root, 'application')[0] || { attrs: {}, children: [] };
    const component = (n) => ({
        name: fullName(at(n, 'name'), pkg), enabled: at(n, 'enabled') !== 'false', foreground: at(n, 'foregroundServiceType') || '', filters: filters(n)
    });
    const named = (tag) => kids(app, tag).filter(n => at(n, 'name'));
    const rulesFile = /^@xml\/(.+)$/.exec(at(app, 'networkSecurityConfig') || '');
    let rules = { base: undefined, hosts: [] };
    if (rulesFile) { try { rules = networkRules(fs.readFileSync(path.join(project.resDir, 'xml', rulesFile[1] + '.xml'), 'utf8')); } catch (_) { /* aapt2 reports it */ } }
    // From Android 7 on the file replaces the attribute.
    const own = rulesFile ? undefined : at(app, 'usesCleartextTraffic');
    return {
        permissions: root.children.filter(n => /^uses-permission(-sdk-23)?$/.test(n.tag)).map(n => at(n, 'name')).filter(Boolean),
        targetSdk: project.targetSdk,
        versionCode: Number(at(root, 'versionCode')) || 1,
        versionName: resolve(at(root, 'versionName') || '1.0'),
        application: at(app, 'name') ? fullName(at(app, 'name'), pkg) : '',
        cleartext: rules.base !== undefined ? rules.base : own !== undefined ? own === 'true' : project.targetSdk < 28,
        cleartextHosts: rules.hosts,
        services: named('service').map(component),
        receivers: named('receiver').map(component),
        providers: named('provider').filter(n => at(n, 'enabled') !== 'false').map(n => ({ name: fullName(at(n, 'name'), pkg), authorities: (at(n, 'authorities') || '').replace(/\$\{applicationId\}/g, project.packageName) })),
        theme: (at(named('activity').find(n => fullName(at(n, 'name'), pkg) === launcher) || app, 'theme') || at(app, 'theme') || '').replace(/^@style\//, ''),
        activities: Object.fromEntries(named('activity').map(n => [fullName(at(n, 'name'), pkg), {
            launchMode: at(n, 'launchMode') || '',
            parent: at(n, 'parentActivityName') ? fullName(at(n, 'parentActivityName'), pkg) : ''
        }]))
    };
}

module.exports = { manifestInfo, networkRules };
