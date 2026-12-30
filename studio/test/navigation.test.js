'use strict';
// Fragments, bottom menu, tabs, pagers, side menu, dialogs, ViewModel and LiveData on the virtual phone.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { Kit, FULL, WRAP, size } = require('./phoneKit');

const kit = new Kit();
const open = [];
const start = async (spec) => { const a = await kit.start(spec); open.push(a); return a.ok(); };
before(() => kit.open());
after(async () => { for (const a of open) await a.stop(); kit.close(); });

const TEXT = (id, extra = '') => `<TextView android:id="@+id/${id}" ${WRAP} ${extra}/>`;
const FRAGMENT_IMPORTS = 'import androidx.fragment.app.*; import androidx.lifecycle.*; import com.google.android.material.bottomnavigation.*; import com.google.android.material.navigation.*; import com.google.android.material.tabs.*; import com.google.android.material.bottomsheet.*; import com.google.android.material.dialog.*; import com.google.android.material.chip.*; import androidx.viewpager2.widget.*; import androidx.viewpager2.adapter.*; import androidx.drawerlayout.widget.*; import androidx.appcompat.widget.Toolbar; import androidx.core.view.*; import androidx.swiperefreshlayout.widget.*; import androidx.recyclerview.widget.*; import androidx.recyclerview.widget.ListAdapter; import androidx.appcompat.app.AlertDialog;\n';
const java = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, FRAGMENT_IMPORTS + v]));

/** A fragment that writes every callback to the log. */
const LOGGED = (name, layout, extra = '') => `public class ${name} extends Fragment {
    private void k(String s) { Log.d("K", "${name}." + s); }
    @Override public void onAttach(@NonNull Context c) { super.onAttach(c); k("attach"); }
    @Override public void onCreate(Bundle b) { super.onCreate(b); k("create" + (b == null ? "" : " saved")); }
    @Override public View onCreateView(@NonNull LayoutInflater i, ViewGroup g, Bundle b) { k("createView"); return i.inflate(R.layout.${layout}, g, false); }
    @Override public void onViewCreated(@NonNull View v, Bundle b) { super.onViewCreated(v, b); k("viewCreated"); ${extra} }
    @Override public void onStart() { super.onStart(); k("start"); }
    @Override public void onResume() { super.onResume(); k("resume"); }
    @Override public void onPause() { k("pause"); super.onPause(); }
    @Override public void onStop() { k("stop"); super.onStop(); }
    @Override public void onDestroyView() { k("destroyView"); super.onDestroyView(); }
    @Override public void onDestroy() { k("destroy"); super.onDestroy(); }
    @Override public void onDetach() { k("detach"); super.onDetach(); }
}`;

