// what a spec leaves out
import { MAT as M, hex } from './shapes.js'
const p = m => i => m(i.g, i.p)
export const dress = s => ({ ...s, tongue: undefined, ...{ tongue: s.tongueShape }, tongueM: s.tongue, roll: s.rollWide, roll9: s.roll, lace9: p(M.canvas(hex(s.lace ?? 0x222222))), insole: p(M.canvas(hex(s.lining ?? 0x222222))), eyelet: p(M.metal(hex(s.ring ?? 0xc8c8c8), .28)), capM: p(M.hard(hex(s.capColor ?? 0x141517))), strapM: s.strapSkin || p(M.leather(hex(s.strapColor ?? 0x17181a), .5)), clipM: p(M.hard(hex(s.clipColor ?? s.buckleColor ?? 0x202226), .3)), buckleM: p(M.hard(hex(s.buckleColor ?? 0x202226), .3)), any: p(M.rubber(hex(0x333333))) })
