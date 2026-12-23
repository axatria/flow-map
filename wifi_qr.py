"""QR per l'indirizzo IPv4 locale di Flow Map. Solo versione 2-L, byte, maschera 0."""
from struct import pack
from zlib import compress, crc32


def qr_png(url):
    data = url.encode("ascii")
    if len(data) > 32:
        raise ValueError("Indirizzo troppo lungo")
    # 34 parole dati, 10 di correzione Reed-Solomon.
    bits = "0100" + format(len(data), "08b") + "".join(format(x, "08b") for x in data) + "0000"
    words = [int(bits[i:i+8], 2) for i in range(0, len(bits), 8)]
    words.extend(([236, 17] * 17)[:34-len(words)])

    def multiply(x, y):
        result = 0
        while y:
            if y & 1:
                result ^= x
            x = (x << 1) ^ (0x11d if x & 128 else 0)
            y >>= 1
        return result

    generator = [1]
    root = 1
    for _ in range(10):
        row = generator + [0]
        for j, value in enumerate(generator):
            row[j+1] ^= multiply(value, root)
        generator = row
        root = multiply(root, 2)
    remainder = [0]*10
    for value in words:
        lead = value ^ remainder[0]
        remainder = remainder[1:] + [0]
        for i in range(10):
            remainder[i] ^= multiply(generator[i+1], lead)

    grid = [[None]*25 for _ in range(25)]
    for i in range(25):
        grid[i][6] = grid[6][i] = i % 2 == 0
    for cx, cy in [(3, 3), (21, 3), (3, 21), (18, 18)]:
        radius = 2 if cx == cy == 18 else 4
        for y in range(max(0, cy-radius), min(25, cy+radius+1)):
            for x in range(max(0, cx-radius), min(25, cx+radius+1)):
                d = max(abs(x-cx), abs(y-cy))
                grid[y][x] = d != 1 if radius == 2 else d not in (2, 4)
    for i in range(15):
        bit = bool(0x77c4 & (1 << i))
        if i < 8:
            grid[i if i < 6 else i+1][8] = grid[8][24-i] = bit
        else:
            grid[8][7 if i == 8 else 14-i] = grid[10+i][8] = bit
    grid[17][8] = True
    payload = iter("".join(format(x, "08b") for x in words + remainder) + "0000000")
    for pair, right in enumerate([24, 22, 20, 18, 16, 14, 12, 10, 8, 5, 3, 1]):
        for y in (range(25) if pair % 2 else reversed(range(25))):
            for x in (right, right-1):
                if grid[y][x] is None:
                    grid[y][x] = (next(payload) == "1") ^ ((x+y) % 2 == 0)
    assert next(payload, None) is None

    def chunk(tag, body):
        return pack(">I", len(body)) + tag + body + pack(">I", crc32(tag+body))

    size = 330
    blank = [False]*33
    pixels = bytearray()
    for row in [blank]*4 + [[False]*4 + line + [False]*4 for line in grid] + [blank]*4:
        pixels.extend((b"\x00" + bytes(0 if bit else 255 for bit in row for _ in range(10)))*10)
    header = pack(">IIBBBBB", size, size, 8, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", compress(pixels)) + chunk(b"IEND", b"")
