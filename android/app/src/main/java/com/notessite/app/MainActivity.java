package com.notessite.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.util.regex.Pattern;

public class MainActivity extends Activity {

    private static final Pattern CODE = Pattern.compile("^[A-Za-z0-9._~-]{8,200}$");

    private WebView webView;
    private String siteUrl;
    private String siteHost;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // The black-screen protection: screenshots, screen recording and the
        // recent-apps preview all show black while this app is open.
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE);

        String url = getString(R.string.site_url).trim();
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        siteUrl = url;
        siteHost = Uri.parse(siteUrl).getHost();

        if (siteHost == null || siteUrl.contains("YOUR-SITE") || !siteUrl.startsWith("https://")) {
            TextView message = new TextView(this);
            message.setText("Setup needed: open app/src/main/res/values/config.xml and set site_url to your website address (starting with https://), then build the app again.");
            message.setGravity(Gravity.CENTER);
            message.setPadding(48, 48, 48, 48);
            setContentView(message);
            return;
        }

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " NotesSiteApp/1.0");

        CookieManager.getInstance().setAcceptCookie(true);

        webView.addJavascriptInterface(new Bridge(), "NotesApp");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                if (isSiteUrl(target)) {
                    return false;
                }
                openInBrowser(target);
                return true;
            }
        });

        if (!handleIntent(getIntent())) {
            webView.loadUrl(siteUrl + "/");
        }
    }

    private boolean isSiteUrl(Uri uri) {
        return "https".equals(uri.getScheme())
                && uri.getHost() != null
                && uri.getHost().equalsIgnoreCase(siteHost);
    }

    private void openInBrowser(Uri uri) {
        if (!"https".equals(uri.getScheme())) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {
            // No browser available: nothing to do.
        }
    }

    // Called when the phone's browser sends the person back after Google login.
    private boolean handleIntent(Intent intent) {
        if (intent == null || webView == null) {
            return false;
        }
        Uri data = intent.getData();
        if (data == null || !"notessite".equals(data.getScheme()) || !"auth".equals(data.getHost())) {
            return false;
        }
        String code = data.getQueryParameter("code");
        if (code != null && CODE.matcher(code).matches()) {
            webView.loadUrl(siteUrl + "/auth/callback?code=" + Uri.encode(code));
        } else {
            webView.loadUrl(siteUrl + "/?error=login_failed");
        }
        return true;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onPause() {
        // Saves the login secret before the browser takes over for Google login.
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    // The website calls this to open the Google login in the phone's browser.
    private class Bridge {
        @JavascriptInterface
        public void openExternal(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openInBrowser(Uri.parse(url));
                }
            });
        }
    }
}
