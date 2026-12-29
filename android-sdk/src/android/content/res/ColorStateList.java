package android.content.res;

public class ColorStateList {
    private final int[][] states;
    private final int[] colors;

    public ColorStateList(int[][] states, int[] colors) {
        this.states = states;
        this.colors = colors;
    }

    public static ColorStateList valueOf(int color) {
        return new ColorStateList(new int[][]{{}}, new int[]{color});
    }

    /** The colour of the state list entry without conditions, else the first one. */
    public int getDefaultColor() {
        for (int i = 0; i < states.length; i++) if (states[i].length == 0) return colors[i];
        return colors.length == 0 ? 0 : colors[0];
    }
}
