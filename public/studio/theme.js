/*
 * What a theme of Android, AppCompat, MaterialComponents or Material 3 gives a screen before the project changes anything:
 * colours, text sizes and the family that decides how the widgets look. Values are those of the libraries.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.StudioTheme = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const pick = (s) => Object.fromEntries(s.trim().split(/\s+/).map(x => { const [k, v] = x.split('='); return ['color' + k, v]; }));
  const COLORS = {
    mc: {
      light: pick('Primary=#6200EE PrimaryDark=#3700B3 PrimaryVariant=#3700B3 OnPrimary=#FFFFFF Secondary=#03DAC5 SecondaryVariant=#018786 OnSecondary=#000000 Surface=#FFFFFF Background=#FFFFFF Error=#B00020 OnError=#FFFFFF'),
      dark: pick('Primary=#BA86FC PrimaryDark=#000000 PrimaryVariant=#3700B3 OnPrimary=#000000 Secondary=#03DAC5 SecondaryVariant=#03DAC5 OnSecondary=#000000 Surface=#121212 Background=#121212 Error=#CF6679 OnError=#000000')
    },
    m3: {
      light: pick('Primary=#6750A4 PrimaryDark=#6750A4 OnPrimary=#FFFFFF PrimaryContainer=#EADDFF OnPrimaryContainer=#21005D Secondary=#625B71 OnSecondary=#FFFFFF SecondaryContainer=#E8DEF8 OnSecondaryContainer=#1D192B Tertiary=#7D5260 OnTertiary=#FFFFFF TertiaryContainer=#FFD8E4 OnTertiaryContainer=#31111D Background=#FEF7FF OnBackground=#1D1B20 Surface=#FEF7FF OnSurface=#1D1B20 SurfaceVariant=#E7E0EC OnSurfaceVariant=#49454F SurfaceContainer=#F3EDF7 SurfaceContainerHigh=#ECE6F0 SurfaceContainerHighest=#E6E0E9 SurfaceContainerLow=#F7F2FA SurfaceContainerLowest=#FFFFFF Outline=#79747E OutlineVariant=#CAC4D0 Error=#B3261E OnError=#FFFFFF ErrorContainer=#F9DEDC OnErrorContainer=#410E0B'),
      dark: pick('Primary=#D0BCFF PrimaryDark=#141218 OnPrimary=#381E72 PrimaryContainer=#4F378B OnPrimaryContainer=#EADDFF Secondary=#CCC2DC OnSecondary=#332D41 SecondaryContainer=#4A4458 OnSecondaryContainer=#E8DEF8 Tertiary=#EFB8C8 OnTertiary=#492532 TertiaryContainer=#633B48 OnTertiaryContainer=#FFD8E4 Background=#141218 OnBackground=#E6E0E9 Surface=#141218 OnSurface=#E6E0E9 SurfaceVariant=#49454F OnSurfaceVariant=#CAC4D0 SurfaceContainer=#211F26 SurfaceContainerHigh=#2B2930 SurfaceContainerHighest=#36343B SurfaceContainerLow=#1D1B20 SurfaceContainerLowest=#0F0D13 Outline=#938F99 OutlineVariant=#49454F Error=#F2B8B5 OnError=#601410 ErrorContainer=#8C1D18 OnErrorContainer=#F9DEDC')
    }
  };

  /** Size, weight, colour (1 or 2: main or second text colour) and capitals of the text styles, by the end of their name. */
  const TEXT = {};
  const add = (s) => { for (const x of s.trim().split(/\s+/)) { const [name, size, weight, color, caps] = x.split(':'); TEXT[name] = { size: Number(size), weight: weight || '', color: Number(color) || 0, caps: Boolean(caps) }; } };
  add('Large:22::1 Medium:18::2 Small:14::2 LargeTitle:22::1 Headline:24::1 Title:20:500:1 Subhead:16::1 Body1:14::1 Body2:14:500:1 Caption:12::2 Button:14:500:1:caps Menu:16:500:1 ListItem:16::1 ListItemSmall:16::1 Display1:34::2 Display2:45::2 Display3:56::2 Display4:112:300:2');
  add('Headline1:96:300:1 Headline2:60:300:1 Headline3:48::1 Headline4:34::1 Headline5:24::1 Headline6:20:500:1 Subtitle1:16::1 Subtitle2:14:500:1 Overline:10::1:caps');
  add('DisplayLarge:57::1 DisplayMedium:45::1 DisplaySmall:36::1 HeadlineLarge:32::1 HeadlineMedium:28::1 HeadlineSmall:24::1 TitleLarge:22::1 TitleMedium:16:500:1 TitleSmall:14:500:1 BodyLarge:16::1 BodyMedium:14::2 BodySmall:12::2 LabelLarge:14:500:1 LabelMedium:12:500:1 LabelSmall:11:500:1');

  /** The text style behind ?attr/textAppearance…, @style/TextAppearance.… or an own style of the project. */
  function text(ref, styles, depth = 0) {
    const name = String(ref || '').replace(/^[@?](\+?[\w.]+:)?((style|attr)\/)?/, '').replace(/^android:/, '');
    const own = styles[name];
    if (own && depth < 6) {
      const it = Object.fromEntries(Object.entries(own.items).map(([k, v]) => [k.replace('android:', ''), v]));
      return { ...text(own.parent || (name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : ''), styles, depth + 1), ...(it.textColor ? { color: 0 } : {}), items: { ...(text(own.parent, styles, depth + 1) || {}).items, ...it } };
    }
    const m3 = /Material3/.test(name);
    const key = name.replace(/^textAppearance/, '').replace(/^.*TextAppearance\./, '').replace(/^(AppCompat|Material3|MaterialComponents|Material|Material2|DeviceDefault|Widget)\.?/, '').replace(/\.Inverse$/, '');
    const t = TEXT[key];
    // Body1 and Body2 are other sizes in MaterialComponents than in AppCompat.
    if (t && !m3 && /^(textAppearance|TextAppearance\.MaterialComponents\.)Body[12]$/.test(name)) return key === 'Body1' ? { size: 16, color: 1 } : { size: 14, color: 1 };
    return t ? { ...t } : null;
  }

  /** chain: the styles of the project from the base to the used one; color: what the project writes -> CSS. */
  function build(chain, dark, color) {
    const parents = chain.map(c => c.parent).join(' ');
    const kind = /Material3/.test(parents) ? 'm3' : /MaterialComponents/.test(parents) ? (/Bridge/.test(parents) ? 'bridge' : 'mc') : /AppCompat/.test(parents) ? 'compat' : 'plain';
    // A theme that is only light or only dark does not follow the dark mode of the phone.
    const base = COLORS[kind] && COLORS[kind][dark ? 'dark' : 'light'];
    const t = { kind, material3: kind === 'm3', actionBar: !/NoActionBar/.test(parents), dark, own: {}, colors: { colorPrimary: '#212121', colorPrimaryDark: '#000000', ...base } };
    for (const s of chain) for (const [k, v] of Object.entries(s.items)) {
      const key = k.replace('android:', '');
      if (key === 'windowActionBar' && v === 'false' || key === 'windowNoTitle' && v === 'true') t.actionBar = false;
      if (!/^(color|statusBarColor|textColor)/.test(key)) continue;
      const c = color(v, t);
      if (c) t.colors[key] = t.own[key] = c;
    }
    const c = t.colors;
    t.primary = c.colorPrimary;
    t.onPrimary = c.colorOnPrimary || '#ffffff';
    // The status bar.
    t.primaryDark = t.own.statusBarColor || t.own.colorPrimaryDark || t.own.colorPrimaryVariant || (kind === 'm3' && !dark ? t.primary : kind === 'mc' && /DarkActionBar/.test(parents) ? '#000000' : kind === 'compat' && /Light/.test(parents) && !/DarkActionBar/.test(parents) ? '#757575' : c.colorPrimaryDark);
    // Controls such as check boxes follow the accent; in the Material libraries that is the second colour.
    t.accent = c.colorAccent || (base ? c.colorSecondary : t.own.colorSecondary) || '#009688';
    c.colorAccent = t.accent;
    if (!c.colorSecondary) c.colorSecondary = kind === 'bridge' || kind === 'plain' ? '#03DAC5' : t.accent;
    t.filled = kind === 'mc' || kind === 'm3';
    // The title bar: dark letters unless the theme asks for a dark bar.
    const light = /\.Light|DayNight/.test(parents) && !/DarkActionBar/.test(parents) && !dark;
    t.bar = kind === 'm3' || kind === 'mc' && dark ? { background: kind === 'm3' ? 'var(--an-high)' : 'var(--an-surface)', color: 'var(--an-text)' } : { background: t.primary, color: light ? 'var(--an-text)' : '#fff' };
    return t;
  }

  /** Puts the theme on the element around a screen; android.css reads the classes and variables. */
  function apply(el, t) {
    for (const c of [...el.classList]) if (c.startsWith('th-')) el.classList.remove(c);
    el.classList.add('th-' + t.kind);
    if (t.filled) el.classList.add('th-lib');
    const vars = {
      '--accent-a': t.accent, '--main-a': t.primary, '--on-main': t.onPrimary, '--second-a': t.colors.colorSecondary, '--on-second': t.colors.colorOnSecondary || '#000',
      '--an-bg': t.colors.colorBackground && t.filled || t.own.colorBackground ? t.colors.colorBackground : '', '--an-surface': t.filled || t.own.colorSurface ? t.colors.colorSurface : '',
      '--an-text': t.own.textColorPrimary || t.colors.colorOnSurface, '--an-text2': t.own.textColorSecondary || t.colors.colorOnSurfaceVariant,
      '--box-a': t.colors.colorPrimaryContainer, '--on-box': t.colors.colorOnPrimaryContainer, '--sec-box': t.colors.colorSecondaryContainer, '--on-sec-box': t.colors.colorOnSecondaryContainer,
      '--an-out': t.colors.colorOutline, '--an-out2': t.colors.colorOutlineVariant, '--an-high': t.colors.colorSurfaceContainer
    };
    if (t.kind === 'mc' && !t.own.colorOnSurface && !t.own.textColorPrimary) vars['--an-text'] = '';
    for (const [k, v] of Object.entries(vars)) if (v) el.style.setProperty(k, v); else el.style.removeProperty(k);
  }

  /** The attribute of a theme that names the style of a widget. */
  const DEFAULTS = {
    Button: 'buttonStyle', MaterialButton: 'materialButtonStyle', TextView: 'textViewStyle', EditText: 'editTextStyle', CheckBox: 'checkboxStyle', RadioButton: 'radioButtonStyle', Switch: 'switchStyle', ImageButton: 'imageButtonStyle',
    Spinner: 'spinnerStyle', SeekBar: 'seekBarStyle', ProgressBar: 'progressBarStyle', RatingBar: 'ratingBarStyle', ListView: 'listViewStyle', Toolbar: 'toolbarStyle', MaterialToolbar: 'toolbarStyle', CardView: 'cardViewStyle', MaterialCardView: 'materialCardViewStyle',
    TextInputLayout: 'textInputStyle', TabLayout: 'tabStyle', Chip: 'chipStyle', FloatingActionButton: 'floatingActionButtonStyle', BottomNavigationView: 'bottomNavigationStyle', NavigationView: 'navigationViewStyle', AppBarLayout: 'appBarLayoutStyle'
  };
  const bare = (ref) => String(ref || '').replace(/^@?(\*?android:)?(style\/)?/, '');
  /** A style with everything it inherits inside the project: { names, items }. */
  function flat(name, styles) {
    const names = [];
    const items = {};
    let cur = bare(name);
    while (cur && !names.includes(cur)) {
      names.push(cur);
      const st = styles[cur];
      if (!st) break;
      for (const [k, v] of Object.entries(st.items)) if (!(k in items)) items[k] = v;
      cur = bare(st.parent) || (cur.includes('.') ? cur.slice(0, cur.lastIndexOf('.')) : '');
    }
    return { names, items };
  }
  /** The attributes of a view with those of its style and of the theme; what the layout says itself wins. */
  function styled(tag, attrs, styles, theme) {
    const t = theme ? flat(theme, styles) : { names: [], items: {} };
    const own = /^\?/.test(attrs.style || '') ? attrs.style.replace(/^\?(\w+:)?(attr\/)?/, '') : '';
    const from = (key) => t.items[key] || t.items['android:' + key];
    let key = DEFAULTS[tag.split('.').pop()];
    if (key === 'buttonStyle' && /Material3|MaterialComponents(?!.*Bridge)/.test(t.names.join(' '))) key = 'materialButtonStyle';
    const refs = [attrs.style && !own ? attrs.style : own && from(own), !attrs.style && key && from(key)].filter(Boolean);
    if (!refs.length) return attrs;
    const out = { ...attrs };
    for (const ref of refs) {
      const s = flat(ref, styles);
      if (s.names.length > 1 || !attrs.style) out['lab:look'] = s.names.join(' ');
      for (const [k, v] of Object.entries(s.items)) {
        const name = k.includes(':') ? k : 'app:' + k;
        if (!(name in out)) out[name] = v;
      }
    }
    return out;
  }
  /** The same for a whole layout: { tag, attrs, children }. */
  function styleTree(node, styles, theme) {
    return { ...node, attrs: styled(node.tag, node.attrs, styles, theme), children: node.children.map(c => styleTree(c, styles, theme)) };
  }
  /** Colours the libraries give a theme of the project, for the Java side. */
  function libraryColors(theme, styles) {
    const names = theme ? flat(theme, styles).names.join(' ') : '';
    const c = /Material3/.test(names) ? { ...COLORS.m3.light, actionBarSize: '64dp' } : /MaterialComponents/.test(names) && !/Bridge/.test(names) ? { ...COLORS.mc.light, colorOnSurface: '#000000', colorOnBackground: '#000000' } : {};
    if (c.colorSecondary) c.colorAccent = c.colorSecondary;
    return c;
  }

  return { build, apply, text, styled, styleTree, libraryColors };
});
