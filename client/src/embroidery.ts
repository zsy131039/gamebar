import { loom } from './weave.ts'

const milk = '#fff2d7',
  gold = '#efbc63',
  dark = '#1e263f'
export function embroidery(color: string, top: string, suit: number, lite: boolean) {
  const coat = ['13', '30'].includes(top),
    zip = coat || ['14', '31'].includes(top),
    robe = suit >= 5
  const short = top === '08' || top === '37'
  const edge = robe ? '#aff5e6' : suit ? gold : zip ? milk : '#fff4e3'
  const shade = suit
    ? dark
    : top === '37'
      ? '#ab486b'
      : top === '32'
        ? '#30698a'
        : top === '08'
          ? '#bd481a'
          : top === '11'
            ? '#812540'
            : '#243354'
  return loom(lite, (b) => {
    b.fill(color)
    const c = b.c
    c.save()
    c.beginPath()
    c.rect(0, 0, 1024, 510)
    c.clip()
    // 贴合胸片的滚边和肩部配色，前襟中心为 x=512。
    const band = zip ? dark : suit ? edge : shade
    b.fill(band, 0, 0, 1024, suit ? 42 : zip ? 45 : 34)
    b.line(zip ? 39 : 30, milk, 4)
    b.line(zip ? 55 : 43, band, 3, 6)
    b.fill(suit ? dark : '#000e3326', 0, suit ? 407 : 464, 1024, 115)
    b.line(suit ? 407 : 468, edge, 5)
    b.line(suit ? 420 : 487, edge, 3, 6)
    if (suit) {
      b.line(466, edge, 6)
      b.line(475, milk, 2)
      for (let i = 0; i < 32; i++) b.star(i * 32, 442, i % 2 ? 5 : 9, edge)
      b.mirror(() => {
        const curve = [308, 64, 358, 95, 391, 162, 406, 265, 396, 350, 374, 407]
        b.path(curve, dark + '80', 19)
        b.path(curve, edge, 4)
        b.path(curve, milk, 2, 5)
        const lapel = robe
          ? [323, 37, 385, 96, 467, 167, 515, 204, 602, 275]
          : [335, 20, 394, 73, 457, 145, 513, 240]
        if (suit === 6) {
          b.path([476, 25, 476, 280, 503, 315], edge, 8)
          b.path([486, 27, 486, 276, 506, 304], dark, 6)
        } else if (!robe || c.getTransform().a > 0) {
          b.path(lapel, dark, 38)
          b.path(lapel, edge, 29)
          b.path(lapel, robe ? color : milk, 17)
          b.path(lapel, robe ? milk : gold, 3, 6)
        }
        for (let i = 0; i < 5; i++) {
          b.star(417 + 18 * Math.sin(i * 0.77), 225 + i * 37, i % 2 ? 6 : 10, edge)
          b.star(95 + i * 13, 187 + i * 32, 7, edge)
        }
        // 后背绣章及双道收腰装饰
        b.path([164, 48, 111, 138, 0, 197], edge, 7)
        b.path([190, 53, 143, 145, 85, 190, 0, 215], milk, 3, 6)
        b.path([141, 159, 124, 313, 166, 405], edge, 4)
        b.star(52, 257, 15, edge)
        b.star(93, 232, 9, edge)
      })
      for (const x of [0, 1024]) {
        b.star(x, 237, 54, edge, robe ? 6 : 4)
        b.star(x, 237, 33, dark, robe ? 6 : 4)
        b.star(x, 237, 19, milk)
      }
    } else if (zip) {
      if (coat)
        for (let j = 0; j < 5; j++) {
          b.line(116 + 76 * j, '#1b123333', 5)
          b.line(121 + 76 * j, '#fff7dc60', 2, 5)
        }
      b.mirror(() => {
        b.path([289, 56, 339, 136, 401, 166, 500, 177], '#222c5a5a', 27)
        b.path([289, 48, 339, 127, 401, 157, 500, 168], edge, 6)
        b.path([26, 166, 117, 158, 191, 119], edge, 6)
        const mouth = [363, 424, 410, 384, 443, 329]
        b.path(mouth, '#160e3288', 35)
        b.path(mouth, shade, 23)
        b.path(mouth, milk, 6)
        b.path([378, 440, 425, 396, 458, 342], edge, 2.8, 6)
        b.dot(442, 330, 8, gold)
        b.path([405, 48, 383, 83, 351, 104], milk, 4)
      })
      b.fill('#131a35', 498, 0, 28, 509)
      for (let y = 35; y < 477; y += 9) {
        b.fill('#c8d4e6', 504, y, 9, 5)
        b.fill(milk, 513, y + 4, 8, 4)
      }
      for (const x of [490, 534]) b.path([x, 30, x, 482], edge, 3, 7)
      b.path([387, 195, 452, 195, 449, 250, 421, 268, 390, 250], dark)
      b.path([393, 201, 446, 201, 444, 246, 421, 261, 395, 246, 393, 201], edge, 4)
      b.star(420, 228, 21, edge, 5)
      for (const x of [0, 1024]) b.star(x, 166, 29, edge)
    } else {
      const sporty = top === '08' || top === '32'
      b.mirror(() => {
        const p = [312, 45, 376, 61, 419, 91, 476, 100]
        b.path(p, shade + '90', 27)
        b.path(p, milk, 8)
        b.path([284, 220, 350, 326, 365, 455], shade + '6a', 16)
        b.path([292, 216, 361, 322, 376, 452], milk, 4)
        b.path([143, 210, 190, 323, 167, 458], shade + '75', 8)
        b.path([0, 97, 106, 88, 165, 56], edge, 5)
      })
      if (sporty) {
        // 胸口的海上日出
        b.dot(513, 223, 83, shade + 'a0')
        b.dot(513, 223, 76, milk)
        b.dot(513, 223, 69, color)
        b.dot(534, 206, 27, edge)
        b.path([462, 225, 499, 168, 501, 225], milk)
        b.path([512, 183, 543, 225, 512, 225], shade)
        b.path([460, 233, 564, 233, 540, 254, 483, 254], shade)
        for (let j = 0; j < 2; j++)
          b.path([461, 256 + j * 12, 492, 249 + j * 12, 520, 257 + j * 12, 557, 249 + j * 12], milk, 7)
        b.star(612, 167, 18, milk)
        b.star(412, 267, 13, milk)
      } else {
        b.path([391, 174, 480, 174, 477, 258, 434, 281, 394, 258], shade + '90')
        b.path([396, 186, 475, 186, 472, 255, 434, 275, 399, 255, 396, 186], milk, 3, 5)
        b.path([391, 175, 480, 175], milk, 9)
        b.star(435, 223, 30, milk, 5)
        b.star(435, 223, 18, color, 5)
        b.star(562, 163, 13, milk)
        b.star(591, 182, 9, milk)
      }
      for (const x of [0, 1024]) {
        b.star(x, 123, 40, milk, 5)
        b.star(x, 123, 23, shade, 5)
      }
    }
    c.restore()
    // 袖子从袖山到袖口独占图集下半部。纹样在腋下收口。
    const start = short ? 900 : 965
    b.fill(suit ? dark : zip ? shade : band, 0, start, 1024, 1024 - start)
    b.line(start - 10, edge, 6)
    b.line(start + 7, edge, 7)
    b.line(1007, edge, 6)
    b.line(start - 24, edge, 2.5, 6)
    if (suit) {
      for (let i = 0; i < 16; i++) b.star(i * 64, 918, 18, edge)
      for (let i = 0; i < 4; i++) {
        const x = 505 + 42 * Math.sin(i * 0.88)
        b.star(x, 619 + i * 56, 24 - i * 3, milk)
        b.star(x - 77, 648 + i * 56, 8, gold)
      }
      b.path([351, 585, 349, 693, 367, 797, 339, 953], edge, 6)
    } else {
      if (coat)
        for (let j = 0; j < 4; j++) {
          b.line(666 + j * 78, '#1a254351', 4)
          b.line(671 + j * 78, '#fff6e16f', 2, 8)
        }
      const stripes = short ? [784, 823] : [629, 653]
      for (const y of stripes) b.line(y, edge, short ? 18 : 9)
      if (zip) {
        b.path([466, 704, 555, 704, 553, 747, 510, 767, 466, 747], shade)
        b.star(510, 731, 27, edge, 5)
      }
    }
    b.twill()
  })
}
