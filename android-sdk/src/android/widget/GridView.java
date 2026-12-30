package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabAttrs;
import com.lab.LabFormat;

public class GridView extends AbsListView {
    public static final int AUTO_FIT = -1;
    private int columns = 1;

    public GridView() { this(null, null); }
    public GridView(Context context) { this(context, null); }

    public GridView(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null) columns = a.integer("android:numColumns", 1);
    }

    public GridView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public GridView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public int getNumColumns() { return columns; }
    public void setNumColumns(int numColumns) { columns = numColumns; labAttr("android:numColumns", numColumns == AUTO_FIT ? "auto_fit" : String.valueOf(numColumns)); }
    public void setHorizontalSpacing(int spacing) { labAttr("android:horizontalSpacing", LabFormat.dp(spacing)); }
    public void setVerticalSpacing(int spacing) { labAttr("android:verticalSpacing", LabFormat.dp(spacing)); }
    public void setColumnWidth(int columnWidth) { labAttr("android:columnWidth", LabFormat.dp(columnWidth)); }
}
