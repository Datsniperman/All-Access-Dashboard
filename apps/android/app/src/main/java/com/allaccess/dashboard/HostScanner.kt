package com.allaccess.dashboard

import android.content.Context
import android.net.wifi.WifiManager
import android.os.SystemClock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

data class DiscoveredHost(
    val url: String,
    val service: String,
    val version: String,
    val hostname: String,
    val organizationName: String,
    val scaleTier: String,
    val httpPort: Int,
    val roomCount: Int,
    val latencyMs: Long,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("url", url)
        put("service", service)
        put("version", version)
        put("hostname", hostname)
        put("organizationName", organizationName)
        put("scaleTier", scaleTier)
        put("httpPort", httpPort)
        put("roomCount", roomCount)
        put("latencyMs", latencyMs)
    }
}

/**
 * Discovers All Access Core Servers on the active Wi-Fi/Ethernet LAN using:
 * 1. UDP broadcast beacon (`ALL_ACCESS_DISCOVER_V1` -> port 4741) across global + subnet broadcasts
 * 2. Parallel HTTP `/api/discovery` fallback across local IPv4 `/24` interfaces (handles AP-isolated church Wi-Fi)
 * 3. Direct Android Emulator host bridge probe (`10.0.2.2:4740`)
 */
object HostScanner {
    private const val DISCOVERY_UDP_PORT = 4741
    private const val DEFAULT_HTTP_PORT = 4740
    private const val PROBE_MAGIC = "ALL_ACCESS_DISCOVER_V1"

    suspend fun scanNetwork(context: Context): JSONArray = withContext(Dispatchers.IO) {
        val discovered = ConcurrentHashMap<String, DiscoveredHost>()
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val multicastLock = runCatching {
            wifi?.createMulticastLock("AllAccessHostScan")?.apply {
                setReferenceCounted(false)
                acquire()
            }
        }.getOrNull()

        try {
            val localCidrs = collectLocalIpv4Interfaces()

            // Run UDP broadcast discovery + direct known candidates in parallel first
            coroutineScope {
                val udpJob = async {
                    discoverViaUdp(localCidrs.mapNotNull { it.broadcast }, discovered)
                }
                val emulatorProbe = async {
                    probeHttpEndpoint("http://10.0.2.2:$DEFAULT_HTTP_PORT")?.let {
                        discovered[it.url] = it
                    }
                }
                udpJob.await()
                emulatorProbe.await()
            }

            // If UDP was blocked by multicast filtering on enterprise Wi-Fi, scan active /24 subnets cleanly
            if (discovered.isEmpty()) {
                val candidates = linkedSetOf<String>()
                for (iface in localCidrs) {
                    val octets = iface.address.split('.')
                    if (octets.size == 4) {
                        val prefix = "${octets[0]}.${octets[1]}.${octets[2]}"
                        for (host in 1..254) {
                            val ip = "$prefix.$host"
                            if (ip != iface.address) {
                                candidates.add("http://$ip:$DEFAULT_HTTP_PORT")
                            }
                        }
                    }
                }

                val semaphore = Semaphore(28)
                coroutineScope {
                    candidates.map { candidate ->
                        async {
                            semaphore.withPermit {
                                probeHttpEndpoint(candidate, timeoutMs = 260)?.let {
                                    discovered[it.url] = it
                                }
                            }
                        }
                    }.awaitAll()
                }
            }
        } finally {
            runCatching {
                if (multicastLock?.isHeld == true) multicastLock.release()
            }
        }

        val sorted = discovered.values.sortedWith(
            compareBy<DiscoveredHost>({ it.latencyMs }, { it.organizationName.lowercase() })
        )
        JSONArray().apply {
            sorted.forEach { put(it.toJson()) }
        }
    }

