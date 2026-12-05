import dgram from 'node:dgram';
import os from 'node:os';
import type { OrganizationScale } from '@all-access/protocol';

export interface DiscoveryPayloadProvider {
  (): {
    serverVersion: string;
    organizationName: string;
    scaleTier: OrganizationScale;
    httpPort: number;
    lanUrls: string[];
    roomCount: number;
  };
}

export const DISCOVERY_UDP_PORT = 4741;
export const DISCOVERY_PROBE_MAGIC = 'ALL_ACCESS_DISCOVER_V1';

/**
 * Lightweight passive UDP LAN discovery responder so Android phones, tablets,
 * and secondary consoles on the same Wi-Fi/VLAN can locate the host server zero-config.
 */
export class DiscoveryBeacon {
  private socket: dgram.Socket | null = null;
  private boundPort = 0;

  constructor(
    private readonly udpPort: number,
    private readonly getInfo: DiscoveryPayloadProvider,
  ) {}

  getBoundPort(): number {
    return this.boundPort;
  }

  start(): Promise<number> {
    return new Promise((resolve) => {
      if (this.socket) {
        resolve(this.boundPort);
        return;
      }

      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      this.socket = sock;

      sock.on('error', () => {
        // Non-fatal on restricted environments or if another process already owns 4741
        try {
          sock.close();
        } catch {
          // Ignore
        }
        if (this.socket === sock) this.socket = null;
        resolve(0);
      });

      sock.on('message', (msg, rinfo) => {
        const text = msg.toString('utf8').trim();
        if (!text.startsWith('ALL_ACCESS_DISCOVER')) return;
        const info = this.getInfo();
        const response = Buffer.from(
          JSON.stringify({
            service: 'all-access-core',
            version: info.serverVersion,
            hostname: os.hostname(),
            organizationName: info.organizationName,
            scaleTier: info.scaleTier,
            httpPort: info.httpPort,
            lanUrls: info.lanUrls,
            roomCount: info.roomCount,
          }),
          'utf8',
        );
        sock.send(response, rinfo.port, rinfo.address);
      });

      sock.bind(this.udpPort, '0.0.0.0', () => {
        try {
          sock.setBroadcast(true);
          this.boundPort = sock.address().port;
        } catch {
          this.boundPort = 0;
        }
        resolve(this.boundPort);
      });
    });
  }

  stop(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore
      }
      this.socket = null;
      this.boundPort = 0;
    }
  }
}
