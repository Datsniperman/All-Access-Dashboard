import dgram from 'node:dgram';
import os from 'node:os';
import type { NdiDiscoveredSource } from '@all-access/protocol';

const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;
const NDI_SERVICE = '_ndi._tcp.local';

function encodeDnsName(name: string): Buffer {
  const labels = name.replace(/\.$/, '').split('.');
  const parts: Buffer[] = [];
  for (const label of labels) {
    const buf = Buffer.from(label, 'utf8');
    parts.push(Buffer.from([buf.length]), buf);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

/** Builds a standard mDNS PTR query packet for `_ndi._tcp.local`. */
export function buildMdnsPtrQuery(serviceName = NDI_SERVICE): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0); // Transaction ID 0 for mDNS
  header.writeUInt16BE(0, 2); // Standard query
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  const qname = encodeDnsName(serviceName);
  const qtail = Buffer.alloc(4);
  qtail.writeUInt16BE(12, 0); // QTYPE = PTR (12)
  qtail.writeUInt16BE(1, 2); // QCLASS = IN (1)
  return Buffer.concat([header, qname, qtail]);
}

function readDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = [];
  let pos = offset;
  let jumped = false;
  let endOffset = offset;
  let guard = 0;

  while (pos < buf.length && guard++ < 64) {
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) endOffset = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (!jumped) endOffset = pos + 2;
      pos = ptr;
      jumped = true;
      continue;
    }
    pos += 1;
    if (pos + len > buf.length) break;
    labels.push(buf.subarray(pos, pos + len).toString('utf8'));
    pos += len;
    if (!jumped) endOffset = pos;
  }

  return { name: labels.join('.'), nextOffset: endOffset };
}

export interface ParsedMdnsNdiRecords {
  ptrs: string[];
  srvs: Array<{ instance: string; host: string; port: number }>;
  txts: Array<{ instance: string; groups: string }>;
  ips: Array<{ host: string; ip: string }>;
}

/** Parses PTR, SRV, TXT, and A records from an mDNS response packet. */
export function parseMdnsPacket(buf: Buffer): ParsedMdnsNdiRecords {
  const out: ParsedMdnsNdiRecords = { ptrs: [], srvs: [], txts: [], ips: [] };
  if (buf.length < 12) return out;

  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  const nsCount = buf.readUInt16BE(8);
  const arCount = buf.readUInt16BE(10);

  let offset = 12;
  for (let i = 0; i < qdCount && offset < buf.length; i++) {
    const q = readDnsName(buf, offset);
    offset = q.nextOffset + 4;
  }

  const totalRecords = anCount + nsCount + arCount;
  for (let i = 0; i < totalRecords && offset + 10 <= buf.length; i++) {
    const rrName = readDnsName(buf, offset);
    offset = rrName.nextOffset;
    if (offset + 10 > buf.length) break;

    const rtype = buf.readUInt16BE(offset);
    const rdlen = buf.readUInt16BE(offset + 8);
    const rdataStart = offset + 10;
    const rdataEnd = rdataStart + rdlen;
    if (rdataEnd > buf.length) break;

    if (rtype === 12 && rrName.name.toLowerCase().includes('_ndi._tcp')) {
      const target = readDnsName(buf, rdataStart).name;
      out.ptrs.push(target);
    } else if (rtype === 33 && rdlen >= 6) {
      const port = buf.readUInt16BE(rdataStart + 4);
      const host = readDnsName(buf, rdataStart + 6).name;
      out.srvs.push({ instance: rrName.name, host, port });
    } else if (rtype === 16) {
      let p = rdataStart;
      let groups = 'Public';
      while (p < rdataEnd) {
        const l = buf[p];
        p += 1;
        if (p + l <= rdataEnd) {
          const kv = buf.subarray(p, p + l).toString('utf8');
          if (kv.toLowerCase().startsWith('groups=')) {
            groups = kv.slice(7) || 'Public';
          }
        }
        p += l;
      }
      out.txts.push({ instance: rrName.name, groups });
    } else if (rtype === 1 && rdlen === 4) {
      const ip = `${buf[rdataStart]}.${buf[rdataStart + 1]}.${buf[rdataStart + 2]}.${buf[rdataStart + 3]}`;
      out.ips.push({ host: rrName.name, ip });
    }

    offset = rdataEnd;
  }

  return out;
}

