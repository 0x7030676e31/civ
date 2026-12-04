import { deflateSync } from "node:zlib";

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
    let value = index;

    for (let bit = 0; bit < 8; bit++) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff;

    for (const byte of bytes) {
        crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    }

    return (crc ^ 0xffffffff) >>> 0;
}

/** One PNG chunk: length, type, data and checksum. */
function pngChunk(type: string, data: Uint8Array): Uint8Array {
    const output = new Uint8Array(12 + data.length);
    const view = new DataView(output.buffer);

    view.setUint32(0, data.length);
    output.set(new TextEncoder().encode(type), 4);
    output.set(data, 8);
    view.setUint32(8 + data.length, crc32(output.subarray(4, 8 + data.length)));

    return output;
}

/** Encodes RGBA pixels as a PNG, optionally enlarged with nearest neighbour sampling. */
export function encodePng(rgba: Uint8ClampedArray, width: number, height: number, scale = 1): Uint8Array {
    const outputWidth = width * scale;
    const outputHeight = height * scale;
    const stride = outputWidth * 4 + 1;
    // Every scanline starts with a filter byte, left at zero (no filter).
    const scanlines = new Uint8Array(stride * outputHeight);

    for (let y = 0; y < outputHeight; y++) {
        const sourceRow = Math.floor(y / scale) * width;

        for (let x = 0; x < outputWidth; x++) {
            const from = (sourceRow + Math.floor(x / scale)) * 4;

            scanlines.set(rgba.subarray(from, from + 4), y * stride + 1 + x * 4);
        }
    }

    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);

    view.setUint32(0, outputWidth);
    view.setUint32(4, outputHeight);
    header.set([8, 6], 8); // 8 bits per channel, RGBA

    const parts = [
        new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk("IHDR", header),
        pngChunk("IDAT", deflateSync(scanlines)),
        pngChunk("IEND", new Uint8Array()),
    ];
    const file = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));

    let offset = 0;

    for (const part of parts) {
        file.set(part, offset);
        offset += part.length;
    }

    return file;
}
