package com.pusula.app

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val networkExecutor = Executors.newFixedThreadPool(4)

    private val allowedHosts = setOf(
        "query1.finance.yahoo.com",
        "query2.finance.yahoo.com",
        "api.binance.com",
        "data-api.binance.vision",
        "api.coingecko.com",
        "api.alternative.me",
        "open.er-api.com"
    )

    inner class MarketBridge {
        @JavascriptInterface
        fun fetchAsync(reqId: String, urlStr: String) {
            networkExecutor.execute {
                try {
                    val parsed = URL(urlStr)
                    if (parsed.protocol != "https" || parsed.host !in allowedHosts) {
                        sendResult(reqId, false, "Host izinli değil")
                        return@execute
                    }
                    val conn = (parsed.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 5500
                        readTimeout = 5500
                        setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36")
                        setRequestProperty("Accept", "application/json")
                    }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                    conn.disconnect()
                    if (code in 200..299) {
                        sendResult(reqId, true, body)
                    } else {
                        sendResult(reqId, false, "HTTP $code")
                    }
                } catch (e: Exception) {
                    sendResult(reqId, false, e.message ?: "Bağlantı hatası")
                }
            }
        }

        private fun sendResult(reqId: String, ok: Boolean, payload: String) {
            val safeId = JSONObject.quote(reqId)
            val safePayload = JSONObject.quote(payload)
            webView.post {
                webView.evaluateJavascript(
                    "window.__pusulaNativeResult && window.__pusulaNativeResult($safeId, $ok, $safePayload);",
                    null
                )
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = true
            allowContentAccess = true
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.addJavascriptInterface(MarketBridge(), "AndroidMarketBridge")
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()
        webView.loadUrl("file:///android_asset/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    override fun onDestroy() {
        networkExecutor.shutdownNow()
        super.onDestroy()
    }
}