export class NdiDiscovery {
  private socket: dgram.Socket | null = null;
  private sources = new Map<string, NdiDiscoveredSource>();
  private hostIpMap = new Map<string, string>();
  private groupsByInstance = new Map<string, string>();

  constructor(private readonly onUpdate?: (sources: NdiDiscoveredSource[]) => void) {}

  getSources(): NdiDiscoveredSource[] {
    return Array.from(this.sources.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  start(): void {
    if (this.socket) return;
    try {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('message', (msg, rinfo) => {
        this.ingestPacket(msg, rinfo.address);
      });
      sock.on('error', () => {
        // Ignore multicast bind restrictions in sandboxed environments
      });
      sock.bind(MDNS_PORT, () => {
        try {
          sock.addMembership(MDNS_ADDR);
          for (const entries of Object.values(os.networkInterfaces())) {
            for (const addr of entries ?? []) {
              if (addr.family === 'IPv4' && !addr.internal) {
                try {
                  sock.addMembership(MDNS_ADDR, addr.address);
                } catch {
                  // Ignore per-interface membership issues
                }
              }
            }
          }
        } catch {
          // Ignore multicast membership error
        }
        this.scan();
      });
      this.socket = sock;
    } catch {
      // Ignore bind failure
    }
  }

  scan(): void {
    const query = buildMdnsPtrQuery(NDI_SERVICE);
    if (this.socket) {
      try {
        this.socket.send(query, MDNS_PORT, MDNS_ADDR);
        return;
      } catch {
        // Fall through to ephemeral sender
      }
    }
    try {
      const tmp = dgram.createSocket('udp4');
      tmp.send(query, MDNS_PORT, MDNS_ADDR, () => tmp.close());
    } catch {
      // Ignore
    }
  }

  ingestPacket(buf: Buffer, fallbackIp: string): void {
    const parsed = parseMdnsPacket(buf);
    let changed = false;

    for (const ipRec of parsed.ips) {
      this.hostIpMap.set(ipRec.host.toLowerCase(), ipRec.ip);
    }
    for (const txt of parsed.txts) {
      this.groupsByInstance.set(txt.instance.toLowerCase(), txt.groups);
    }

    const now = Date.now();
    for (const srv of parsed.srvs) {
      if (!srv.instance.toLowerCase().includes('_ndi._tcp')) continue;
      const cleanName = srv.instance.replace(/\._ndi\.?_tcp\.local\.?$/i, '');
      const ip = this.hostIpMap.get(srv.host.toLowerCase()) ?? fallbackIp;
      const groups = this.groupsByInstance.get(srv.instance.toLowerCase()) ?? 'Public';
      const id = `ndi:${cleanName}`;
      this.sources.set(id, {
        id,
        name: cleanName,
        host: srv.host,
        ip,
        port: srv.port,
        groups,
        lastSeenMs: now,
      });
      changed = true;
    }

    for (const ptr of parsed.ptrs) {
      const cleanName = ptr.replace(/\._ndi\.?_tcp\.local\.?$/i, '');
      const id = `ndi:${cleanName}`;
      if (!this.sources.has(id)) {
        this.sources.set(id, {
          id,
          name: cleanName,
          host: fallbackIp,
          ip: fallbackIp,
          port: 5961,
          groups: 'Public',
          lastSeenMs: now,
        });
        changed = true;
      }
    }

    if (changed) {
      this.onUpdate?.(this.getSources());
    }
  }

  stop(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore
      }
      this.socket = null;
    }
  }
}