describe('fragments', { concurrency: 3 }, () => {
    test('replace, back stack, arguments, results and rotation', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        if (b == null) getSupportFragmentManager().beginTransaction().replace(R.id.box, new FirstFragment(), "first").commit();
                        getSupportFragmentManager().setFragmentResultListener("answer", this, (key, r) -> ((TextView) findViewById(R.id.result)).setText(r.getString("text")));
                    }
                    public void next(View v) {
                        SecondFragment f = new SecondFragment();
                        Bundle args = new Bundle();
                        args.putString("name", "Işıl");
                        f.setArguments(args);
                        getSupportFragmentManager().beginTransaction().replace(R.id.box, f).addToBackStack(null).commit();
                    }
                }`,
                FirstFragment: LOGGED('FirstFragment', 'first'),
                SecondFragment: LOGGED('SecondFragment', 'second', `((TextView) v.findViewById(R.id.name)).setText(getArguments().getString("name"));
                    v.findViewById(R.id.send).setOnClickListener(x -> { Bundle r = new Bundle(); r.putString("text", "tamam"); getParentFragmentManager().setFragmentResult("answer", r); getParentFragmentManager().popBackStack(); });`)
            }),
            res: {
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical">${TEXT('result')}<Button android:id="@+id/next" ${WRAP} android:onClick="next"/><FrameLayout android:id="@+id/box" ${size('match_parent', '0dp')} android:layout_weight="1"/></LinearLayout>`,
                'layout/first': `<LinearLayout ${FULL}><EditText android:id="@+id/note" ${WRAP}/></LinearLayout>`,
                'layout/second': `<LinearLayout ${FULL} android:orientation="vertical">${TEXT('name')}<Button android:id="@+id/send" ${WRAP}/></LinearLayout>`
            }
        });
        const F = (n, ...s) => s.map(x => `${n}.${x}`);
        assert.deepEqual(app.marks(), F('FirstFragment', 'attach', 'create', 'createView', 'viewCreated', 'start', 'resume'));
        await app.type('note', 'merhaba');
        await app.tap('next');
        assert.equal(app.text('name'), 'Işıl');
        assert.equal(app.seek('note'), null);
        const marks = app.marks();
        assert.deepEqual(marks.filter(m => m.startsWith('First')), F('FirstFragment', 'pause', 'stop', 'destroyView'));
        assert.deepEqual(marks.filter(m => m.startsWith('Second')), F('SecondFragment', 'attach', 'create', 'createView', 'viewCreated', 'start', 'resume'));
        await app.tap('send');
        assert.equal(app.text('result'), 'tamam');
        assert.equal(app.text('note'), 'merhaba', 'the text of a fragment on the back stack is kept');
        const back = app.marks();
        assert.deepEqual(back.filter(m => m.startsWith('Second')), F('SecondFragment', 'pause', 'stop', 'destroyView', 'destroy', 'detach'));
        assert.deepEqual(back.filter(m => m.startsWith('First')), F('FirstFragment', 'createView', 'viewCreated', 'start', 'resume'));

        await app.tap('next');
        app.marks();
        await app.send({ type: 'recreate' });
        assert.equal(app.text('name'), 'Işıl', 'arguments survive a rotation');
        const turned = app.marks();
        assert.ok(turned.includes('SecondFragment.create saved'));
        await app.back();
        assert.equal(app.text('note'), 'merhaba', 'the back stack survives a rotation too');
        await app.back();
        assert.equal(app.screen.alive, false);
    });

    test('bottom menu switches fragments; badge; show/hide keeps the views', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        BottomNavigationView nav = findViewById(R.id.nav);
                        nav.setOnItemSelectedListener(item -> {
                            int id = item.getItemId();
                            if (id == R.id.m_home) open(new PageFragment("home"));
                            else if (id == R.id.m_list) open(new PageFragment("list"));
                            else return false;
                            setTitle(item.getTitle());
                            return true;
                        });
                        nav.setOnItemReselectedListener(item -> Toast.makeText(this, "again " + item.getTitle(), Toast.LENGTH_SHORT).show());
                        if (b == null) nav.setSelectedItemId(R.id.m_list);
                        nav.getOrCreateBadge(R.id.m_home).setNumber(7);
                    }
                    void open(Fragment f) { getSupportFragmentManager().beginTransaction().replace(R.id.box, f).commit(); }
                }`,
                PageFragment: `public class PageFragment extends Fragment {
                    public PageFragment() { super(R.layout.page); }
                    PageFragment(String s) { this(); Bundle b = new Bundle(); b.putString("t", s); setArguments(b); }
                    @Override public void onViewCreated(@NonNull View v, Bundle b) { ((TextView) v.findViewById(R.id.label)).setText(requireArguments().getString("t")); }
                }`
            }),
            res: {
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><androidx.fragment.app.FragmentContainerView android:id="@+id/box" ${size('match_parent', '0dp')} android:layout_weight="1"/><com.google.android.material.bottomnavigation.BottomNavigationView android:id="@+id/nav" ${WRAP} app:menu="@menu/bottom"/></LinearLayout>`,
                'layout/page': `<FrameLayout ${FULL}>${TEXT('label')}</FrameLayout>`,
                'menu/bottom': '<menu><item android:id="@+id/m_home" android:title="Home"/><item android:id="@+id/m_list" android:title="List"/><item android:id="@+id/m_no" android:title="No"/></menu>'
            }
        });
        const pick = (title) => { const n = app.view('nav'); return app.send({ type: 'navItem', key: n.key, id: n.menu.find(i => i.title === title).id }); };
        const on = () => { const n = app.view('nav'); return n.menu.find(i => i.id === n.selected).title; };
        assert.equal(app.text('label'), 'list');
        assert.equal(app.screen.title, 'List');
        assert.equal(app.view('nav').menu[0].badge, '7');
        await pick('Home');
        assert.equal(app.text('label'), 'home');
        assert.equal(on(), 'Home');
        await pick('Home');
        assert.deepEqual(app.toasts, ['again Home']);
        await pick('No');
        assert.equal(on(), 'Home', 'false from the listener keeps the old item');
        await app.send({ type: 'recreate' });
        assert.equal(on(), 'Home');
        assert.equal(app.text('label'), 'home');
    });

    test('dialog fragment, alert dialog in a fragment, bottom sheet', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity implements AskDialog.Listener {
                    @Override protected void onCreate(Bundle b) { super.onCreate(b); setContentView(R.layout.activity_main); }
                    public void ask(View v) { new AskDialog().show(getSupportFragmentManager(), "ask"); }
                    public void sheet(View v) { new Sheet().show(getSupportFragmentManager(), "sheet"); }
                    @Override public void onAnswer(String s) { ((TextView) findViewById(R.id.out)).setText(s); }
                }`,
                AskDialog: `public class AskDialog extends DialogFragment {
                    interface Listener { void onAnswer(String s); }
                    @NonNull @Override public Dialog onCreateDialog(Bundle b) {
                        return new AlertDialog.Builder(requireActivity()).setTitle("Delete?").setPositiveButton("Yes", (d, w) -> ((Listener) requireActivity()).onAnswer("yes")).setNegativeButton("No", null).create();
                    }
                    @Override public void onDismiss(@NonNull DialogInterface d) { super.onDismiss(d); Log.d("K", "dismissed"); }
                }`,
                Sheet: `public class Sheet extends BottomSheetDialogFragment {
                    @Override public View onCreateView(@NonNull LayoutInflater i, ViewGroup g, Bundle b) { return i.inflate(R.layout.sheet, g, false); }
                    @Override public void onViewCreated(@NonNull View v, Bundle b) { v.findViewById(R.id.close).setOnClickListener(x -> dismiss()); }
                }`
            }),
            res: {
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><Button android:id="@+id/ask" ${WRAP} android:onClick="ask"/><Button android:id="@+id/open" ${WRAP} android:onClick="sheet"/>${TEXT('out')}</LinearLayout>`,
                'layout/sheet': `<LinearLayout ${WRAP}><Button android:id="@+id/close" ${WRAP}/></LinearLayout>`
            }
        });
        await app.tap('ask');
        assert.equal(app.screen.dialog.title, 'Delete?');
        await app.send({ type: 'recreate' });
        assert.equal(app.screen.dialog.title, 'Delete?', 'a dialog fragment comes back after a rotation');
        app.marks();
        await app.send({ type: 'dialog', button: 'positive' });
        assert.equal(app.text('out'), 'yes');
        assert.equal(app.screen.dialog, null);
        assert.deepEqual(app.marks(), ['dismissed']);
        await app.tap('open');
        assert.equal(app.screen.dialog.sheet, true);
        await app.tap('close');
        assert.equal(app.screen.dialog, null);
    });

    test('tabs with ViewPager2, a page per fragment', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        ViewPager2 pager = findViewById(R.id.pager);
                        pager.setAdapter(new Pages(this));
                        pager.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() { @Override public void onPageSelected(int p) { Log.d("K", "page " + p); } });
                        new TabLayoutMediator(findViewById(R.id.tabs), pager, (tab, p) -> tab.setText("Tab " + (p + 1))).attach();
                    }
                }`,
                Pages: `public class Pages extends FragmentStateAdapter {
                    Pages(FragmentActivity a) { super(a); }
                    @NonNull @Override public Fragment createFragment(int p) { Fragment f = new Page(); Bundle b = new Bundle(); b.putInt("p", p); f.setArguments(b); return f; }
                    @Override public int getItemCount() { return 3; }
                }`,
                Page: `public class Page extends Fragment {
                    int clicks;
                    @Override public View onCreateView(@NonNull LayoutInflater i, ViewGroup g, Bundle b) {
                        View v = i.inflate(R.layout.page, g, false);
                        Button x = v.findViewById(R.id.label);
                        x.setText("page " + getArguments().getInt("p"));
                        x.setOnClickListener(y -> x.setText("clicked " + ++clicks));
                        return v;
                    }
                }`
            }),
            res: {
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><com.google.android.material.tabs.TabLayout android:id="@+id/tabs" ${WRAP}/><androidx.viewpager2.widget.ViewPager2 android:id="@+id/pager" ${size('match_parent', '0dp')} android:layout_weight="1"/></LinearLayout>`,
                'layout/page': `<FrameLayout ${FULL}><Button android:id="@+id/label" ${WRAP}/></FrameLayout>`
            }
        });
        assert.deepEqual(app.view('tabs').tabs.map(t => t.text), ['Tab 1', 'Tab 2', 'Tab 3']);
        assert.equal(app.text('label'), 'page 0');
        await app.tap('label');
        assert.equal(app.text('label'), 'clicked 1');
        await app.send({ type: 'tab', key: app.view('tabs').key, position: 2 });
        assert.equal(app.view('pager').page, 2);
        assert.equal(app.text('label'), 'page 2');
        await app.send({ type: 'page', key: app.view('pager').key, position: 1 });
        assert.equal(app.view('tabs').selected, 1);
        assert.equal(app.text('label'), 'page 1');
        assert.deepEqual(app.marks(), ['page 0', 'page 2', 'page 1']);
        await app.send({ type: 'recreate' });
        assert.equal(app.view('pager').page, 1);
        assert.equal(app.view('tabs').selected, 1);
    });

    test('side menu with a toolbar, header and back key', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    DrawerLayout drawer;
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        Toolbar bar = findViewById(R.id.bar);
                        setSupportActionBar(bar);
                        drawer = findViewById(R.id.drawer);
                        ActionBarDrawerToggle t = new ActionBarDrawerToggle(this, drawer, bar, R.string.open, R.string.close);
                        drawer.addDrawerListener(t);
                        t.syncState();
                        NavigationView nav = findViewById(R.id.nav);
                        ((TextView) nav.getHeaderView(0).findViewById(R.id.who)).setText("Deniz");
                        nav.setNavigationItemSelectedListener(i -> { setTitle(i.getTitle()); drawer.closeDrawer(GravityCompat.START); return true; });
                        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) { @Override public void handleOnBackPressed() { Log.d("K", "back"); finish(); } });
                    }
                    @Override public boolean onCreateOptionsMenu(Menu m) { getMenuInflater().inflate(R.menu.top, m); return true; }
                    @Override public boolean onOptionsItemSelected(MenuItem i) { Log.d("K", "menu " + i.getTitle()); return true; }
                }`
            }),
            res: {
                'values/words': '<resources><string name="open">Open</string><string name="close">Close</string></resources>',
                'values/styles': '<resources><style name="AppTheme" parent="Theme.AppCompat.Light.NoActionBar"/></resources>',
                'layout/activity_main': `<androidx.drawerlayout.widget.DrawerLayout android:id="@+id/drawer" ${FULL}><LinearLayout ${FULL} android:orientation="vertical"><androidx.appcompat.widget.Toolbar android:id="@+id/bar" ${size('match_parent', '?attr/actionBarSize')}/>${TEXT('body')}</LinearLayout><com.google.android.material.navigation.NavigationView android:id="@+id/nav" ${size('wrap_content', 'match_parent')} android:layout_gravity="start" app:headerLayout="@layout/head" app:menu="@menu/side"/></androidx.drawerlayout.widget.DrawerLayout>`,
                'layout/head': `<LinearLayout ${WRAP}>${TEXT('who')}</LinearLayout>`,
                'menu/side': '<menu><group android:checkableBehavior="single"><item android:id="@+id/a" android:title="Photos" android:checked="true"/><item android:id="@+id/b" android:title="Music"/></group><item android:title="More"><menu><item android:id="@+id/c" android:title="About"/></menu></item></menu>',
                'menu/top': '<menu><item android:id="@+id/find" android:title="Find" app:showAsAction="always"/></menu>'
            }
        });
        const bar = () => app.view('bar');
        assert.equal(app.screen.actionBar.toolbar, bar().key);
        assert.ok(bar().nav, 'the menu button is shown');
        assert.deepEqual(bar().menu.map(i => i.title), ['Find']);
        await app.send({ type: 'menu', id: bar().menu[0].id });
        assert.deepEqual(app.marks(), ['menu Find']);
        await app.send({ type: 'nav', key: bar().key });
        assert.equal(app.view('drawer').open, 'start');
        assert.equal(app.text('who'), 'Deniz');
        const nav = app.view('nav');
        assert.deepEqual(nav.menu.map(i => [i.title, i.checked]), [['Photos', true], ['Music', false], ['More', false]]);
        await app.send({ type: 'navItem', key: nav.key, id: nav.menu[1].id });
        assert.equal(app.view('drawer').open, '');
        assert.equal(app.view('nav').menu[1].checked, true);
        assert.equal(app.view('nav').menu[0].checked, false);
        assert.equal(bar().attrs['app:title'], 'Music');
        await app.send({ type: 'drawer', key: app.view('drawer').key, open: 'start' });
        await app.back();
        assert.equal(app.screen.alive, true, 'back closes the side menu first');
        assert.equal(app.view('drawer').open, '');
        await app.back();
        assert.equal(app.screen.alive, false);
    });

    test('ViewModel survives a rotation, LiveData follows the lifecycle and is shared by fragments', async () => {
        const app = await start({
            java: java({
                CountModel: `public class CountModel extends ViewModel {
                    private final MutableLiveData<Integer> count = new MutableLiveData<>(0);
                    final LiveData<String> text = Transformations.map(count, n -> "count " + n);
                    void up() { count.setValue(count.getValue() + 1); }
                    void later() { new Thread(() -> count.postValue(100)).start(); }
                    @Override protected void onCleared() { Log.d("K", "cleared"); }
                }`,
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        CountModel m = new ViewModelProvider(this).get(CountModel.class);
                        m.text.observe(this, s -> ((TextView) findViewById(R.id.out)).setText(s));
                        findViewById(R.id.up).setOnClickListener(v -> m.up());
                        findViewById(R.id.later).setOnClickListener(v -> m.later());
                    }
                }`,
                TwinFragment: `public class TwinFragment extends Fragment {
                    @Override public View onCreateView(@NonNull LayoutInflater i, ViewGroup g, Bundle b) { return i.inflate(R.layout.twin, g, false); }
                    @Override public void onViewCreated(@NonNull View v, Bundle b) {
                        new ViewModelProvider(requireActivity()).get(CountModel.class).text.observe(getViewLifecycleOwner(), s -> ((TextView) v.findViewById(R.id.twin)).setText("f " + s));
                    }
                }`
            }),
            res: {
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><Button android:id="@+id/up" ${WRAP}/><Button android:id="@+id/later" ${WRAP}/>${TEXT('out')}<androidx.fragment.app.FragmentContainerView android:id="@+id/box" android:name="com.ornek.kit.TwinFragment" ${WRAP}/></LinearLayout>`,
                'layout/twin': `<FrameLayout ${WRAP}>${TEXT('twin')}</FrameLayout>`
            }
        });
        await app.tap('up');
        await app.tap('up');
        assert.equal(app.text('out'), 'count 2');
        assert.equal(app.text('twin'), 'f count 2');
        await app.send({ type: 'recreate' });
        assert.equal(app.text('out'), 'count 2');
        assert.equal(app.text('twin'), 'f count 2');
        assert.deepEqual(app.marks(), []);
        await app.tap('later');
        await app.until(a => a.text('out') === 'count 100', 'postValue');
        await app.back();
        assert.deepEqual(app.marks(), ['cleared']);
    });

    test('swipe to refresh, chips, coordinator layout with a collapsing bar, bottom sheet behaviour, ListAdapter', async () => {
        const app = await start({
            java: java({
                MainActivity: `public class MainActivity extends AppCompatActivity {
                    @Override protected void onCreate(Bundle b) {
                        super.onCreate(b);
                        setContentView(R.layout.activity_main);
                        SwipeRefreshLayout s = findViewById(R.id.swipe);
                        Words words = new Words();
                        RecyclerView list = findViewById(R.id.list);
                        list.setLayoutManager(new LinearLayoutManager(this));
                        list.setAdapter(words);
                        words.submitList(Arrays.asList("a", "b"));
                        s.setOnRefreshListener(() -> new Handler(Looper.getMainLooper()).postDelayed(() -> { words.submitList(Arrays.asList("a", "b", "c")); s.setRefreshing(false); }, 100));
                        ChipGroup g = findViewById(R.id.chips);
                        g.setOnCheckedStateChangeListener((group, ids) -> Log.d("K", "chips " + ids.size()));
                        BottomSheetBehavior<View> sheet = BottomSheetBehavior.from(findViewById(R.id.sheet));
                        sheet.addBottomSheetCallback(new BottomSheetBehavior.BottomSheetCallback() {
                            @Override public void onStateChanged(@NonNull View v, int state) { Log.d("K", "sheet " + state); }
                            @Override public void onSlide(@NonNull View v, float o) { }
                        });
                    }
                }`,
                Words: `public class Words extends ListAdapter<String, Words.Holder> {
                    Words() { super(new DiffUtil.ItemCallback<String>() {
                        @Override public boolean areItemsTheSame(@NonNull String a, @NonNull String b) { return a.equals(b); }
                        @Override public boolean areContentsTheSame(@NonNull String a, @NonNull String b) { return a.equals(b); }
                    }); }
                    static class Holder extends RecyclerView.ViewHolder { Holder(View v) { super(v); } }
                    @NonNull @Override public Holder onCreateViewHolder(@NonNull ViewGroup p, int t) { return new Holder(new TextView(p.getContext())); }
                    @Override public void onBindViewHolder(@NonNull Holder h, int p) { ((TextView) h.itemView).setText(getItem(p)); }
                }`
            }),
            res: {
                'layout/activity_main': `<androidx.coordinatorlayout.widget.CoordinatorLayout ${FULL}>
                    <com.google.android.material.appbar.AppBarLayout ${WRAP}><com.google.android.material.appbar.CollapsingToolbarLayout ${size('match_parent', '160dp')} app:title="Big" app:layout_scrollFlags="scroll|exitUntilCollapsed"><com.google.android.material.appbar.MaterialToolbar ${WRAP}/></com.google.android.material.appbar.CollapsingToolbarLayout></com.google.android.material.appbar.AppBarLayout>
                    <LinearLayout ${FULL} android:orientation="vertical" app:layout_behavior="@string/appbar_scrolling_view_behavior">
                        <com.google.android.material.chip.ChipGroup android:id="@+id/chips" ${WRAP} app:singleSelection="true"><com.google.android.material.chip.Chip android:id="@+id/c1" ${size('wrap_content', 'wrap_content')} android:checkable="true" android:text="One"/><com.google.android.material.chip.Chip android:id="@+id/c2" ${size('wrap_content', 'wrap_content')} android:checkable="true" android:text="Two"/></com.google.android.material.chip.ChipGroup>
                        <androidx.swiperefreshlayout.widget.SwipeRefreshLayout android:id="@+id/swipe" ${FULL}><androidx.recyclerview.widget.RecyclerView android:id="@+id/list" ${FULL}/></androidx.swiperefreshlayout.widget.SwipeRefreshLayout>
                    </LinearLayout>
                    <LinearLayout android:id="@+id/sheet" ${size('match_parent', '300dp')} app:layout_behavior="com.google.android.material.bottomsheet.BottomSheetBehavior" app:behavior_peekHeight="64dp"/>
                </androidx.coordinatorlayout.widget.CoordinatorLayout>`
            }
        });
        assert.deepEqual(app.warnings, []);
        assert.equal(app.view('list').itemViews.length, 2);
        await app.send({ type: 'refresh', key: app.view('swipe').key });
        assert.equal(app.view('swipe').refreshing, true);
        await app.until(a => a.view('list').itemViews.length === 3 && !a.view('swipe').refreshing, 'refresh');
        await app.tap('c1');
        await app.tap('c2');
        assert.equal(app.view('c1').attrs['android:checked'], 'false');
        assert.equal(app.view('c2').attrs['android:checked'], 'true');
        await app.send({ type: 'sheet', key: app.view('sheet').key, state: 'expanded' });
        assert.equal(app.view('sheet').attrs['lab:sheet'], 'expanded');
        assert.ok(app.marks().includes('sheet 3'));
    });
});
