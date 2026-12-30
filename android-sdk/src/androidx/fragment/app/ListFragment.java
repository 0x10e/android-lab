package androidx.fragment.app;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ListAdapter;
import android.widget.ListView;

public class ListFragment extends Fragment {
    private ListAdapter adapter;
    private ListView list;

    @Override
    public View onCreateView(LayoutInflater inflater, ViewGroup container, Bundle savedInstanceState) {
        ListView v = new ListView(requireContext());
        v.setId(android.R.id.list);
        v.setLayoutParams(new ViewGroup.LayoutParams(-1, -1));
        return v;
    }

    @Override
    public void onViewCreated(View view, Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        list = view instanceof ListView ? (ListView) view : view.findViewById(android.R.id.list);
        if (list == null) throw new RuntimeException("Your content must have a ListView whose id attribute is 'android.R.id.list'");
        list.setOnItemClickListener((p, v, position, id) -> onListItemClick(list, v, position, id));
        if (adapter != null) list.setAdapter(adapter);
    }

    public void onListItemClick(ListView l, View v, int position, long id) { }

    public void setListAdapter(ListAdapter adapter) {
        this.adapter = adapter;
        if (list != null) list.setAdapter(adapter);
    }

    public ListAdapter getListAdapter() { return adapter; }
    public ListView getListView() { return list; }
}
