package com.google.android.material.badge;

import android.content.Context;

public class BadgeDrawable {
    public static final int TOP_END = 8388661;
    public static final int TOP_START = 8388659;

    private Integer number;
    private String text;
    private boolean visible = true;
    private Integer color;
    private int max = 999;

    private BadgeDrawable() {
    }

    public static BadgeDrawable create(Context context) { return new BadgeDrawable(); }
    public void setNumber(int number) { this.number = Math.max(0, number); com.lab.LabRuntime.wake(); }
    public int getNumber() { return number == null ? 0 : number; }
    public boolean hasNumber() { return number != null; }
    public void clearNumber() { number = null; }
    public void setText(String text) { this.text = text; }
    public String getText() { return text; }
    public void clearText() { text = null; }
    public void setVisible(boolean visible) { this.visible = visible; }
    public boolean isVisible() { return visible; }
    public void setMaxCharacterCount(int count) { max = (int) Math.pow(10, count - 1) - 1; }
    public void setMaxNumber(int maxNumber) { max = maxNumber; }
    public void setBackgroundColor(int color) { this.color = color; }
    public void setBadgeTextColor(int color) { }
    public void setBadgeGravity(int gravity) { }
    public void setHorizontalOffset(int px) { }
    public void setVerticalOffset(int px) { }

    /** null when hidden, "" for a plain dot. */
    public String labText() { return !visible ? null : text != null ? text : number == null ? "" : number > max ? max + "+" : String.valueOf(number); }
    public String labColor() { return color == null ? null : com.lab.LabFormat.color(color); }
}
