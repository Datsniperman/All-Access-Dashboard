package com.allaccess.dashboard

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.webkit.WebViewAssetLoader
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import androidx.window.layout.WindowLayoutInfo
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var offlineBanner: LinearLayout
    private lateinit var offlineText: TextView
    private lateinit var assetLoader: WebViewAssetLoader
    private var scanJob: Job? = null

    @Volatile
    private var latestFoldJson: String =
        """{"hingeState":"none","orientation":"none","left":0,"top":0,"right":0,"bottom":0}"""

    private val prefs by lazy {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        assetLoader = WebViewAssetLoader.Builder()
            .setHttpAllowed(true)
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#05070C"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#05070C"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }

            addJavascriptInterface(AndroidBridge(), "AllAccessAndroid")

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest,
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    offlineBanner.visibility = View.GONE
                    pushFoldStateToWeb()
                }
            }
        }

        offlineBanner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#CC0F172A"))
            setPadding(32, 20, 32, 20)
            visibility = View.GONE
        }
        offlineText = TextView(this).apply {
            text = getString(R.string.scanning_network)
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 12f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val rescanBtn = Button(this).apply {
            text = getString(R.string.scan_lan)
            setTextColor(Color.parseColor("#030712"))
            setBackgroundColor(Color.parseColor("#38BDF8"))
            textSize = 11f
            setOnClickListener { triggerLanScan() }
        }
        offlineBanner.addView(offlineText)
        offlineBanner.addView(rescanBtn)

        root.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            )
        )
        root.addView(
            offlineBanner,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM,
            )
        )

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        observeFoldPosture()
        loadInitialDashboard()
        triggerLanScan()
    }

    private fun loadInitialDashboard() {
        // Serve the ultra-fast bundled React SPA directly from local assets via HTTP AssetLoader
        // so LAN http://<ip>:4740 API + WebSocket traffic never hits mixed-content blocks.
        webView.loadUrl(BUNDLED_ENTRY_URL)
    }

    private fun observeFoldPosture() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                WindowInfoTracker.getOrCreate(this@MainActivity)
                    .windowLayoutInfo(this@MainActivity)
                    .collect { layoutInfo ->
                        updateFoldPosture(layoutInfo)
                    }
            }
        }
    }

    private fun updateFoldPosture(layoutInfo: WindowLayoutInfo) {
        val hinge = layoutInfo.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        val obj = JSONObject()
        if (hinge == null) {
            obj.put("hingeState", "none")
            obj.put("orientation", "none")
            obj.put("left", 0)
            obj.put("top", 0)
            obj.put("right", 0)
            obj.put("bottom", 0)
        } else {
            val bounds = hinge.bounds
            obj.put(
                "hingeState",
                when (hinge.state) {
                    FoldingFeature.State.HALF_OPENED -> "half-opened"
                    FoldingFeature.State.FLAT -> "flat"
                    else -> "none"
                }
            )
            obj.put(
                "orientation",
                when (hinge.orientation) {
                    FoldingFeature.Orientation.HORIZONTAL -> "horizontal"
                    FoldingFeature.Orientation.VERTICAL -> "vertical"
                    else -> "none"
                }
            )
            obj.put("left", (bounds.left / density).toInt())
            obj.put("top", (bounds.top / density).toInt())
            obj.put("right", (bounds.right / density).toInt())
            obj.put("bottom", (bounds.bottom / density).toInt())
        }
        latestFoldJson = obj.toString()
        pushFoldStateToWeb()
    }

    private fun pushFoldStateToWeb() {
        val escaped = JSONObject.quote(latestFoldJson)
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__ALL_ACCESS_ON_FOLD_CHANGE__ && window.__ALL_ACCESS_ON_FOLD_CHANGE__($escaped);",
                null
            )
        }
    }

    private fun triggerLanScan() {
        scanJob?.cancel()
        scanJob = lifecycleScope.launch {
            val hostsJson = HostScanner.scanNetwork(applicationContext).toString()
            val quoted = JSONObject.quote(hostsJson)
            webView.evaluateJavascript(
                "window.__ALL_ACCESS_ON_HOST_DISCOVERED__ && window.__ALL_ACCESS_ON_HOST_DISCOVERED__($quoted);",
                null
            )
        }
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface("AllAccessAndroid")
        webView.destroy()
        super.onDestroy()
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun getHostUrl(): String = prefs.getString(KEY_HOST_URL, "") ?: ""

        @JavascriptInterface
        fun setHostUrl(url: String) {
            prefs.edit().putString(KEY_HOST_URL, url.trim().trimEnd('/')).apply()
        }

        @JavascriptInterface
        fun scanNetwork() {
            triggerLanScan()
        }

        @JavascriptInterface
        fun openHostConnect() {
            triggerLanScan()
        }

        @JavascriptInterface
        fun getFoldPosture(): String = latestFoldJson

        @JavascriptInterface
        fun keepScreenAwake(enabled: Boolean) {
            runOnUiThread {
                if (enabled) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }
    }

    companion object {
        private const val PREFS_NAME = "all_access_android_prefs"
        private const val KEY_HOST_URL = "host_url"
        private const val BUNDLED_ENTRY_URL =
            "http://appassets.androidplatform.net/index.html"
    }
}
