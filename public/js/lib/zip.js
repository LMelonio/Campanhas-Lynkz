// Gravador de .zip mínimo (um .xlsx é um zip de arquivos XML), sem biblioteca externa.
// Comprime com o CompressionStream('deflate-raw') do navegador (ou do Node 18+) quando existe; senão, grava sem compressão.
// Entrada: [{ nome, dados }] com dados em string (UTF-8) ou Uint8Array. Saída: Uint8Array do zip.

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const utf8 = new TextEncoder();
const bytesDe = d => (typeof d === 'string' ? utf8.encode(d) : d);

async function deflateRaw(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const fluxo = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(fluxo).arrayBuffer());
  } catch { return null; }
}

// Data fixa (1/1/2026 00:00, formato DOS): o mesmo conteúdo gera sempre o mesmo arquivo.
const DATA_DOS = ((2026 - 1980) << 9) | (1 << 5) | 1;

export async function montarZip(arquivos, { comprimir = true } = {}) {
  const partes = [];
  const central = [];
  let pos = 0;
  for (const { nome, dados } of arquivos) {
    const nomeB = utf8.encode(nome);
    const cru = bytesDe(dados);
    const crc = crc32(cru);
    const comprimido = comprimir ? await deflateRaw(cru) : null;
    const usa = comprimido && comprimido.length < cru.length ? comprimido : cru;
    const metodo = usa === cru ? 0 : 8;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, metodo, true); local.setUint16(10, 0, true); local.setUint16(12, DATA_DOS, true);
    local.setUint32(14, crc, true); local.setUint32(18, usa.length, true); local.setUint32(22, cru.length, true);
    local.setUint16(26, nomeB.length, true); local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nomeB, usa);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, metodo, true); cd.setUint16(12, 0, true); cd.setUint16(14, DATA_DOS, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, usa.length, true); cd.setUint32(24, cru.length, true);
    cd.setUint16(28, nomeB.length, true); cd.setUint32(42, pos, true);
    central.push(new Uint8Array(cd.buffer), nomeB);
    pos += 30 + nomeB.length + usa.length;
  }
  const tamCentral = central.reduce((s, b) => s + b.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true);
  const tudo = [...partes, ...central, new Uint8Array(fim.buffer)];
  const saida = new Uint8Array(tudo.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of tudo) { saida.set(b, o); o += b.length; }
  return saida;
}