    private fun discoverViaUdp(
        subnetBroadcasts: List<InetAddress>,
        out: MutableMap<String, DiscoveredHost>,
    ) {
        val targets = linkedSetOf<InetAddress>().apply {
            add(InetAddress.getByName("255.255.255.255"))
            addAll(subnetBroadcasts)
        }

        var socket: DatagramSocket? = null
        try {
            socket = DatagramSocket().apply {
                broadcast = true
                soTimeout = 220
            }
            val payload = PROBE_MAGIC.toByteArray(Charsets.UTF_8)
            for (target in targets) {
                runCatching {
                    socket.send(DatagramPacket(payload, payload.size, target, DISCOVERY_UDP_PORT))
                }
            }

            val deadline = SystemClock.elapsedRealtime() + 850L
            val recvBuf = ByteArray(2048)
            while (SystemClock.elapsedRealtime() < deadline) {
                try {
                    val pkt = DatagramPacket(recvBuf, recvBuf.size)
                    val sendStart = SystemClock.elapsedRealtime()
                    socket.receive(pkt)
                    val body = String(pkt.data, 0, pkt.length, Charsets.UTF_8)
                    val json = JSONObject(body)
                    if (json.optString("service") != "all-access-core") continue

                    val senderIp = pkt.address?.hostAddress ?: continue
                    val httpPort = json.optInt("httpPort", DEFAULT_HTTP_PORT)
                    val url = "http://$senderIp:$httpPort"
                    val elapsed = (SystemClock.elapsedRealtime() - sendStart).coerceAtLeast(1L)
                    out[url] = DiscoveredHost(
                        url = url,
                        service = "all-access-core",
                        version = json.optString("version", "1.0.0"),
                        hostname = json.optString("hostname", senderIp),
                        organizationName = json.optString("organizationName", "All Access Core"),
                        scaleTier = json.optString("scaleTier", "medium"),
                        httpPort = httpPort,
                        roomCount = json.optInt("roomCount", 1),
                        latencyMs = elapsed,
                    )
                } catch (_: SocketTimeoutException) {
                    // Continue until deadline
                } catch (_: Exception) {
                    // Ignore malformed packet
                }
            }
        } catch (_: Exception) {
            // Network restricted
        } finally {
            runCatching { socket?.close() }
        }
    }

    fun probeHttpEndpoint(baseUrl: String, timeoutMs: Int = 550): DiscoveredHost? {
        val started = SystemClock.elapsedRealtime()
        var conn: HttpURLConnection? = null
        return try {
            val clean = baseUrl.trim().trimEnd('/')
            conn = (URL("$clean/api/discovery").openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                requestMethod = "GET"
            }
            if (conn.responseCode !in 200..299) return null
            val raw = conn.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(raw)
            if (json.optString("service") != "all-access-core") return null
            val roomsCount = json.optInt("roomCount", json.optJSONArray("rooms")?.length() ?: 1)
            val port = json.optInt("httpPort", DEFAULT_HTTP_PORT)
            DiscoveredHost(
                url = clean,
                service = "all-access-core",
                version = json.optString("version", "1.0.0"),
                hostname = json.optString("hostname", clean),
                organizationName = json.optString("organizationName", "All Access Core"),
                scaleTier = json.optString("scaleTier", "medium"),
                httpPort = port,
                roomCount = roomsCount,
                latencyMs = (SystemClock.elapsedRealtime() - started).coerceAtLeast(1L),
            )
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private data class LocalIface(val address: String, val broadcast: InetAddress?)

    private fun collectLocalIpv4Interfaces(): List<LocalIface> {
        val result = mutableListOf<LocalIface>()
        runCatching {
            val ifaces = NetworkInterface.getNetworkInterfaces() ?: return result
            while (ifaces.hasMoreElements()) {
                val iface = ifaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                for (ifaceAddr in iface.interfaceAddresses) {
                    val addr = ifaceAddr.address
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        result.add(
                            LocalIface(
                                address = addr.hostAddress ?: continue,
                                broadcast = ifaceAddr.broadcast,
                            )
                        )
                    }
                }
            }
        }
        return result
    }
}
