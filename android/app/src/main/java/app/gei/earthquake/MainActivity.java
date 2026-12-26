package app.gei.earthquake;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Tek etkinlik: web/ klasöründeki arayüzü tam ekran WebView içinde açar. */
public class MainActivity extends Activity {
    private WebView w;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        w = new WebView(this);
        w.setBackgroundColor(0xFF0A161D);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // Bilimsel sunucuların bir kısmı CORS başlığı göndermez. Sayfa yalnızca uygulamaya gömülü dosyadır;
        // hangi sunuculara bağlanabileceğini index.html içindeki Content-Security-Policy sınırlar.
        s.setAllowUniversalAccessFromFileURLs(true);
        setContentView(w);
        w.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public void onBackPressed() {
        if (w.canGoBack()) w.goBack();
        else super.onBackPressed();
    }
}
