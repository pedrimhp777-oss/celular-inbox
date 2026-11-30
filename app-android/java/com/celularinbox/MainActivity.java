package com.celularinbox;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * App Celular Inbox - WebView wrapper para o servidor local.
 * Abre a pagina do celular-inbox no navegador interno.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "celularinbox";
    private static final String KEY_URL = "server_url";
    private static final String DEFAULT_URL = "http://192.168.3.12:8099";

    private WebView web;
    private SharedPreferences prefs;
    private LinearLayout painel;
    private EditText inputUrl;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);

        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0D12);
        WebSettings cfg = web.getSettings();
        cfg.setJavaScriptEnabled(true);
        cfg.setDomStorageEnabled(true);
        cfg.setDatabaseEnabled(true);
        cfg.setSupportZoom(false);
        cfg.setBuiltInZoomControls(false);
        cfg.setCacheMode(WebSettings.LOAD_NO_CACHE);
        cfg.setLoadWithOverviewMode(false);
        cfg.setUseWideViewPort(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, int errorCode, String description, String url) {
                // Se nao conseguir conectar, mostra a tela de configuracao
                mostrarConfig("Nao consegui conectar. Verifique o IP e se o servidor esta rodando.");
            }
        });

        // Layout principal
        android.widget.FrameLayout raiz = new android.widget.FrameLayout(this);
        raiz.setBackgroundColor(0xFF0B0D12);

        // Painel de configuracao (inicial)
        painel = new LinearLayout(this);
        painel.setOrientation(LinearLayout.VERTICAL);
        painel.setPadding(dp(24), dp(40), dp(24), dp(24));
        painel.setBackgroundColor(0xFF0B0D12);

        TextView titulo = new TextView(this);
        titulo.setText("Celular Inbox");
        titulo.setTextColor(0xFFE6E8EC);
        titulo.setTextSize(24);
        titulo.setTypeface(null, android.graphics.Typeface.BOLD);
        painel.addView(titulo);

        TextView sub = new TextView(this);
        sub.setText("Digite o endereco do servidor no notebook");
        sub.setTextColor(0xFF8A94A3);
        sub.setTextSize(14);
        android.widget.LinearLayout.LayoutParams lpSub = new android.widget.LinearLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.WRAP_CONTENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
        lpSub.topMargin = dp(8);
        painel.addView(sub, lpSub);

        inputUrl = new EditText(this);
        inputUrl.setText(prefs.getString(KEY_URL, DEFAULT_URL));
        inputUrl.setTextColor(0xFFE6E8EC);
        inputUrl.setHintTextColor(0xFF4B5766);
        inputUrl.setHint("http://192.168.x.x:8099");
        inputUrl.setBackgroundColor(0xFF141A24);
        inputUrl.setPadding(dp(12), dp(12), dp(12), dp(12));
        android.widget.LinearLayout.LayoutParams lpInput = new android.widget.LinearLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
        lpInput.topMargin = dp(16);
        painel.addView(inputUrl, lpInput);

        Button btnConectar = new Button(this);
        btnConectar.setText("Conectar");
        btnConectar.setTextColor(0xFFFFFFFF);
        btnConectar.setBackgroundColor(0xFF2F6DF6);
        btnConectar.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String url = inputUrl.getText().toString().trim();
                if (url.isEmpty()) { url = DEFAULT_URL; }
                if (!url.startsWith("http")) { url = "http://" + url; }
                prefs.edit().putString(KEY_URL, url).apply();
                painel.setVisibility(View.GONE);
                web.setVisibility(View.VISIBLE);
                web.loadUrl(url);
            }
        });
        android.widget.LinearLayout.LayoutParams lpBtn = new android.widget.LinearLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, dp(48));
        lpBtn.topMargin = dp(16);
        painel.addView(btnConectar, lpBtn);

        TextView dica = new TextView(this);
        dica.setText("O notebook precisa estar ligado e o servidor rodando.\nUse http://192.168.3.12:8099");
        dica.setTextColor(0xFF4B5766);
        dica.setTextSize(11);
        dica.setGravity(android.view.Gravity.CENTER);
        android.widget.LinearLayout.LayoutParams lpDica = new android.widget.LinearLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
        lpDica.topMargin = dp(16);
        painel.addView(dica, lpDica);

        raiz.addView(painel, new android.widget.FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        raiz.addView(web, new android.widget.FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));

        // Se ja tem URL salva, conecta direto
        String urlSalva = prefs.getString(KEY_URL, "");
        if (!urlSalva.isEmpty()) {
            painel.setVisibility(View.GONE);
            web.setVisibility(View.VISIBLE);
            web.loadUrl(urlSalva);
        } else {
            web.setVisibility(View.GONE);
        }

        setContentView(raiz);
        telaCheia();
    }

    private void mostrarConfig(String msg) {
        painel.setVisibility(View.VISIBLE);
        web.setVisibility(View.GONE);
        if (msg != null) {
            TextView t = new TextView(this);
            t.setText(msg);
            t.setTextColor(0xFFFFB4B4);
            t.setTextSize(12);
            painel.addView(t, 1);
        }
    }

    private void telaCheia() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        }
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    public void onBackPressed() {
        if (web.getVisibility() == View.VISIBLE && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
