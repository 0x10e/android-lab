package android.view;

import android.content.Context;
import com.lab.LabMenu;

public class MenuInflater {
    public MenuInflater(Context context) {
    }

    public void inflate(int menuRes, Menu menu) {
        ((LabMenu) menu).inflate(menuRes);
    }
}
