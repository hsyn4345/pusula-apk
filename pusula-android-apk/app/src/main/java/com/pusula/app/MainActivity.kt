package com.pusula.app

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val pool = Executors.newCachedThreadPool()

    private data class CacheEntry(val bytes: ByteArray, val savedAt: Long)
    private val cache = ConcurrentHashMap<String, CacheEntry>()

    private fun httpGet(urlStr: String, timeoutMs: Int = 4500): ByteArray? {
        return try {
            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                )
                setRequestProperty("Accept", "application/json,text/plain,*/*")
                setRequestProperty("Accept-Language", "en-US,en;q=0.9")
            }
            val code = conn.responseCode
            val data = if (code in 200..299) conn.inputStream.use { it.readBytes() } else null
            conn.disconnect()
            if (data != null && data.isNotEmpty()) data else null
        } catch (_: Exception) {
            null
        }
    }

    private fun raceGet(urls: List<String>, timeoutMs: Int = 4500, validator: (ByteArray) -> Boolean = { true }): ByteArray? {
        if (urls.isEmpty()) return null
        if (urls.size == 1) {
            val b = httpGet(urls[0], timeoutMs)
            return if (b != null && validator(b)) b else null
        }
        val ecs = ExecutorCompletionService<ByteArray?>(pool)
        val futures = urls.map { url ->
            ecs.submit(Callable {
                val b = httpGet(url, timeoutMs)
                if (b != null && validator(b)) b else null
            })
        }
        var winner: ByteArray? = null
        val deadline = System.currentTimeMillis() + timeoutMs + 500
        for (i in futures.indices) {
            val rem = deadline - System.currentTimeMillis()
            if (rem <= 0) break
            try {
                val f = ecs.poll(rem, TimeUnit.MILLISECONDS) ?: break
                val res = f.get()
                if (res != null) {
                    winner = res
                    break
                }
            } catch (_: Exception) {}
        }
        futures.forEach { it.cancel(true) }
        return winner
    }

    private fun isValidYahooChart(bytes: ByteArray): Boolean {
        return try {
            val s = String(bytes, Charsets.UTF_8)
            s.contains("\"timestamp\"") && s.contains("\"close\"") && !s.contains("\"result\":null")
        } catch (_: Exception) {
            false
        }
    }

    private fun fetchYahooChart(sym: String, iv: String, rg: String): ByteArray? {
        val enc = URLEncoder.encode(sym, "UTF-8")
        val q = "/v8/finance/chart/$enc?interval=$iv&range=$rg&includePrePost=false"
        return raceGet(
            listOf(
                "https://query1.finance.yahoo.com$q",
                "https://query2.finance.yahoo.com$q"
            ),
            timeoutMs = 4200,
            validator = ::isValidYahooChart
        )
    }

    private fun fetchStooqFallback(sym: String): ByteArray? {
        // Convert Yahoo symbol to Stooq symbol: AAPL -> aapl.us, ^GSPC -> ^spx, GC=F -> xauusd
        val stooqSym = when {
            sym == "^GSPC" -> "^spx"
            sym == "^IXIC" -> "^ndq"
            sym == "GC=F" -> "xauusd"
            sym == "SI=F" -> "xagusd"
            sym == "TRY=X" -> "usdtry"
            sym.endsWith("=X") -> sym.removeSuffix("=X").lowercase(Locale.US)
            sym.endsWith(".IS") -> return null
            sym.endsWith("=F") -> return null
            !sym.contains(".") && !sym.startsWith("^") -> "${sym.lowercase(Locale.US)}.us"
            else -> return null
        }
        val raw = httpGet("https://stooq.com/q/d/l/?s=$stooqSym&i=d", 4200) ?: return null
        val text = String(raw, Charsets.UTF_8)
        val lines = text.trim().lines()
        if (lines.size < 3 || !lines[0].startsWith("Date,")) return null
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        val ts = JSONArray()
        val opens = JSONArray()
        val highs = JSONArray()
        val lows = JSONArray()
        val closes = JSONArray()
        val vols = JSONArray()
        var lastClose = 0.0
        var prevClose = 0.0
        var lastHigh = 0.0
        var lastLow = 0.0
        var lastVol = 0.0
        var lastTs = 0L
        val slice = if (lines.size > 365) lines.subList(lines.size - 365, lines.size) else lines.subList(1, lines.size)
        for (line in slice) {
            val p = line.split(",")
            if (p.size < 5) continue
            val d = try { fmt.parse(p[0]) } catch (_: Exception) { null } ?: continue
            val o = p[1].toDoubleOrNull() ?: continue
            val h = p[2].toDoubleOrNull() ?: continue
            val l = p[3].toDoubleOrNull() ?: continue
            val c = p[4].toDoubleOrNull() ?: continue
            val v = if (p.size > 5) p[5].toDoubleOrNull() ?: 0.0 else 0.0
            if (o <= 0 || h <= 0 || l <= 0 || c <= 0) continue
            val sec = d.time / 1000L
            ts.put(sec)
            opens.put(o)
            highs.put(h)
            lows.put(l)
            closes.put(c)
            vols.put(v)
            prevClose = lastClose
            lastClose = c
            lastHigh = h
            lastLow = l
            lastVol = v
            lastTs = sec
        }
        if (ts.length() == 0) return null
        if (prevClose <= 0) prevClose = lastClose
        val meta = JSONObject().apply {
            put("regularMarketPrice", lastClose)
            put("previousClose", prevClose)
            put("regularMarketDayHigh", lastHigh)
            put("regularMarketDayLow", lastLow)
            put("regularMarketVolume", lastVol)
            put("regularMarketTime", lastTs)
        }
        val quoteObj = JSONObject().apply {
            put("open", opens)
            put("high", highs)
            put("low", lows)
            put("close", closes)
            put("volume", vols)
        }
        val resultItem = JSONObject().apply {
            put("meta", meta)
            put("timestamp", ts)
            put("indicators", JSONObject().put("quote", JSONArray().put(quoteObj)))
        }
        val root = JSONObject().put("chart", JSONObject().put("result", JSONArray().put(resultItem)))
        return root.toString().toByteArray(Charsets.UTF_8)
    }

    private fun fetchFxFallback(sym: String): ByteArray? {
        val pair = if (sym == "TRY=X") "USDTRY" else sym.removeSuffix("=X")
        if (pair.length != 6) return null
        val base = pair.substring(0, 3)
        val quote = pair.substring(3, 6)
        val raw = httpGet("https://open.er-api.com/v6/latest/$base", 3500) ?: return null
        return try {
            val j = JSONObject(String(raw, Charsets.UTF_8))
            val rate = j.getJSONObject("rates").optDouble(quote, Double.NaN)
            if (!rate.isFinite() || rate <= 0) return null
            val nowSec = System.currentTimeMillis() / 1000L
            val ts = JSONArray().put(nowSec - 86400).put(nowSec)
            val arr = JSONArray().put(rate).put(rate)
            val vols = JSONArray().put(0).put(0)
            val meta = JSONObject().apply {
                put("regularMarketPrice", rate)
                put("previousClose", rate)
                put("regularMarketDayHigh", rate)
                put("regularMarketDayLow", rate)
                put("regularMarketVolume", 0)
                put("regularMarketTime", nowSec)
            }
            val qObj = JSONObject().apply {
                put("open", arr); put("high", arr); put("low", arr); put("close", arr); put("volume", vols)
            }
            val item = JSONObject().apply {
                put("meta", meta)
                put("timestamp", ts)
                put("indicators", JSONObject().put("quote", JSONArray().put(qObj)))
            }
            JSONObject().put("chart", JSONObject().put("result", JSONArray().put(item))).toString().toByteArray(Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    private fun handleDataRequest(id: String, tf: String, endTime: String?): WebResourceResponse {
        val cacheKey = "$id|$tf|${endTime ?: ""}"
        val ttlMs = when {
            !endTime.isNullOrBlank() -> 120_000L
            tf == "quote" || tf == "markets" -> 12_000L
            else -> 5_000L
        }
        val cached = cache[cacheKey]
        val headers = mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "no-store")
        if (cached != null && System.currentTimeMillis() - cached.savedAt < ttlMs) {
            return WebResourceResponse("application/json", "utf-8", 200, "OK", headers, ByteArrayInputStream(cached.bytes))
        }

        val body: ByteArray? = if (id.startsWith("c:")) {
            val sym = URLEncoder.encode(id.substring(2), "UTF-8")
            val et = if (!endTime.isNullOrBlank()) "&endTime=${URLEncoder.encode(endTime, "UTF-8")}" else ""
            val path = when (tf) {
                "markets" -> "/api/v3/ticker/24hr"
                "quote" -> "/api/v3/ticker/24hr?symbol=$sym"
                else -> "/api/v3/klines?symbol=$sym&interval=${URLEncoder.encode(tf, "UTF-8")}&limit=1000$et"
            }
            raceGet(
                listOf(
                    "https://data-api.binance.vision$path",
                    "https://api.binance.com$path"
                ),
                timeoutMs = 4500
            )
        } else if (id.startsWith("y:")) {
            val sym = id.substring(2)
            val iv = when (tf) {
                "1m" -> "1m"; "5m" -> "5m"; "15m" -> "15m"; "30m" -> "30m"
                "1h" -> "60m"; "4h" -> "60m"; "1d" -> "1d"; "1w" -> "1wk"
                "quote" -> "1d"
                else -> "1d"
            }
            val rg = when (tf) {
                "quote" -> "5d"
                "1m" -> "1d"; "5m" -> "5d"; "15m" -> "1mo"; "30m" -> "1mo"
                "1h" -> "6mo"; "4h" -> "1y"; "1d" -> "3y"; "1w" -> "5y"
                else -> "1mo"
            }
            fetchYahooChart(sym, iv, rg)
                ?: (if (tf != "quote" && iv != "1d") fetchYahooChart(sym, "1d", "6mo") else null)
                ?: (if (sym.endsWith("=X")) fetchFxFallback(sym) else null)
                ?: fetchStooqFallback(sym)
        } else null

        return if (body != null) {
            if (cache.size > 160) cache.clear()
            cache[cacheKey] = CacheEntry(body, System.currentTimeMillis())
            WebResourceResponse("application/json", "utf-8", 200, "OK", headers, ByteArrayInputStream(body))
        } else {
            WebResourceResponse("application/json", "utf-8", 502, "Bad Gateway", headers, ByteArrayInputStream("{}".toByteArray()))
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val uri = request.url
                if (uri.host == "appassets.androidplatform.net" && uri.path == "/data") {
                    val id = uri.getQueryParameter("id") ?: return null
                    val tf = uri.getQueryParameter("tf") ?: "1h"
                    val et = uri.getQueryParameter("endTime")
                    return handleDataRequest(id, tf, et)
                }
                return assetLoader.shouldInterceptRequest(uri)
            }
        }
        webView.webChromeClient = WebChromeClient()
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    override fun onDestroy() {
        super.onDestroy()
        pool.shutdownNow()
    }
}
