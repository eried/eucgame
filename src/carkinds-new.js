// Written by tools/bake-cars.mjs: size of every car in metres. hw, hl half width and length, hh height, wr wheel radius; top: side outline from nose to tail, glass: which pieces of it are windows; belt, cab: where the cabin starts and how wide it is; lamp: right headlight
export const KINDS = {
  tesla3: {hw: 0.94, wr: 0.365, hl: 2.37, hh: 1.45, top: [[-2.29,0.81],[-1.08,0.95],[-0.58,1.26],[2.22,1.11],[2.29,1.16]], glass: [1], belt: 0.95, cab: [0.84,0.73], lamp: [0.65,0.6,-1.5], inner: 0},
  ex30: {hw: 0.92, wr: 0.362, hl: 2.14, hh: 1.56, top: [[-2.06,0.88],[-0.94,1.05],[-0.16,1.48],[1.72,1.38],[2,1.11],[2.07,1.4]], glass: [1,3], belt: 1.05, cab: [0.83,0.67], nose: 0.08, lamp: [0.68,0.79,-1.87], inner: 0},
  ceed: {hw: 0.93, wr: 0.318, hl: 2.17, hh: 1.44, top: [[-2.09,0.85],[-0.6,0.94],[-0.33,1.33],[0.28,1.34],[0.37,0.99],[2.09,1.26]], glass: [1,3], belt: 0.94, cab: [0.82,0.67], lamp: [0.71,0.69,-1.75], inner: 0},
  m4: {hw: 0.95, wr: 0.347, hl: 2.42, hh: 1.42, top: [[-2.33,0.85],[-1.03,0.96],[-0.27,1.35],[1.58,1.19],[1.75,1.11],[2.36,1.05]], glass: [1], belt: 0.96, cab: [0.83,0.62], lamp: [0.67,0.66,-2.1], inner: 0},
  ioniq5: {hw: 0.95, wr: 0.374, hl: 2.34, hh: 1.62, top: [[-2.25,0.88],[-1.06,1.09],[-0.38,1.45],[1.66,1.39],[1.98,1.17],[2.28,1.2]], glass: [1,3], belt: 1.09, cab: [0.83,0.7], nose: 0.07, lamp: [0.66,0.78,-2.02], inner: 0},
  duster: {hw: 0.91, wr: 0.374, hl: 2.21, hh: 1.95, top: [[-2.11,0.88],[-1.12,1.13],[-0.36,1.55],[1.83,1.54],[2.08,1.23],[2.15,1.51]], glass: [1,3], belt: 1.13, cab: [0.78,0.66], nose: 0.18, lamp: [0.6,0.87,-1.9], inner: 0},
  gclass: {hw: 0.97, wr: 0.422, hl: 2.59, hh: 2.05, top: [[-2.27,0.88],[-0.76,1.37],[-0.47,1.87],[2.14,1.81],[2.22,1.36],[2.53,1.5]], glass: [1,3], belt: 1.37, cab: [0.85,0.8], nose: 0.32, lamp: [0.67,0.93,-2.12], inner: 0}
}
