import dgram from 'node:dgram';

function padOscString(str: string): Buffer {
  const raw = Buffer.from(`${str}\0`, 'utf8');
  const rem = raw.length % 4;
  if (rem === 0) return raw;
  return Buffer.concat([raw, Buffer.alloc(4 - rem)]);
}

/** Encodes a standard Open Sound Control (OSC 1.0) UDP datagram packet. */
export function encodeOscPacket(
  address: string,
  args: Array<string | number>,
): Buffer {
  const parts: Buffer[] = [padOscString(address)];
  let typeTag = ',';
  const argBuffers: Buffer[] = [];

  for (const arg of args) {
    if (typeof arg === 'number') {
      if (Number.isInteger(arg)) {
        typeTag += 'i';
        const b = Buffer.alloc(4);
        b.writeInt32BE(arg, 0);
        argBuffers.push(b);
      } else {
        typeTag += 'f';
        const b = Buffer.alloc(4);
        b.writeFloatBE(arg, 0);
        argBuffers.push(b);
      }
    } else {
      typeTag += 's';
      argBuffers.push(padOscString(arg));
    }
  }

  parts.push(padOscString(typeTag));
  parts.push(...argBuffers);
  return Buffer.concat(parts);
}

/** Decodes an inbound OSC address and basic arguments from a UDP buffer. */
export function decodeOscPacket(buf: Buffer): { address: string; args: Array<string | number> } | null {
  const nullIdx = buf.indexOf(0);
  if (nullIdx <= 0) return null;
  const address = buf.subarray(0, nullIdx).toString('utf8');
  if (!address.startsWith('/')) return null;

  let offset = Math.ceil((nullIdx + 1) / 4) * 4;
  if (offset >= buf.length) return { address, args: [] };

  const tagEnd = buf.indexOf(0, offset);
  if (tagEnd < 0) return { address, args: [] };
  const tags = buf.subarray(offset, tagEnd).toString('utf8');
  offset = Math.ceil((tagEnd + 1) / 4) * 4;

  const args: Array<string | number> = [];
  for (const tag of tags.slice(1)) {
    if (tag === 'i' && offset + 4 <= buf.length) {
      args.push(buf.readInt32BE(offset));
      offset += 4;
    } else if (tag === 'f' && offset + 4 <= buf.length) {
      args.push(buf.readFloatBE(offset));
      offset += 4;
    } else if (tag === 's' && offset < buf.length) {
      const sEnd = buf.indexOf(0, offset);
      if (sEnd < 0) break;
      args.push(buf.subarray(offset, sEnd).toString('utf8'));
      offset = Math.ceil((sEnd + 1) / 4) * 4;
    }
  }

  return { address, args };
}

export class OscEngine {
  private socket: dgram.Socket | null = null;
  private recentInbound: Array<{ ts: number; address: string; args: Array<string | number> }> = [];

  startListener(port: number, onPacket?: (address: string, args: Array<string | number>) => void): void {
    if (this.socket) return;
    try {
      const sock = dgram.createSocket('udp4');
      sock.on('message', (msg) => {
        const parsed = decodeOscPacket(msg);
        if (parsed) {
          this.recentInbound = [{ ts: Date.now(), ...parsed }, ...this.recentInbound].slice(0, 20);
          onPacket?.(parsed.address, parsed.args);
        }
      });
      sock.on('error', () => {
        // Ignore port bind conflicts in parallel test runs
      });
      sock.bind(port);
      this.socket = sock;
    } catch {
      // Ignore bind error
    }
  }

  send(host: string, port: number, address: string, args: Array<string | number> = []): Promise<void> {
    return new Promise((resolve) => {
      const sock = dgram.createSocket('udp4');
      const packet = encodeOscPacket(address, args);
      sock.send(packet, port, host, () => {
        sock.close();
        resolve();
      });
    });
  }

  getRecentInbound() {
    return this.recentInbound;
  }

  stop(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}
