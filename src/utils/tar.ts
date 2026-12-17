const RECORD_SIZE = 512;
const encoder = new TextEncoder();

function writeString(target: Uint8Array, offset: number, value: string) {
  const bytes = encoder.encode(value);
  target.set(bytes.subarray(0, Math.max(0, Math.min(bytes.length, target.length - offset))), offset);
}

function writeOctal(target: Uint8Array, offset: number, value: number, length: number) {
  const octal = value.toString(8).padStart(length - 1, '0');
  writeString(target, offset, octal.slice(-(length - 1)));
  target[offset + length - 1] = 0;
}

function createHeader(name: string, size: number, mtime = 0) {
  const header = new Uint8Array(RECORD_SIZE);

  writeString(header, 0, name);
  writeOctal(header, 100, 0o644, 8); // mode
  writeOctal(header, 108, 0, 8); // uid
  writeOctal(header, 116, 0, 8); // gid
  writeOctal(header, 124, size, 12); // size
  writeOctal(header, 136, mtime, 12); // mtime
  header[148] = 0x20; // checksum placeholder (8 spaces)
  for (let i = 0; i < 8; i++) header[148 + i] = 0x20;
  header[156] = 0x30; // typeflag '0'
  writeString(header, 257, 'ustar'); // magic (6 bytes: ustar + NUL)
  writeString(header, 263, '00'); // version

  let checksum = 0;
  for (let i = 0; i < RECORD_SIZE; i++) checksum += header[i];
  const checksumOctal = checksum.toString(8).padStart(6, '0');
  writeString(header, 148, checksumOctal);
  header[154] = 0;
  header[155] = 0x20;

  return header;
}

export default class TarWriter {
  private parts: Uint8Array[] = [];

  addFile(name: string, data: Uint8Array) {
    this.parts.push(createHeader(name, data.length));
    this.parts.push(data);
    const padding = (RECORD_SIZE - (data.length % RECORD_SIZE)) % RECORD_SIZE;
    if (padding > 0) {
      this.parts.push(new Uint8Array(padding));
    }
  }

  finish(): Blob {
    this.parts.push(new Uint8Array(RECORD_SIZE * 2));
    return new Blob(this.parts as BlobPart[], { type: 'application/x-tar' });
  }
}