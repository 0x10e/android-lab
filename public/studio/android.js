/* Android layout knowledge: palette, attributes, XML completion and lint checks. */
(function () {
  'use strict';
  const X = window.StudioXml;
  const CL = 'androidx.constraintlayout.widget.ConstraintLayout';
  const CARD = 'androidx.cardview.widget.CardView';
  const RV = 'androidx.recyclerview.widget.RecyclerView';
  const short = (tag) => tag.split('.').pop();

  /* ---------- palette ---------- */
  const W = 'wrap_content';
  const M = 'match_parent';
  const P = (tag, cat, id, w, h, attrs = {}, extra = {}) => ({ tag, cat, id, w, h, attrs, label: short(tag), ...extra });
  const PALETTE = [
    P('TextView', 'text', 'textView', W, W, { 'android:text': 'TextView' }, { common: 1 }),
    P('EditText', 'text', 'editText', M, W, { 'android:hint': 'Metin gir', 'android:inputType': 'text' }, { common: 1 }),
    P('EditText', 'text', 'editTextNumber', M, W, { 'android:hint': 'Sayı gir', 'android:inputType': 'number' }, { label: 'Number' }),
    P('EditText', 'text', 'editTextPassword', M, W, { 'android:hint': 'Şifre', 'android:inputType': 'textPassword' }, { label: 'Password' }),
    P('EditText', 'text', 'editTextEmail', M, W, { 'android:hint': 'E-posta', 'android:inputType': 'textEmailAddress' }, { label: 'E-mail' }),
    P('EditText', 'text', 'editTextMulti', M, W, { 'android:hint': 'Açıklama', 'android:inputType': 'textMultiLine', 'android:minLines': '3', 'android:gravity': 'top|start' }, { label: 'Multiline Text' }),
    P('AutoCompleteTextView', 'text', 'autoCompleteTextView', M, W, { 'android:hint': 'Ara' }),
    P('Button', 'buttons', 'button', W, W, { 'android:text': 'Button' }, { common: 1 }),
    P('ImageButton', 'buttons', 'imageButton', W, W, { 'android:src': '@drawable/ic_launcher', 'android:contentDescription': 'Resim düğmesi' }),
    P('CheckBox', 'buttons', 'checkBox', W, W, { 'android:text': 'CheckBox' }, { common: 1 }),
    P('RadioGroup', 'buttons', 'radioGroup', W, W, {}, { container: 1, children: ['RadioButton', 'RadioButton'] }),
    P('RadioButton', 'buttons', 'radioButton', W, W, { 'android:text': 'RadioButton' }),
    P('ToggleButton', 'buttons', 'toggleButton', W, W, { 'android:textOff': 'Kapalı', 'android:textOn': 'Açık' }),
    P('Switch', 'buttons', 'switch', W, W, { 'android:text': 'Switch' }, { common: 1 }),
    P('ImageView', 'widgets', 'imageView', '120dp', '120dp', { 'android:src': '@drawable/ic_launcher', 'android:contentDescription': 'Resim' }, { common: 1 }),
    P('ProgressBar', 'widgets', 'progressBar', W, W, {}),
    P('ProgressBar', 'widgets', 'progressBar', M, W, { style: '?android:attr/progressBarStyleHorizontal', 'android:max': '100', 'android:progress': '40' }, { label: 'ProgressBar (Horizontal)' }),
    P('SeekBar', 'widgets', 'seekBar', M, W, { 'android:max': '100', 'android:progress': '30' }),
    P('RatingBar', 'widgets', 'ratingBar', W, W, { 'android:numStars': '5', 'android:rating': '3' }),
    P('Spinner', 'widgets', 'spinner', M, W, {}),
    P('ListView', 'widgets', 'listView', M, '200dp', {}, { common: 1 }),
    P('GridView', 'widgets', 'gridView', M, '200dp', { 'android:numColumns': '3' }),
    P('DatePicker', 'widgets', 'datePicker', W, W, {}),
    P('TimePicker', 'widgets', 'timePicker', W, W, {}),
    P('Chronometer', 'widgets', 'chronometer', W, W, {}),
    P('WebView', 'widgets', 'webView', M, '200dp', {}),
    P('View', 'widgets', 'view', M, '1dp', { 'android:background': '#33000000' }, { label: 'View (Divider)' }),
    P('Space', 'widgets', 'space', M, '16dp', {}),
    P('LinearLayout', 'layouts', 'linearLayout', M, W, { 'android:orientation': 'horizontal' }, { container: 1, label: 'LinearLayout (Horizontal)' }),
    P('LinearLayout', 'layouts', 'linearLayout', M, W, { 'android:orientation': 'vertical' }, { container: 1, label: 'LinearLayout (Vertical)', common: 1 }),
    P('FrameLayout', 'layouts', 'frameLayout', M, '120dp', {}, { container: 1 }),
    P('RelativeLayout', 'layouts', 'relativeLayout', M, '200dp', {}, { container: 1 }),
    P('TableLayout', 'layouts', 'tableLayout', M, W, { 'android:stretchColumns': '*' }, { container: 1, children: ['TableRow', 'TableRow'] }),
    P('TableRow', 'layouts', 'tableRow', M, W, {}, { container: 1 }),
    P('GridLayout', 'layouts', 'gridLayout', M, W, { 'android:columnCount': '2' }, { container: 1 }),
    P('ScrollView', 'containers', 'scrollView', M, M, {}, { container: 1, children: ['LinearLayout'] }),
    P('HorizontalScrollView', 'containers', 'horizontalScrollView', M, W, {}, { container: 1, children: ['LinearLayout'] }),
    P(CL, 'layouts', 'constraintLayout', M, '200dp', {}, { container: 1 }),
    P(CARD, 'containers', 'cardView', M, W, { 'app:cardCornerRadius': '12dp', 'app:cardElevation': '4dp' }, { container: 1 }),
    P(RV, 'containers', 'recyclerView', M, '200dp', {}, {}),
    P('androidx.fragment.app.FragmentContainerView', 'containers', 'fragmentContainer', M, '200dp', {}),
    P('androidx.viewpager2.widget.ViewPager2', 'containers', 'viewPager', M, '200dp', {}),
    P('com.google.android.material.bottomnavigation.BottomNavigationView', 'navigation', 'bottomNavigation', M, W, {}),
    P('com.google.android.material.tabs.TabLayout', 'navigation', 'tabLayout', M, W, {}),
    P('com.google.android.material.appbar.MaterialToolbar', 'navigation', 'toolbar', M, W, { 'app:title': 'Başlık' }),
    P('com.google.android.material.navigation.NavigationView', 'navigation', 'navigationView', W, M, { 'android:layout_gravity': 'start' }),
    P('androidx.drawerlayout.widget.DrawerLayout', 'navigation', 'drawerLayout', M, M, {}, { container: 1 }),
    P('androidx.coordinatorlayout.widget.CoordinatorLayout', 'layouts', 'coordinatorLayout', M, M, {}, { container: 1 }),
    P('androidx.swiperefreshlayout.widget.SwipeRefreshLayout', 'containers', 'swipeRefresh', M, '200dp', {}, { container: 1 }),
    P('com.google.android.material.chip.ChipGroup', 'buttons', 'chipGroup', M, W, {}, { container: 1, children: ['com.google.android.material.chip.Chip', 'com.google.android.material.chip.Chip'] }),
    P('com.google.android.material.chip.Chip', 'buttons', 'chip', W, W, { 'android:text': 'Chip', 'android:checkable': 'true' }),
    P('com.google.android.material.button.MaterialButton', 'buttons', 'materialButton', W, W, { 'android:text': 'Button' }, {}),
    P('com.google.android.material.floatingactionbutton.FloatingActionButton', 'buttons', 'fab', W, W, { 'android:contentDescription': 'Ekle', 'app:srcCompat': '@android:drawable/ic_input_add' }, {})
  ];
  const CATS = [
    ['common', 'Sık Kullanılan', 'Common'], ['text', 'Metin', 'Text'], ['buttons', 'Düğmeler', 'Buttons'],
    ['widgets', 'Araçlar', 'Widgets'], ['layouts', 'Yerleşimler', 'Layouts'], ['containers', 'Kapsayıcılar', 'Containers'], ['navigation', 'Gezinme', 'Navigation']
  ];
  const CONTAINERS = new Set(['LinearLayout', 'FrameLayout', 'RelativeLayout', 'TableLayout', 'TableRow', 'GridLayout', 'ScrollView', 'HorizontalScrollView', 'NestedScrollView', 'RadioGroup', 'ConstraintLayout', 'CardView', 'MaterialCardView', 'CoordinatorLayout', 'AppBarLayout', 'TextInputLayout', 'SwipeRefreshLayout', 'DrawerLayout', 'NavigationView', 'CollapsingToolbarLayout', 'Toolbar', 'MaterialToolbar', 'ChipGroup', 'TabLayout', 'ViewFlipper', 'ViewSwitcher', 'merge']);
  const SINGLE_CHILD = new Set(['ScrollView', 'HorizontalScrollView', 'NestedScrollView']);
  const TEXTY = ['TextView', 'EditText', 'Button', 'CheckBox', 'RadioButton', 'Switch', 'ToggleButton', 'AutoCompleteTextView', 'Chronometer', 'MaterialButton', 'TextInputEditText', 'SwitchCompat', 'CheckedTextView'];
  const CHECKY = ['CheckBox', 'RadioButton', 'Switch', 'ToggleButton', 'SwitchCompat'];
  const KNOWN = new Set([...PALETTE.map(p => p.tag), ...CONTAINERS, 'include', 'merge', 'requestFocus', 'fragment', 'ViewStub', 'TextClock', 'AnalogClock', 'CalendarView', 'NumberPicker', 'SearchView', 'VideoView', 'SurfaceView', 'TextureView', 'CheckedTextView', 'MultiAutoCompleteTextView', 'QuickContactBadge', 'Toolbar', 'ViewAnimator', 'ImageSwitcher', 'TextSwitcher', 'TabHost', 'TabWidget', 'ActionMenuView', 'ExpandableListView', 'StackView', 'AbsoluteLayout']);

  /* ---------- attributes ---------- */
  const G = ['top', 'bottom', 'left', 'right', 'start', 'end', 'center', 'center_horizontal', 'center_vertical', 'fill', 'fill_horizontal', 'fill_vertical'];
  const INPUT = ['none', 'text', 'textCapWords', 'textCapSentences', 'textAutoComplete', 'textMultiLine', 'textEmailAddress', 'textPassword', 'textVisiblePassword', 'textPersonName', 'textPostalAddress', 'textUri', 'number', 'numberDecimal', 'numberSigned', 'numberPassword', 'phone', 'datetime', 'date', 'time'];
  const A = {};
  const def = (names, type, o = {}) => names.split(' ').forEach(n => { A[n.includes(':') || n === 'style' ? n : 'android:' + n] = { type, ...o }; });
  def('id', 'id');
  def('layout_width layout_height', 'size', { values: [M, W, '0dp'] });
  def('layout_margin layout_marginTop layout_marginBottom layout_marginStart layout_marginEnd layout_marginLeft layout_marginRight layout_marginHorizontal layout_marginVertical', 'dim', { layout: 1 });
  def('padding paddingTop paddingBottom paddingStart paddingEnd paddingLeft paddingRight paddingHorizontal paddingVertical minWidth minHeight', 'dim');
  def('layout_gravity', 'flags', { values: G, parents: ['LinearLayout', 'FrameLayout', 'ScrollView', 'CardView', 'TableRow', 'RadioGroup', 'GridLayout', 'CoordinatorLayout', 'DrawerLayout', 'AppBarLayout'] });
  def('layout_weight', 'float', { parents: ['LinearLayout', 'TableRow', 'RadioGroup'] });
  def('gravity', 'flags', { values: G, for: [...TEXTY, 'LinearLayout', 'RelativeLayout', 'RadioGroup', 'TableLayout', 'TableRow'] });
  def('orientation', 'enum', { values: ['vertical', 'horizontal'], for: ['LinearLayout', 'RadioGroup', 'GridLayout'] });
  def('weightSum', 'float', { for: ['LinearLayout'] });
  def('background', 'drawable');
  def('backgroundTint foregroundTint', 'color');
  def('foreground', 'drawable');
  def('visibility', 'enum', { values: ['visible', 'invisible', 'gone'] });
  def('enabled clickable focusable longClickable', 'bool');
  def('alpha rotation rotationX rotationY scaleX scaleY', 'float');
  def('translationX translationY translationZ elevation', 'dim');
  def('onClick', 'method');
  def('tag contentDescription', 'string');
  def('text hint', 'string', { for: TEXTY });
  def('textColor textColorHint', 'color', { for: TEXTY });
  def('textSize', 'dim', { for: TEXTY, unit: 'sp' });
  def('textStyle', 'flags', { values: ['normal', 'bold', 'italic'], for: TEXTY });
  def('textAllCaps', 'bool', { for: TEXTY });
  def('fontFamily', 'enum', { values: ['sans-serif', 'sans-serif-light', 'sans-serif-medium', 'sans-serif-condensed', 'serif', 'monospace', 'cursive', 'casual'], for: TEXTY });
  def('typeface', 'enum', { values: ['normal', 'sans', 'serif', 'monospace'], for: TEXTY });
  def('letterSpacing lineSpacingMultiplier', 'float', { for: TEXTY });
  def('lineSpacingExtra drawablePadding', 'dim', { for: TEXTY });
  def('maxLines minLines lines maxLength ems', 'int', { for: TEXTY });
  def('singleLine textIsSelectable', 'bool', { for: TEXTY });
  def('ellipsize', 'enum', { values: ['none', 'start', 'middle', 'end', 'marquee'], for: TEXTY });
  def('textAlignment', 'enum', { values: ['inherit', 'gravity', 'textStart', 'textEnd', 'center', 'viewStart', 'viewEnd'], for: TEXTY });
  def('drawableStart drawableEnd drawableTop drawableBottom drawableLeft drawableRight', 'drawable', { for: TEXTY });
  def('inputType', 'flags', { values: INPUT, for: ['EditText', 'AutoCompleteTextView', 'TextInputEditText'] });
  def('imeOptions', 'flags', { values: ['actionNone', 'actionGo', 'actionSearch', 'actionSend', 'actionNext', 'actionDone'], for: ['EditText', 'AutoCompleteTextView'] });
  def('digits', 'string', { for: ['EditText'] });
  def('checked', 'bool', { for: CHECKY });
  def('textOn textOff', 'string', { for: ['Switch', 'ToggleButton'] });
  def('buttonTint', 'color', { for: ['CheckBox', 'RadioButton'] });
  def('thumbTint trackTint', 'color', { for: ['Switch', 'SeekBar'] });
  def('checkedButton', 'idref', { for: ['RadioGroup'] });
  def('src', 'drawable', { for: ['ImageView', 'ImageButton', 'FloatingActionButton'] });
  def('scaleType', 'enum', { values: ['fitCenter', 'center', 'centerCrop', 'centerInside', 'fitXY', 'fitStart', 'fitEnd', 'matrix'], for: ['ImageView', 'ImageButton'] });
  def('tint', 'color', { for: ['ImageView', 'ImageButton'] });
  def('adjustViewBounds', 'bool', { for: ['ImageView'] });
  def('max progress secondaryProgress min', 'int', { for: ['ProgressBar', 'SeekBar'] });
  def('indeterminate', 'bool', { for: ['ProgressBar'] });
  def('progressTint', 'color', { for: ['ProgressBar', 'SeekBar', 'RatingBar'] });
  def('numStars', 'int', { for: ['RatingBar'] });
  def('rating stepSize', 'float', { for: ['RatingBar'] });
  def('isIndicator', 'bool', { for: ['RatingBar'] });
  def('entries', 'array', { for: ['Spinner', 'ListView'] });
  def('spinnerMode', 'enum', { values: ['dropdown', 'dialog'], for: ['Spinner'] });
  def('prompt', 'string', { for: ['Spinner'] });
  def('divider', 'drawable', { for: ['ListView', 'LinearLayout'] });
  def('dividerHeight', 'dim', { for: ['ListView'] });
  def('choiceMode', 'enum', { values: ['none', 'singleChoice', 'multipleChoice'], for: ['ListView'] });
  def('numColumns', 'int', { for: ['GridView'], values: ['auto_fit'] });
  def('horizontalSpacing verticalSpacing columnWidth', 'dim', { for: ['GridView'] });
  def('stretchMode', 'enum', { values: ['none', 'spacingWidth', 'columnWidth', 'spacingWidthUniform'], for: ['GridView'] });
  def('stretchColumns shrinkColumns collapseColumns', 'text', { for: ['TableLayout'] });
  def('layout_span layout_column', 'int', { parents: ['TableRow'] });
  def('columnCount rowCount', 'int', { for: ['GridLayout'] });
  def('layout_row layout_rowSpan layout_columnSpan layout_columnWeight layout_rowWeight', 'int', { parents: ['GridLayout'] });
  def('fillViewport', 'bool', { for: ['ScrollView', 'HorizontalScrollView'] });
  def('scrollbars', 'flags', { values: ['none', 'vertical', 'horizontal'] });
  def('completionThreshold', 'int', { for: ['AutoCompleteTextView'] });
  def('datePickerMode timePickerMode', 'enum', { values: ['spinner', 'calendar', 'clock'], for: ['DatePicker', 'TimePicker'] });
  def('format', 'string', { for: ['Chronometer'] });
  def('clipToPadding clipChildren fitsSystemWindows animateLayoutChanges baselineAligned keepScreenOn saveEnabled', 'bool');
  def('layout_alignParentTop layout_alignParentBottom layout_alignParentStart layout_alignParentEnd layout_alignParentLeft layout_alignParentRight layout_centerInParent layout_centerHorizontal layout_centerVertical', 'bool', { parents: ['RelativeLayout'] });
  def('layout_above layout_below layout_toStartOf layout_toEndOf layout_toLeftOf layout_toRightOf layout_alignTop layout_alignBottom layout_alignStart layout_alignEnd layout_alignLeft layout_alignRight layout_alignBaseline', 'idref', { parents: ['RelativeLayout'] });
  const CS = [];
  for (const [a, bs] of [['Top', ['Top', 'Bottom']], ['Bottom', ['Bottom', 'Top']], ['Start', ['Start', 'End']], ['End', ['End', 'Start']], ['Left', ['Left', 'Right']], ['Right', ['Right', 'Left']]]) for (const b of bs) CS.push(`app:layout_constraint${a}_to${b}Of`);
  def(CS.join(' ') + ' app:layout_constraintBaseline_toBaselineOf', 'constraint', { parents: ['ConstraintLayout'] });
  def('app:layout_constraintHorizontal_bias app:layout_constraintVertical_bias app:layout_constraintHorizontal_weight app:layout_constraintVertical_weight', 'float', { parents: ['ConstraintLayout'] });
  def('app:layout_constraintHorizontal_chainStyle app:layout_constraintVertical_chainStyle', 'enum', { values: ['spread', 'spread_inside', 'packed'], parents: ['ConstraintLayout'] });
  def('app:layout_constraintDimensionRatio', 'text', { parents: ['ConstraintLayout'] });
  def('app:cardCornerRadius app:cardElevation app:contentPadding', 'dim', { for: ['CardView'] });
  def('app:cardBackgroundColor', 'color', { for: ['CardView'] });
  def('app:srcCompat', 'drawable', { for: ['ImageView', 'ImageButton', 'FloatingActionButton'] });
  const NAV = ['BottomNavigationView', 'NavigationRailView', 'NavigationView'];
  def('name', 'text', { for: ['FragmentContainerView', 'fragment'] });
  def('app:menu', 'menu', { for: [...NAV, 'Toolbar', 'MaterialToolbar'] });
  def('app:headerLayout', 'layout', { for: ['NavigationView'] });
  def('app:labelVisibilityMode', 'enum', { values: ['auto', 'selected', 'labeled', 'unlabeled'], for: NAV });
  def('app:itemIconTint app:itemTextColor', 'color', { for: NAV });
  def('app:title app:subtitle', 'string', { for: ['Toolbar', 'MaterialToolbar', 'CollapsingToolbarLayout'] });
  def('app:titleTextColor app:subtitleTextColor app:navigationIconTint', 'color', { for: ['Toolbar', 'MaterialToolbar'] });
  def('app:navigationIcon', 'drawable', { for: ['Toolbar', 'MaterialToolbar'] });
  def('app:titleCentered', 'bool', { for: ['MaterialToolbar'] });
  def('app:tabMode', 'enum', { values: ['fixed', 'scrollable', 'auto'], for: ['TabLayout'] });
  def('app:tabTextColor app:tabSelectedTextColor app:tabIndicatorColor', 'color', { for: ['TabLayout'] });
  def('app:layout_behavior', 'behavior', { parents: ['CoordinatorLayout'], values: ['@string/appbar_scrolling_view_behavior', '@string/bottom_sheet_behavior'] });
  def('app:layout_scrollFlags', 'flags', { parents: ['AppBarLayout'], values: ['noScroll', 'scroll', 'enterAlways', 'enterAlwaysCollapsed', 'exitUntilCollapsed', 'snap'] });
  def('app:layout_anchor', 'idref', { parents: ['CoordinatorLayout'] });
  def('app:layout_anchorGravity', 'flags', { values: G, parents: ['CoordinatorLayout'] });
  def('app:behavior_peekHeight', 'dim', { parents: ['CoordinatorLayout'] });
  def('app:behavior_hideable', 'bool', { parents: ['CoordinatorLayout'] });
  def('checkable', 'bool', { for: ['Chip'] });
  def('app:closeIconEnabled app:singleSelection app:selectionRequired', 'bool', { for: ['Chip', 'ChipGroup'] });
  def('app:chipIcon', 'drawable', { for: ['Chip'] });
  def('style', 'style');
  def('theme', 'style');
  def('tools:text', 'string');
  def('tools:context', 'text');
  def('tools:visibility', 'enum', { values: ['visible', 'invisible', 'gone'] });

  const MANIFEST_ATTRS = {
    activity: { 'android:name': 'activity', 'android:exported': 'bool', 'android:label': 'string', 'android:theme': 'style', 'android:screenOrientation': ['portrait', 'landscape', 'unspecified', 'sensor'], 'android:launchMode': ['standard', 'singleTop', 'singleTask', 'singleInstance'], 'android:windowSoftInputMode': ['adjustResize', 'adjustPan', 'stateHidden', 'stateVisible'], 'android:configChanges': 'text', 'android:parentActivityName': 'activity' },
    application: { 'android:label': 'string', 'android:icon': 'drawable', 'android:theme': 'style', 'android:allowBackup': 'bool', 'android:supportsRtl': 'bool', 'android:usesCleartextTraffic': 'bool', 'android:name': 'text' },
    'uses-permission': { 'android:name': ['INTERNET', 'ACCESS_NETWORK_STATE', 'CAMERA', 'READ_CONTACTS', 'CALL_PHONE', 'SEND_SMS', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'RECORD_AUDIO', 'VIBRATE', 'POST_NOTIFICATIONS', 'BLUETOOTH_CONNECT', 'READ_MEDIA_IMAGES', 'WAKE_LOCK', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'FOREGROUND_SERVICE_LOCATION', 'RECEIVE_BOOT_COMPLETED', 'SCHEDULE_EXACT_ALARM', 'USE_EXACT_ALARM'].map(p => 'android.permission.' + p) },
    'uses-sdk': { 'android:minSdkVersion': 'int', 'android:targetSdkVersion': 'int' },
    action: { 'android:name': ['android.intent.action.MAIN', 'android.intent.action.VIEW', 'android.intent.action.SEND', 'android.intent.action.DIAL', 'android.intent.action.BOOT_COMPLETED', 'android.intent.action.AIRPLANE_MODE', 'android.intent.action.BATTERY_LOW'] },
    category: { 'android:name': ['android.intent.category.LAUNCHER', 'android.intent.category.DEFAULT', 'android.intent.category.BROWSABLE'] },
    manifest: { package: 'text', 'android:versionCode': 'int', 'android:versionName': 'text', 'xmlns:android': ['http://schemas.android.com/apk/res/android'] },
    service: { 'android:name': 'text', 'android:exported': 'bool', 'android:enabled': 'bool', 'android:foregroundServiceType': ['dataSync', 'mediaPlayback', 'location', 'shortService', 'specialUse'] },
    receiver: { 'android:name': 'text', 'android:exported': 'bool', 'android:enabled': 'bool' },
    provider: { 'android:name': 'text', 'android:authorities': 'text', 'android:exported': 'bool', 'android:enabled': 'bool', 'android:grantUriPermissions': 'bool' }
  };
  const TREE = {
    manifest: ['application', 'uses-permission', 'uses-sdk', 'uses-feature'], application: ['activity', 'service', 'receiver', 'provider', 'meta-data'],
    activity: ['intent-filter', 'meta-data'], 'intent-filter': ['action', 'category', 'data'],
    resources: ['string', 'color', 'dimen', 'integer', 'bool', 'style', 'string-array', 'integer-array', 'array', 'item'], style: ['item'], 'string-array': ['item'], 'integer-array': ['item'],
    menu: ['item', 'group'], group: ['item'], item: ['menu'], shape: ['solid', 'corners', 'stroke', 'gradient', 'padding', 'size'], selector: ['item'], 'layer-list': ['item'], vector: ['path', 'group'], ripple: ['item']
  };
  const OTHER_ATTRS = {
    item: { 'android:id': 'id', 'android:title': 'string', 'android:icon': 'drawable', 'app:showAsAction': ['never', 'ifRoom', 'always', 'withText', 'collapseActionView'], 'android:orderInCategory': 'int', 'android:checkable': 'bool', 'android:checked': 'bool', 'android:enabled': 'bool', 'android:visible': 'bool', 'android:drawable': 'drawable', 'android:state_pressed': 'bool', 'android:state_checked': 'bool', 'android:state_enabled': 'bool', 'android:state_focused': 'bool', 'android:color': 'color', name: 'text' },
    group: { 'android:id': 'id', 'android:checkableBehavior': ['none', 'single', 'all'], 'android:visible': 'bool', 'android:enabled': 'bool' },
    solid: { 'android:color': 'color' }, corners: { 'android:radius': 'dim', 'android:topLeftRadius': 'dim', 'android:topRightRadius': 'dim', 'android:bottomLeftRadius': 'dim', 'android:bottomRightRadius': 'dim' },
    stroke: { 'android:width': 'dim', 'android:color': 'color', 'android:dashWidth': 'dim', 'android:dashGap': 'dim' }, gradient: { 'android:startColor': 'color', 'android:centerColor': 'color', 'android:endColor': 'color', 'android:angle': ['0', '45', '90', '135', '180', '225', '270', '315'], 'android:type': ['linear', 'radial', 'sweep'], 'android:gradientRadius': 'dim' },
    shape: { 'android:shape': ['rectangle', 'oval', 'line', 'ring'] }, padding: { 'android:left': 'dim', 'android:top': 'dim', 'android:right': 'dim', 'android:bottom': 'dim' }, size: { 'android:width': 'dim', 'android:height': 'dim' },
    path: { 'android:pathData': 'text', 'android:fillColor': 'color', 'android:strokeColor': 'color', 'android:strokeWidth': 'float' },
    vector: { 'android:width': 'dim', 'android:height': 'dim', 'android:viewportWidth': 'float', 'android:viewportHeight': 'float', 'android:tint': 'color' },
    string: { name: 'text' }, color: { name: 'text' }, dimen: { name: 'text' }, integer: { name: 'text' }, bool: { name: 'text' }, style: { name: 'text', parent: 'style' }, 'string-array': { name: 'text' },
    include: { layout: 'layout', 'android:id': 'id', 'android:layout_width': 'size', 'android:layout_height': 'size' }
  };

  const fits = (d, tag, parentTag) => (!d.for || d.for.includes(tag)) && (!d.parents || (parentTag && d.parents.includes(parentTag)));
  /** Attribute names valid for a view, most useful first. */
  function attrsFor(tag, parentTag) {
    const t = short(tag);
    return Object.keys(A).filter(n => fits(A[n], t, parentTag && short(parentTag)));
  }

  function resourceValues(type, res) {
    const map = { string: ['string'], color: ['color'], dim: ['dimen'], size: ['dimen'], drawable: ['drawable', 'mipmap', 'color'], style: ['style'], array: ['array'], int: ['integer'], bool: ['bool'], layout: ['layout'], menu: ['menu'], idref: ['id'], constraint: ['id'] };
    return (map[type] || []).flatMap(t => (res[t] || []).map(n => `@${t}/${n}`));
  }

  /**
   * XML completion. ctx = { kind:'layout'|'manifest'|..., res: names by type, methods: [], activities: [] }
   */
  function complete(text, offset, ctx) {
    const before = text.slice(0, offset);
    const lt = before.lastIndexOf('<');
    const gt = before.lastIndexOf('>');
    const res = ctx.res || {};
    const isLayout = ctx.kind === 'layout';
    if (lt === -1 || (gt > lt && !insideQuotes(before.slice(lt)))) {
      const m = /[\w]*$/.exec(before)[0];
      if (!m) return null;
      return { from: offset - m.length, items: tagItems(text, offset, ctx).filter(i => window.StudioFuzzy(i.label, m)).map(i => ({ ...i, insert: '<' + i.insert })) };
    }
    const inTag = before.slice(lt);
    if (inTag.startsWith('<!--') || inTag.startsWith('<?')) return null;
    const mTag = /^<([\w.\-:]*)$/.exec(inTag);
    if (mTag) return { from: lt + 1, items: rank(tagItems(text, offset, ctx), mTag[1]) };
    if (/^<\//.test(inTag)) return null;
    const tag = (/^<([\w.\-:]+)/.exec(inTag) || [])[1];
    if (!tag) return null;
    const parsed = X.parse(text);
    let node = null;
    X.walk(parsed.root, n => { if (n.start === lt) node = n; });
    const parentTag = node && node.parent && node.parent.tag !== '#doc' ? node.parent.tag : '';
    const mVal = /([\w:.\-]+)\s*=\s*(["'])([^"']*)$/.exec(inTag);
    if (mVal && insideQuotes(inTag)) {
      const [, name, , value] = mVal;
      const d = attrDef(tag, name, ctx);
      const flags = d && d.type === 'flags';
      const q = flags ? value.split('|').pop() : value;
      const from = offset - q.length;
      let items = [];
      if (d) {
        const vals = d.values || [];
        items.push(...vals.map(v => ({ label: v, insert: v, kind: 'value' })));
        if (d.type === 'bool') items.push(...['true', 'false'].map(v => ({ label: v, insert: v, kind: 'value' })));
        if (d.type === 'method') items.push(...(ctx.methods || []).map(v => ({ label: v, insert: v, kind: 'method', detail: '(View view)' })));
        if (d.type === 'activity') items.push(...(ctx.activities || []).map(v => ({ label: '.' + v, insert: '.' + v, kind: 'class' })));
        if (d.type === 'constraint') items.push({ label: 'parent', insert: 'parent', kind: 'value' });
        if (d.type === 'id') items.push({ label: '@+id/', insert: '@+id/', kind: 'resource' });
        if ((d.type === 'dim' || d.type === 'size') && /^\d+$/.test(q)) items.push(...['dp', 'sp', 'px'].map(u => ({ label: q + u, insert: q + u, kind: 'value' })));
        const colors = ctx.colors || {};
        items.push(...resourceValues(d.type, res).map(v => ({ label: v, insert: v, kind: 'resource', swatch: v.startsWith('@color/') ? toCss(colors[v.slice(7)]) : '' })));
      } else if (q.startsWith('@')) {
        items = Object.entries(res).flatMap(([t, names]) => names.map(n => ({ label: `@${t}/${n}`, insert: `@${t}/${n}`, kind: 'resource' })));
      }
      return { from, items: rank(items, q) };
    }
    const mAttr = /(?:\s|^)([\w:.\-]*)$/.exec(inTag);
    if (!mAttr) return null;
    const have = new Set(node ? node.attrs.map(a => a.name) : []);
    const q = mAttr[1];
    have.delete(q);
    let names;
    if (isLayout && !OTHER_ATTRS[tag]) names = attrsFor(tag, parentTag);
    else names = Object.keys((ctx.kind === 'manifest' ? MANIFEST_ATTRS[tag] : OTHER_ATTRS[tag]) || {});
    if (node && node.parent && node.parent.tag === '#doc') names = [...names, 'xmlns:android', 'xmlns:app', 'xmlns:tools'];
    const NSV = { 'xmlns:android': 'http://schemas.android.com/apk/res/android', 'xmlns:app': 'http://schemas.android.com/apk/res-auto', 'xmlns:tools': 'http://schemas.android.com/tools' };
    const items = names.filter(n => !have.has(n)).map(n => ({ label: n, insert: NSV[n] ? `${n}="${NSV[n]}"$0` : `${n}="$0"`, kind: 'attr', again: !NSV[n], detail: (attrDef(tag, n, ctx) || {}).type || '' }));
    return { from: offset - q.length, items: rank(items, q) };
  }
  function insideQuotes(s) {
    let q = '';
    for (const c of s) { if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; }
    return Boolean(q);
  }
  function rank(items, q) {
    const l = q.toLowerCase();
    const score = (s) => { const t = s.toLowerCase(); const bare = t.replace(/^[\w]+:|^@[\w]+\//, ''); return t.startsWith(l) || bare.startsWith(l) ? 0 : t.includes(l) ? 1 : 2; };
    return items.filter(i => window.StudioFuzzy(i.label, q)).map((i, k) => [score(i.label), k, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 80).map(x => x[2]);
  }
  function attrDef(tag, name, ctx) {
    const norm = (v) => (Array.isArray(v) ? { type: 'enum', values: v } : v ? { type: v } : null);
    if (ctx.kind === 'manifest') {
      const d = norm((MANIFEST_ATTRS[tag] || {})[name]);
      // Names of permissions, actions and categories are suggestions: an app may use any other, or its own.
      return d && d.type === 'enum' && (name === 'android:name' || name === 'android:foregroundServiceType') ? { ...d, open: true } : d;
    }
    if (OTHER_ATTRS[tag] && OTHER_ATTRS[tag][name]) return norm(OTHER_ATTRS[tag][name]);
    return A[name] || null;
  }
  function tagItems(text, offset, ctx) {
    const parsed = X.parse(text.slice(0, offset).replace(/<[\w.\-:]*$/, ''));
    let cur = parsed.root;
    while (cur && cur.children.length && cur.children[cur.children.length - 1].broken) cur = cur.children[cur.children.length - 1];
    const parent = cur && cur.broken ? cur.tag : '';
    if (ctx.kind !== 'layout') {
      const names = parent ? TREE[parent] || [] : { manifest: ['manifest'], values: ['resources'], menu: ['menu'], drawable: ['shape', 'selector', 'layer-list', 'vector', 'ripple'] }[ctx.kind] || [];
      const named = { string: 'string name="$0"></string>', color: 'color name="$0">#</color>', dimen: 'dimen name="$0"></dimen>', 'string-array': 'string-array name="$0">\n    <item></item>\n</string-array>', 'uses-permission': 'uses-permission android:name="$0" />', activity: 'activity\n    android:name="$0"\n    android:exported="false" />' };
      return names.map(n => ({ label: n, insert: named[n] || (TREE[n] ? `${n}>\n    $0\n</${n}>` : `${n} $0/>`), kind: 'tag' }));
    }
    const seen = new Set();
    return [...PALETTE.filter(p => !p.children && !seen.has(p.tag) && seen.add(p.tag)).map(p => ({
      label: p.tag, kind: 'tag', detail: p.container ? 'layout' : 'view',
      insert: `${p.tag}\n    android:layout_width="${p.container ? M : p.w}"\n    android:layout_height="${W}"` + (p.container ? `>\n\n    $0\n\n</${p.tag}>` : (p.attrs['android:text'] ? '\n    android:text="$0" />' : '$0 />'))
    })), { label: 'include', kind: 'tag', insert: 'include layout="@layout/$0" />' }];
  }

  /* ---------- lint ---------- */
  const MSG = {
    'text-outside-root': ['Kök etiketin dışında metin var', 'Text outside the root element'],
    'unclosed-comment': ['Yorum kapatılmamış (-->)', 'Unclosed comment (-->)'],
    'unclosed-cdata': ['CDATA kapatılmamış', 'Unclosed CDATA'],
    'unclosed-decl': ['XML bildirimi kapatılmamış (?>)', 'Unclosed XML declaration (?>)'],
    'xml-decl-not-first': ['<?xml ...?> dosyanın en başında olmalı', '<?xml ...?> must be the first thing in the file'],
    'unclosed-tag': ['Etiket kapatılmamış: ">" veya "/>" eksik', 'Tag is not closed: missing ">" or "/>"'],
    'unexpected-close': ['Bu kapanış etiketinin açılışı yok', 'No matching opening tag'],
    'missing-close': ['Kapanış etiketi eksik', 'Missing closing tag'],
    'stray-lt': ['Beklenmeyen "<" (metin içinde &lt; yaz)', 'Unexpected "<" (use &lt; in text)'],
    'unexpected-char': ['Beklenmeyen karakter', 'Unexpected character'],
    'attr-no-value': ['Özelliğin değeri yok: ad="değer" olmalı', 'Attribute has no value: expected name="value"'],
    'attr-unquoted': ['Değer tırnak içinde olmalı', 'Value must be quoted'],
    'attr-unclosed': ['Tırnak kapatılmamış', 'Unclosed quote'],
    'attr-duplicate': ['Aynı özellik iki kez yazılmış', 'Duplicate attribute'],
    'attr-need-space': ['Özellikler arasında boşluk olmalı', 'Whitespace required between attributes'],
    'bad-entity': ['"&" yerine &amp; yaz', 'Use &amp; instead of "&"'],
    'multiple-roots': ['Dosyada yalnızca bir kök etiket olabilir', 'Only one root element is allowed']
  };
  const FRAMEWORK_REF = /^[@?](android:|\*android:|null$|empty$)|^\?/;
  const REF = /^@(\+?)([a-z]+)\/([\w.]+)$/;
  /** Names that come from the Material and AndroidX libraries. */
  const LIBRARY_REF = /^@string\/(appbar_scrolling_view_behavior|bottom_sheet_behavior|hide_bottom_view_on_scroll_behavior|side_sheet_behavior)$|^@style\/(Theme|ThemeOverlay|Widget|TextAppearance|ShapeAppearance)\./;
  const DIM = /^-?\d*\.?\d+(dp|dip|sp|px|pt|in|mm)$/;
  const COLOR = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

  /** ctx as in complete(), plus: javaMethods Map(name->bool) of (View) handlers for layouts, L(tr,en) */
  function lint(text, ctx) {
    const L = ctx.L;
    const parsed = X.parse(text);
    const out = parsed.errors.map(e => ({ start: e.start, end: e.end, severity: 'error', code: 'xml.' + e.code, data: e.data, message: L(...(MSG[e.code] || ['XML hatası', 'XML error'])) + (e.data && /tag|close|root|attr/.test(e.code) ? `: ${e.data}` : '') }));
    if (!parsed.root) { if (!text.trim()) out.push({ start: 0, end: 1, severity: 'error', code: 'xml.empty', message: L('Dosya boş', 'File is empty') }); return { diagnostics: out, parsed }; }
    const add = (severity, code, a, tr, en, data) => out.push({ start: a.start, end: a.end, severity, code, message: L(tr, en), data });
    const val = (a) => ({ start: a.valueStart, end: Math.max(a.valueEnd, a.valueStart + 1) });
    const nameOf = (n) => ({ start: n.nameStart, end: n.nameEnd });
    const res = ctx.res || {};

    const usesNs = new Map();
    X.walk(parsed.root, (n) => {
      for (const a of n.attrs) {
        const ns = a.name.includes(':') ? a.name.split(':')[0] : '';
        if (ns && ns !== 'xmlns' && ns !== 'xml' && !usesNs.has(ns)) usesNs.set(ns, a);
        if (a.broken || a.name.startsWith('xmlns') || ns === 'tools') continue;
        const m = REF.exec(a.value);
        if (m && !m[1] && res[m[2]] && !FRAMEWORK_REF.test(a.value) && !LIBRARY_REF.test(a.value)) {
          const known = res[m[2]].includes(m[3]) || res[m[2]].some(x => x.replace(/[.\-]/g, '_') === m[3].replace(/\./g, '_'));
          if (!known) add('error', 'res.missing', val(a), `Kaynak bulunamadı: ${a.value}`, `Resource not found: ${a.value}`, { type: m[2], name: m[3] });
        }
        const d = attrDef(n.tag, a.name, ctx);
        if (!d || FRAMEWORK_REF.test(a.value) || a.value.startsWith('@')) continue;
        const bad = (tr, en) => add('error', 'attr.value', val(a), tr, en);
        if ((d.type === 'dim' || d.type === 'size') && !DIM.test(a.value) && !(d.values || []).includes(a.value) && a.value !== 'fill_parent') bad(`Geçersiz ölçü "${a.value}": 16dp gibi yaz`, `Invalid dimension "${a.value}": use e.g. 16dp`);
        else if (d.type === 'dim' && a.name === 'android:textSize' && /dp$/.test(a.value)) add('warning', 'lint.sp', val(a), 'Yazı boyutunda sp kullan (kullanıcı yazı ayarına uyar)', 'Use sp for text sizes', { fix: a.value.replace(/dp$/, 'sp') });
        else if (d.type === 'color' && !COLOR.test(a.value)) bad(`Geçersiz renk "${a.value}": #RRGGBB olmalı`, `Invalid color "${a.value}": expected #RRGGBB`);
        else if (d.type === 'drawable' && !COLOR.test(a.value)) bad(`Geçersiz değer: @drawable/... veya #RRGGBB olmalı`, 'Expected @drawable/... or #RRGGBB');
        else if (d.type === 'bool' && !/^(true|false)$/.test(a.value)) bad('true veya false olmalı', 'Must be true or false');
        else if (d.type === 'enum' && d.values && !d.open && !d.values.includes(a.value) && a.name !== 'android:fontFamily') bad(`Geçersiz değer "${a.value}". Seçenekler: ${d.values.join(', ')}`, `Invalid value "${a.value}". Options: ${d.values.join(', ')}`);
        else if (d.type === 'flags' && a.value.split('|').some(v => !d.values.includes(v.trim()) && !/^(0x)?\d+$/.test(v))) bad(`Geçersiz değer "${a.value}"`, `Invalid value "${a.value}"`);
        else if (d.type === 'int' && !/^-?\d+$/.test(a.value) && !(d.values || []).includes(a.value)) bad('Tam sayı olmalı', 'Must be an integer');
        else if (d.type === 'float' && !/^-?\d*\.?\d+$/.test(a.value)) bad('Sayı olmalı', 'Must be a number');
      }
    });
    for (const [ns, a] of usesNs) if (!parsed.root.attrs.some(x => x.name === 'xmlns:' + ns)) add('error', 'xml.namespace', a, `"${ns}" ad alanı tanımlı değil: kök etikete xmlns:${ns} ekle`, `Namespace "${ns}" is not bound: add xmlns:${ns} to the root`, { ns });

    if (ctx.kind === 'layout') lintLayout(parsed.root, ctx, add, val, nameOf);
    if (ctx.kind === 'manifest') {
      X.walk(parsed.root, n => {
        if (n.tag !== 'activity') return;
        const a = n.attrs.find(x => x.name === 'android:name');
        if (!a) { add('error', 'manifest.name', nameOf(n), 'android:name eksik', 'android:name is missing'); return; }
        const cls = a.value.split('.').pop();
        if (ctx.allClasses && !ctx.allClasses.includes(cls)) add('error', 'manifest.class', val(a), `Sınıf bulunamadı: ${cls}`, `Class not found: ${cls}`);
        const launcher = /android\.intent\.action\.MAIN/.test(text.slice(n.start, n.end)) || n.children.some(c => c.tag === 'intent-filter');
        if (launcher && !n.attrs.some(x => x.name === 'android:exported')) add('error', 'manifest.exported', nameOf(n), 'intent-filter olan activity için android:exported gerekli (Android 12+)', 'android:exported is required with an intent-filter (Android 12+)');
      });
    }
    if (ctx.kind === 'values') {
      const seen = new Map();
      for (const n of parsed.root.children) {
        const a = n.attrs.find(x => x.name === 'name');
        if (!a) { add('error', 'values.name', nameOf(n), 'name="..." eksik', 'name="..." is missing'); continue; }
        const key = n.tag + ':' + a.value;
        if (seen.has(key)) add('error', 'values.duplicate', val(a), `"${a.value}" iki kez tanımlanmış`, `"${a.value}" is defined twice`);
        seen.set(key, 1);
        const t = X.innerText(text, n);
        if (n.tag === 'color' && t && !COLOR.test(t) && !t.startsWith('@')) add('error', 'values.color', { start: n.openEnd, end: Math.max(n.closeStart, n.openEnd + 1) }, `Geçersiz renk: ${t}`, `Invalid color: ${t}`);
        if (n.tag === 'string' && /(^|[^\\])'/.test(t) && !/^".*"$/.test(t)) add('error', 'values.apostrophe', { start: n.openEnd, end: n.closeStart }, "Kesme işareti kaçırılmalı: \\' yaz", "Apostrophe must be escaped: \\'");
      }
    }
    return { diagnostics: out.sort((a, b) => a.start - b.start), parsed };
  }

  function lintLayout(root, ctx, add, val, nameOf) {
    const ids = new Map();
    X.walk(root, n => {
      const t = short(n.tag);
      if (['include', 'merge', 'requestFocus', 'tag', 'data', 'variable', 'layout'].includes(n.tag)) return;
      if (!n.tag.includes('.') && !KNOWN.has(n.tag)) {
        const guess = [...KNOWN].find(k => k.toLowerCase() === n.tag.toLowerCase()) || [...KNOWN].filter(k => !k.includes('.')).map(k => [dist(k, n.tag), k]).sort((a, b) => a[0] - b[0]).filter(x => x[0] <= 2).map(x => x[1])[0];
        add('error', 'view.unknown', nameOf(n), `Bilinmeyen bileşen: ${n.tag}${guess ? ` (${guess} mi demek istedin?)` : ''}`, `Unknown view: ${n.tag}${guess ? ` (did you mean ${guess}?)` : ''}`, { guess });
      }
      for (const [a, v] of [['android:layout_width', M], ['android:layout_height', W]]) {
        if (!n.attrs.some(x => x.name === a) && n.parent && !n.attrs.some(x => x.name === 'style') && short(n.parent.tag) !== 'TableRow' && t !== 'TableRow') add('error', 'attr.required', nameOf(n), `${a} eksik`, `${a} is missing`, { attr: a, value: v });
      }
      const id = n.attrs.find(a => a.name === 'android:id');
      if (id) {
        const m = /^@\+?id\/([\w.]*)$/.exec(id.value);
        if (!m && !/^@android:id\//.test(id.value)) add('error', 'attr.id', val(id), 'Kimlik @+id/ad biçiminde olmalı', 'Id must look like @+id/name');
        else if (m && !/^[A-Za-z_]\w*$/.test(m[1])) add('error', 'attr.id', val(id), `Geçersiz kimlik adı "${m[1]}": harfle başlamalı, boşluk ve Türkçe karakter olmamalı`, `Invalid id name "${m[1]}"`);
        else if (m) {
          if (ids.has(m[1])) add('error', 'attr.id-duplicate', val(id), `Aynı kimlik iki kez kullanılmış: ${m[1]}`, `Duplicate id: ${m[1]}`);
          ids.set(m[1], n);
        }
      }
      const oc = n.attrs.find(a => a.name === 'android:onClick');
      if (oc && ctx.methods && !oc.value.startsWith('@') && !ctx.methods.includes(oc.value)) add('error', 'onclick.missing', val(oc), `Metot yok: public void ${oc.value}(View view)`, `Method not found: public void ${oc.value}(View view)`, { method: oc.value });
      if (n.children.length && !CONTAINERS.has(t) && !n.tag.includes('.') && KNOWN.has(n.tag)) add('error', 'view.children', nameOf(n), `${t} içine başka bileşen konamaz`, `${t} cannot contain other views`);
      if (SINGLE_CHILD.has(t) && n.children.length > 1) add('error', 'view.single-child', nameOf(n), `${t} yalnızca bir çocuk alabilir: hepsini bir LinearLayout içine al`, `${t} can host only one direct child`);
      if (t === 'LinearLayout' && n.children.length > 1 && !n.attrs.some(a => a.name === 'android:orientation')) add('warning', 'lint.orientation', nameOf(n), 'orientation yok: varsayılan horizontal (yatay)', 'No orientation: the default is horizontal', { attr: 'android:orientation', value: 'vertical' });
      if (t === 'ConstraintLayout') {
        for (const c of n.children) {
          if (c.tag.includes('Guideline') || c.tag.includes('Barrier') || c.tag.includes('Group')) continue;
          const has = (re) => c.attrs.some(a => re.test(a.name));
          if (!has(/constraint(Start|End|Left|Right|Circle)/) || !has(/constraint(Top|Bottom|Baseline|Circle)/)) add('warning', 'lint.constraints', nameOf(c), 'Kısıt eksik: çalışınca sol üst köşeye kayar', 'Missing constraints: the view will jump to the top left at runtime');
        }
      }
      if ((t === 'ImageView' || t === 'ImageButton') && !n.attrs.some(a => a.name === 'android:contentDescription' || a.name === 'android:importantForAccessibility')) add('warning', 'lint.a11y', nameOf(n), 'contentDescription yok (ekran okuyucular için)', 'Missing contentDescription (accessibility)', { attr: 'android:contentDescription', value: '' });
      const wt = n.attrs.find(a => a.name === 'android:layout_weight');
      if (wt && n.parent && short(n.parent.tag) !== 'LinearLayout' && !['TableRow', 'RadioGroup', 'TableLayout'].includes(short(n.parent.tag))) add('warning', 'lint.weight', wt, 'layout_weight yalnızca LinearLayout içinde çalışır', 'layout_weight only works inside a LinearLayout');
    });
  }
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }

  /** '#AARRGGBB' style Android colour to CSS. */
  function toCss(v) {
    if (!v) return '';
    const m = /^#([0-9a-fA-F]+)$/.exec(String(v).trim());
    if (!m) return '';
    const h = m[1];
    if (h.length === 3 || h.length === 6) return '#' + h;
    if (h.length === 4) return '#' + h.slice(1) + h[0];
    if (h.length === 8) return '#' + h.slice(2) + h.slice(0, 2);
    return '';
  }

  function kindOf(path, resPrefix) {
    if (/AndroidManifest\.xml$/.test(path)) return 'manifest';
    if (!path.startsWith(resPrefix)) return 'xml';
    const f = path.slice(resPrefix.length).split('/')[0].split('-')[0];
    return { layout: 'layout', values: 'values', menu: 'menu', drawable: 'drawable', mipmap: 'drawable' }[f] || 'xml';
  }

  /** XML for a palette item with a fresh id. */
  function blockFor(item, usedIds) {
    const uid = (base) => {
      let id = base;
      for (let i = 2; usedIds.has(id); i++) id = base + i;
      usedIds.add(id);
      return id;
    };
    const make = (p, depth, override = {}) => {
      const pad = '    '.repeat(depth);
      const attrs = { ...(p.tag === 'Space' || p.tag === 'TableRow' ? {} : { 'android:id': '@+id/' + uid(p.id) }), ...(p.attrs.style ? { style: p.attrs.style } : {}), 'android:layout_width': p.w, 'android:layout_height': p.h, ...p.attrs, ...override };
      const body = Object.entries(attrs).map(([k, v]) => `\n${pad}    ${k}="${X.escapeXml(v)}"`).join('');
      if (!p.container) return `${pad}<${p.tag}${body} />`;
      const kids = (p.children || []).map(t => make(PALETTE.find(x => x.tag === t && (t !== 'LinearLayout' || x.attrs['android:orientation'] === (p.tag === 'HorizontalScrollView' ? 'horizontal' : 'vertical'))), depth + 1));
      return `${pad}<${p.tag}${body}>\n\n${kids.length ? kids.join('\n\n') + '\n\n' : ''}${pad}</${p.tag}>`;
    };
    return make(item, 0);
  }

  window.StudioAndroid = {
    PALETTE, CATS, CONTAINERS, SINGLE_CHILD, ATTRS: A, INPUT, CL, attrsFor, attrDef, resourceValues, complete, lint, kindOf, blockFor, toCss, short, isContainer: (tag) => CONTAINERS.has(short(tag))
  };
})();
