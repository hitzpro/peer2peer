const crypto = require('crypto');
const { EventEmitter } = require('events');

const MAGIC = 'DUARLINK2';
const T_JSON = 0, T_VIDEO = 1, T_CHUNK = 2;

function json(obj) {
  const b = Buffer.from(JSON.stringify(obj), 'utf8');
  const h = Buffer.alloc(5); h[0] = T_JSON; h.writeUInt32BE(b.length, 1);
  return Buffer.concat([h, b]);
}

function packet(type, body) {
  const h = Buffer.alloc(5); h[0] = type; h.writeUInt32BE(body.length, 1);
  return Buffer.concat([h, body]);
}

function video(dataUrl) {
  return packet(T_VIDEO, Buffer.from(dataUrl, 'utf8'));
}

function chunk(id, seq, data) {
  const idb = Buffer.from(id, 'ascii');
  const head = Buffer.alloc(2 + idb.length + 4);
  head.writeUInt16BE(idb.length, 0);
  idb.copy(head, 2);
  head.writeUInt32BE(seq, 2 + idb.length);
  return packet(T_CHUNK, Buffer.concat([head, data]));
}

class Reader extends EventEmitter {
  constructor() { super(); this.buf = Buffer.alloc(0); }
  push(c) {
    this.buf = Buffer.concat([this.buf, c]);
    while (this.buf.length >= 5) {
      const type = this.buf[0];
      const len = this.buf.readUInt32BE(1);
      if (this.buf.length < 5 + len) break;
      const body = this.buf.subarray(5, 5 + len);
      this.buf = this.buf.subarray(5 + len);
      if (type === T_JSON) {
        let m; try { m = JSON.parse(body.toString('utf8')); } catch { continue; }
        this.emit(m.t, m);
      } else if (type === T_CHUNK) {
        const idLen = body.readUInt16BE(0);
        const id = body.subarray(2, 2 + idLen).toString('ascii');
        const seq = body.readUInt32BE(2 + idLen);
        this.emit('chunk', { id, seq, data: body.subarray(6 + idLen) });
      } else {
        this.emit('bin', { type, body });
      }
    }
  }
}

const pinHash = (pin, salt) => crypto.createHash('sha256').update(salt + ':' + pin).digest('hex');

module.exports = { MAGIC, json, video, chunk, Reader, pinHash, T_VIDEO };