package com.celularinbox;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * App Celular Inbox - WebView wrapper para o servidor local.
 * Abre a pagina do celular-inbox em tela cheia.
 * Suporta auto-update: baixa APK do PC e abre o instalador.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "celularinbox";
    private static final String KEY_URL = "server_url";
    private static final String DEFAULT_URL = "http://192.168.3.12:8099";

    private WebView web;
    private SharedPreferences prefs;
    private LinearLayout painel;
    private EditText inputUrl;
    private TextView aviso;

    // Seletor de arquivos do <input type=file>
    private static final int PEDIDO_ARQUIVO = 4242;
    private ValueCallback<Uri[]> arquivoPedido;

    // Auto-update
    private DownloadManager downloads;
    private long baixando = -1;
    private BroadcastReceiver fimDownload;
    private final Handler ui = new Handler(Looper.getMainLooper());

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

        web.addJavascriptInterface(new Ponte(), "CelularInbox");

        // Download manager para auto-update
        downloads = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        fimDownload = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(i.getAction())) return;
                long id = i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id != baixando) return;
                baixando = -1;
                android.net.Uri apk = null;
                try { apk = downloads.getUriForDownloadedFile(id); } catch (Exception e) {}
                if (apk == null) { avisarJs("Nao consegui baixar. Tente de novo."); return; }
                instalar(apk);
            }
        };
        IntentFilter filtro = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(fimDownload, filtro, Context.RECEIVER_EXPORTED);
        else registerReceiver(fimDownload, filtro);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, android.webkit.WebResourceRequest pedido,
                                        android.webkit.WebResourceError erro) {
                // so derruba pra tela de config se a propria pagina falhou,
                // nao quando um icone ou um fetch qualquer deu 404
                if (pedido != null && pedido.isForMainFrame()) {
                    mostrarConfig("Nao consegui conectar em " + pedido.getUrl().getHost()
                            + ". Confira o IP e se o servidor esta rodando no notebook.");
                }
            }
        });

        // Sem isto o WebView nao abre a galeria/arquivos: o botao "Escolher arquivos" nao faz nada.
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> resultado,
                                             FileChooserParams params) {
                if (arquivoPedido != null) arquivoPedido.onReceiveValue(null);
                arquivoPedido = resultado;
                try {
                    Intent escolher = new Intent(Intent.ACTION_GET_CONTENT);
                    escolher.addCategory(Intent.CATEGORY_OPENABLE);
                    escolher.setType(params.getAcceptTypes() != null && params.getAcceptTypes().length > 0
                            && params.getAcceptTypes()[0] != null && !params.getAcceptTypes()[0].isEmpty()
                            ? params.getAcceptTypes()[0] : "*/*");
                    if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        escolher.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    }
                    startActivityForResult(Intent.createChooser(escolher, "Escolher arquivo"), PEDIDO_ARQUIVO);
                    return true;
                } catch (Exception e) {
                    arquivoPedido = null;
                    avisarJs("Nao consegui abrir o seletor de arquivos: " + e.getMessage());
                    return false;
                }
            }
        });

        // Layout principal
        android.widget.FrameLayout raiz = new android.widget.FrameLayout(this);
        raiz.setBackgroundColor(0xFF0B0D12);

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
        dica.setText("O notebook precisa estar ligado e o servidor rodando.\nUse http://192.168.3.12:8099");        dica.setTextColor(0xFF4B5766);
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
        if (msg == null) return;
        // um TextView so: antes cada erro empilhava uma linha nova na tela
        if (aviso == null) {
            aviso = new TextView(this);
            aviso.setTextColor(0xFFFFB4B4);
            aviso.setTextSize(12);
            android.widget.LinearLayout.LayoutParams lp = new android.widget.LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(16);
            painel.addView(aviso, lp);
        }
        aviso.setText(msg);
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

    // ---- Auto-update: baixa APK do PC e abre o instalador ----
    private void baixarAtualizacao(String url) {
        if (downloads == null) { avisarJs("Sem gerenciador de download neste aparelho"); return; }
        if (baixando != -1) { avisarJs("Ja estou baixando..."); return; }
        try {
            DownloadManager.Request pedido = new DownloadManager.Request(android.net.Uri.parse(url));
            pedido.setTitle("Celular Inbox - Atualizacao");
            pedido.setDescription("Baixando a versao nova");
            pedido.setMimeType("application/vnd.android.package-archive");
            // a barra de progresso aparece dentro do proprio app (na pagina), nao no aviso do sistema
            pedido.setNotificationVisibility(DownloadManager.Request.VISIBILITY_HIDDEN);
            java.io.File pasta = getExternalFilesDir(null);
            if (pasta != null && pasta.isDirectory()) {
                java.io.File[] velhos = pasta.listFiles();
                if (velhos != null) for (java.io.File f : velhos) {
                    if (f.getName().startsWith("CelularInbox-atualizacao")) f.delete();
                }
            }
            pedido.setDestinationInExternalFilesDir(this, null,
                    "CelularInbox-atualizacao-" + System.currentTimeMillis() + ".apk");
            baixando = downloads.enqueue(pedido);
            avisarJs("Baixando a atualizacao...");
            acompanhar();
        } catch (Exception e) {
            baixando = -1;
            avisarJs("Nao consegui baixar: " + e.getMessage());
        }
    }

    private void acompanhar() {
        final long id = baixando;
        ui.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (baixando != id) return;
                android.database.Cursor c = null;
                try {
                    c = downloads.query(new DownloadManager.Query().setFilterById(id));
                    if (c != null && c.moveToFirst()) {
                        int total = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                        int feito = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                        int pct = total > 0 ? (int) (feito * 100L / total) : -1;
                        String txt = pct >= 0 ? "Baixando... " + pct + "%" : "Baixando...";
                        avisarJs(txt);
                    }
                } catch (Exception e) {
                } finally {
                    if (c != null) c.close();
                }
                ui.postDelayed(this, 400);
            }
        }, 400);
    }

    private void instalar(android.net.Uri apk) {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            avisarJs("Libere a instalacao para o Celular Inbox e toque em atualizar de novo");
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        android.net.Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                avisarJs("Abra as permissoes do app e libere a instalacao");
            }
            return;
        }
        avisarJs("Confirme a instalacao na tela do Android");
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(apk, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); }
        catch (Exception e) { avisarJs("Nao consegui abrir o instalador: " + e.getMessage()); }
    }

    private void avisarJs(final String txt) {
        if (web == null) return;
        final String js = "window.celularInboxAviso && window.celularInboxAviso(" + org.json.JSONObject.quote(txt) + ")";
        ui.post(new Runnable() {
            @Override
            public void run() { try { web.evaluateJavascript(js, null); } catch (Exception e) {} }
        });
    }

    private class Ponte {
        @JavascriptInterface
        public void atualizar(final String url) {
            if (url == null || !url.startsWith("http")) return;
            ui.post(new Runnable() {
                @Override
                public void run() { baixarAtualizacao(url); }
            });
        }

        @JavascriptInterface
        public String versao() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return "?"; }
        }
    }

    @Override
    protected void onActivityResult(int codigo, int resultado, Intent dados) {
        if (codigo == PEDIDO_ARQUIVO) {
            Uri[] urls = null;
            if (resultado == RESULT_OK && dados != null) {
                if (dados.getClipData() != null) {
                    android.content.ClipData itens = dados.getClipData();
                    urls = new Uri[itens.getItemCount()];
                    for (int i = 0; i < itens.getItemCount(); i++) urls[i] = itens.getItemAt(i).getUri();
                } else if (dados.getData() != null) {
                    urls = new Uri[]{ dados.getData() };
                }
            }
            if (arquivoPedido != null) {
                arquivoPedido.onReceiveValue(urls);
                arquivoPedido = null;
            }
            return;
        }
        super.onActivityResult(codigo, resultado, dados);
    }

    @Override
    public void onBackPressed() {
        if (web.getVisibility() == View.VISIBLE && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onDestroy() {
        try { if (fimDownload != null) unregisterReceiver(fimDownload); } catch (Exception e) {}
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
