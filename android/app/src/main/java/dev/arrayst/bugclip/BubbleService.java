package dev.arrayst.bugclip;

import android.app.*;
import android.content.*;
import android.os.*;
import android.graphics.PixelFormat;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.provider.Settings;
import android.view.*;
import android.widget.Button;

public final class BubbleService extends Service {
    static boolean active;
    private WindowManager manager;
    private Button bubble;
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || "STOP".equals(intent.getAction()) || !Settings.canDrawOverlays(this)) {
            stopSelf(); return START_NOT_STICKY;
        }
        if (bubble != null) return START_NOT_STICKY;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("qa", "BugClip QA 모드", NotificationManager.IMPORTANCE_LOW));
        int pi = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, ReportActivity.class).setAction(Intent.ACTION_MAIN), pi);
        PendingIntent stop = PendingIntent.getService(this, 2, new Intent(this, BubbleService.class).setAction("STOP"), pi);
        startForeground(1, new Notification.Builder(this, "qa").setSmallIcon(android.R.drawable.ic_menu_edit)
                .setContentTitle("BugClip QA 버튼 사용 중").setContentText("자동으로 화면을 캡처하거나 전송하지 않아요.")
                .setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null, "끄기", stop).build()).build());
        manager = getSystemService(WindowManager.class);
        bubble = new Button(this);
        bubble.setAllCaps(false);
        bubble.setText("버그 제보");
        bubble.setTextColor(Color.WHITE);
        bubble.setTextSize(12);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xff2346a3); bg.setCornerRadius(dp(26)); bubble.setBackground(bg);
        bubble.setOnClickListener(v -> startActivity(new Intent(this, ReportActivity.class).setAction(Intent.ACTION_MAIN)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)));
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(dp(92), dp(48),
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.END; lp.x = dp(14); lp.y = dp(90);
        try { manager.addView(bubble, lp); active = true; }
        catch (RuntimeException e) { bubble = null; stopSelf(); }
        return START_NOT_STICKY;
    }
    @Override public void onDestroy() {
        active = false;
        if (bubble != null && bubble.isAttachedToWindow()) manager.removeView(bubble);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
