/* Themes and styles: what a view gets from the project and from the library of the theme. */
const test = require('node:test');
const assert = require('node:assert');
const Theme = require('../../public/studio/theme.js');
const { buildResources } = require('../resources');

const hex = (v) => (/^#/.test(v) ? v : '');
const styles = {
    'Theme.App': { parent: 'Theme.Material3.DayNight', items: { colorPrimary: '#112233', materialButtonStyle: '@style/Round' } },
    'Theme.App.Dark': { parent: '', items: {} },
    Round: { parent: 'Widget.Material3.Button', items: { cornerRadius: '4dp', 'android:textSize': '20sp' } },
    'Round.Red': { parent: '', items: { backgroundTint: '#FF0000', 'android:textSize': '24sp' } },
    Loop: { parent: 'Loop', items: { 'android:padding': '1dp' } }
};

test('a style and its parents fill in what the layout does not say', () => {
    const a = Theme.styled('TextView', { style: '@style/Round.Red', 'android:textSize': '30sp' }, styles, '');
    assert.strictEqual(a['android:textSize'], '30sp');
    assert.strictEqual(a['app:backgroundTint'], '#FF0000');
    assert.strictEqual(a['app:cornerRadius'], '4dp');
    assert.match(a['lab:look'], /Widget\.Material3\.Button/);
    assert.strictEqual(Theme.styled('View', { style: '@style/Loop' }, styles, '')['android:padding'], '1dp');
});

test('the theme gives every button its style, an own style of the button wins', () => {
    assert.strictEqual(Theme.styled('Button', {}, styles, 'Theme.App')['app:cornerRadius'], '4dp');
    assert.strictEqual(Theme.styled('Button', {}, styles, 'Theme.App.Dark')['android:textSize'], '20sp');
    assert.strictEqual(Theme.styled('Button', { style: '@style/Loop' }, styles, 'Theme.App')['app:cornerRadius'], undefined);
    const plain = { 'android:text': 'x' };
    assert.strictEqual(Theme.styled('TextView', plain, styles, 'Theme.App'), plain);
});

test('colours of the theme families', () => {
    const m3 = Theme.build([styles['Theme.App']], false, hex);
    assert.deepStrictEqual([m3.kind, m3.primary, m3.accent, m3.colors.colorPrimaryContainer, m3.filled], ['m3', '#112233', '#625B71', '#EADDFF', true]);
    const mc = Theme.build([{ parent: 'Theme.MaterialComponents.DayNight.DarkActionBar', items: { colorAccent: '#FF4081' } }], true, hex);
    assert.deepStrictEqual([mc.kind, mc.primary, mc.accent, mc.colors.colorSecondary], ['mc', '#BA86FC', '#FF4081', '#03DAC5']);
    const old = Theme.build([{ parent: '@android:style/Theme.Material.Light.NoActionBar', items: { 'android:colorPrimary': '#010203' } }], false, hex);
    assert.deepStrictEqual([old.kind, old.primary, old.actionBar, old.filled], ['plain', '#010203', false, false]);
});

test('text styles', () => {
    assert.strictEqual(Theme.text('?attr/textAppearanceHeadline6', {}).size, 20);
    assert.strictEqual(Theme.text('@style/TextAppearance.Material3.TitleLarge', {}).size, 22);
    assert.strictEqual(Theme.text('?android:attr/textAppearanceLarge', {}).size, 22);
    const own = Theme.text('@style/Big', { Big: { parent: 'TextAppearance.AppCompat.Medium', items: { 'android:textColor': '#123456' } } });
    assert.deepStrictEqual([own.size, own.items.textColor], [18, '#123456']);
    assert.strictEqual(Theme.text('@style/Unknown', {}), null);
});

test('layouts for the virtual phone carry their styles', () => {
    const files = [
        { path: 'res/values/styles.xml', text: '<resources><style name="AppTheme" parent="Theme.Material3.Light"/><style name="Title"><item name="android:textSize">30sp</item><item name="android:layout_width">match_parent</item></style></resources>' },
        { path: 'res/layout/main.xml', text: '<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent"><TextView style="@style/Title" android:layout_height="wrap_content" android:text="Hi"/></LinearLayout>' }
    ];
    const { spec } = buildResources(files, 'res/', 'com.example', '', [], 'AppTheme');
    const text = spec.layouts.main.tree.children[0].attrs;
    assert.deepStrictEqual([text['android:textSize'], text['android:layout_width'], text['android:text']], ['30sp', 'match_parent', 'Hi']);
    assert.strictEqual(spec.themeColors.colorPrimary, '#6750A4');
});
