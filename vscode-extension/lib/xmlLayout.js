const SUPPORTED_WIDGETS = new Set([
    'EditText', 'TextView', 'Button', 'Switch', 'CheckBox',
    'RadioButton', 'RadioGroup', 'ListView', 'Spinner',
    'ProgressBar', 'SeekBar', 'ImageView'
]);

function xmlUnescape(str) {
    return String(str || '')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\\n/g, '\n');
}

function xmlEscape(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function parseStringsXml(xmlText) {
    const map = {};
    if (!xmlText) return map;
    const re = /<string\s+[^>]*name\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
    let m;
    while ((m = re.exec(xmlText)) !== null) {
        map[m[1]] = xmlUnescape(m[2].trim());
    }
    return map;
}

function resolveStringRef(val, stringsMap) {
    if (!val) return '';
    const m = val.match(/^@string\/([A-Za-z0-9_]+)$/);
    if (m && stringsMap && Object.prototype.hasOwnProperty.call(stringsMap, m[1])) {
        return stringsMap[m[1]];
    }
    return val;
}

function extractAttr(attrBlock, attrName) {
    const re = new RegExp(`(?:android|app):${attrName}\\s*=\\s*"([^"]*)"`);
    const m = attrBlock.match(re);
    return m ? xmlUnescape(m[1]) : '';
}

function parseLayoutXml(xmlText, stringsMap = {}) {
    if (!xmlText || typeof xmlText !== 'string') return [];
    const cleaned = xmlText.replace(/<!--[\s\S]*?-->/g, '');
    const widgets = [];
    const tagRe = /<([A-Za-z0-9_.]+)\b([\s\S]*?)(\/?>)/g;
    let m;
    let autoCounter = 1;

    while ((m = tagRe.exec(cleaned)) !== null) {
        const rawTag = m[1];
        const attrBlock = m[2] || '';
        const shortTag = rawTag.includes('.') ? rawTag.split('.').pop() : rawTag;

        // Map Material / AppCompat widget variants to base Android widget types
        let type = shortTag;
        if (type === 'AppCompatButton' || type === 'MaterialButton') type = 'Button';
        else if (type === 'AppCompatEditText' || type === 'TextInputEditText') type = 'EditText';
        else if (type === 'AppCompatTextView' || type === 'MaterialTextView') type = 'TextView';
        else if (type === 'SwitchCompat' || type === 'MaterialSwitch') type = 'Switch';
        else if (type === 'AppCompatCheckBox' || type === 'MaterialCheckBox') type = 'CheckBox';
        else if (type === 'AppCompatRadioButton') type = 'RadioButton';
        else if (type === 'AppCompatImageView') type = 'ImageView';
        else if (type === 'AppCompatSpinner') type = 'Spinner';

        if (!SUPPORTED_WIDGETS.has(type)) continue;

        const rawId = extractAttr(attrBlock, 'id');
        const idMatch = rawId.match(/@\+?id\/([A-Za-z_][A-Za-z0-9_]*)/);
        const id = idMatch ? idMatch[1] : `${type.charAt(0).toLowerCase() + type.slice(1)}_${autoCounter++}`;

        const text = resolveStringRef(extractAttr(attrBlock, 'text'), stringsMap);
        const hint = resolveStringRef(extractAttr(attrBlock, 'hint'), stringsMap);
        const onClick = extractAttr(attrBlock, 'onClick');
        const checked = extractAttr(attrBlock, 'checked') === 'true';
        const enabledStr = extractAttr(attrBlock, 'enabled');
        const enabled = enabledStr === '' ? true : enabledStr !== 'false';
        const visStr = extractAttr(attrBlock, 'visibility');
        const visibility = visStr === 'gone' ? 8 : (visStr === 'invisible' ? 4 : 0);
        const maxStr = extractAttr(attrBlock, 'max');
        const progStr = extractAttr(attrBlock, 'progress');

        widgets.push({
            id,
            type,
            text,
            hint,
            checked,
            onClick,
            visibility,
            enabled,
            progress: progStr ? (parseInt(progStr, 10) || 0) : 0,
            max: maxStr ? (parseInt(maxStr, 10) || 100) : 100
        });
    }
    return widgets;
}

function buildWidgetXmlBlock(w, indent = '    ') {
    const lines = [`${indent}<${w.type}`];
    lines.push(`${indent}    android:id="@+id/${w.id}"`);
    lines.push(`${indent}    android:layout_width="match_parent"`);
    if (w.type === 'ListView') {
        lines.push(`${indent}    android:layout_height="220dp"`);
    } else if (w.type === 'ImageView') {
        lines.push(`${indent}    android:layout_height="120dp"`);
        lines.push(`${indent}    android:contentDescription="${xmlEscape(w.text || w.id)}"`);
    } else {
        lines.push(`${indent}    android:layout_height="wrap_content"`);
    }
    if (w.type === 'ProgressBar') {
        lines.push(`${indent}    style="?android:attr/progressBarStyleHorizontal"`);
        lines.push(`${indent}    android:max="${w.max || 100}"`);
        lines.push(`${indent}    android:progress="${w.progress || 0}"`);
    }
    if (w.type === 'EditText' && w.hint) {
        lines.push(`${indent}    android:hint="${xmlEscape(w.hint)}"`);
    }
    if (w.text && w.type !== 'ListView' && w.type !== 'ProgressBar' && w.type !== 'SeekBar' && w.type !== 'ImageView') {
        lines.push(`${indent}    android:text="${xmlEscape(w.text)}"`);
    }
    if ((w.type === 'Switch' || w.type === 'CheckBox' || w.type === 'RadioButton') && w.checked) {
        lines.push(`${indent}    android:checked="true"`);
    }
    if (w.type === 'Button' && w.onClick) {
        lines.push(`${indent}    android:onClick="${xmlEscape(w.onClick)}"`);
    }
    lines.push(`${indent}    android:layout_marginBottom="12dp" />`);
    return lines.join('\n');
}

function generateLayoutXml(widgets) {
    const lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"',
        '    android:layout_width="match_parent"',
        '    android:layout_height="match_parent">',
        '',
        '    <LinearLayout',
        '        android:layout_width="match_parent"',
        '        android:layout_height="wrap_content"',
        '        android:orientation="vertical"',
        '        android:padding="20dp">',
        ''
    ];
    for (const w of widgets || []) {
        lines.push(buildWidgetXmlBlock(w, '        '), '');
    }
    lines.push('    </LinearLayout>', '</ScrollView>', '');
    return lines.join('\n');
}

function appendWidgetToXml(xmlText, widget) {
    const block = '\n' + buildWidgetXmlBlock(widget, '        ') + '\n';
    const linearClose = xmlText.lastIndexOf('</LinearLayout>');
    if (linearClose !== -1) {
        return xmlText.slice(0, linearClose) + block + xmlText.slice(linearClose);
    }
    const lastClose = xmlText.lastIndexOf('</');
    if (lastClose !== -1) {
        return xmlText.slice(0, lastClose) + '\n' + buildWidgetXmlBlock(widget, '    ') + '\n' + xmlText.slice(lastClose);
    }
    return generateLayoutXml([widget]);
}

function removeWidgetFromXml(xmlText, widgetId) {
    const re = new RegExp(`[ \\t]*<[A-Za-z0-9_.]+\\b[^>]*android:id\\s*=\\s*"@\\+?id/${widgetId}"[^>]*\\/>\\s*`, 'g');
    return xmlText.replace(re, '\n');
}

module.exports = {
    SUPPORTED_WIDGETS,
    parseStringsXml,
    parseLayoutXml,
    generateLayoutXml,
    appendWidgetToXml,
    removeWidgetFromXml
};
