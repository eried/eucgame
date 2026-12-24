// Written by tools/bake-cars.mjs: size of every car in metres. hw, hl half width and length, hh height, wr wheel radius; top: side outline from nose to tail, glass: which pieces of it are windows; belt, cab: where the cabin starts and how wide it is; lamp: right headlight
export const KINDS = {
  lt80: {hw: 0.88, wr: 0.303, hl: 2.52, hh: 1.35, top: [[-2.4,0.83],[-0.82,0.95],[-0.39,1.29],[1.11,1.3],[1.46,0.99],[2.46,0.9]], glass: [1,3], belt: 0.95, cab: [0.69,0.61], lamp: [0.58,0.67,-2.24], inner: 0.587},
  neg80: {hw: 0.9, wr: 0.309, hl: 2.49, hh: 1.39, top: [[-2.37,0.85],[-0.81,0.95],[-0.33,1.35],[1.08,1.33],[1.4,0.93],[2.43,0.85]], glass: [1,3], belt: 0.95, cab: [0.74,0.63], lamp: [0.55,0.65,-2.19], inner: 0.522},
  kiri86: {hw: 0.84, wr: 0.286, hl: 2.16, hh: 1.32, top: [[-2.08,0.82],[-0.87,0.89],[-0.31,1.28],[1.01,1.29],[1.59,0.95],[2.1,0.9]], glass: [1,3], belt: 0.89, cab: [0.69,0.53], lamp: [0.64,0.64,-1.97], inner: 0},
  sw84: {hw: 0.88, wr: 0.303, hl: 2.54, hh: 1.4, top: [[-2.41,0.8],[-0.82,0.95],[-0.39,1.29],[1.84,1.29],[2.23,0.95],[2.48,0.99]], glass: [1,3], belt: 0.95, cab: [0.69,0.61], lamp: [0.6,0.68,-2.16], inner: 0.6},
  shvan92: {hw: 0.97, wr: 0.357, hl: 2.48, hh: 1.93, top: [[-2.4,0.89],[-1.93,1.39],[-1.54,1.82],[2.21,1.76],[2.37,1.9]], glass: [1], belt: 1.39, cab: [0.89,0.83], nose: 0.4, lamp: [0.66,0.9,-2.41], inner: 0.67},
  lifted85: {hw: 0.9, wr: 0.349, hl: 2.46, hh: 1.92, top: [[-2.38,0.88],[-1.12,1.24],[-0.73,1.6],[0.32,1.58],[0.44,1.26],[2.4,1.26]], glass: [1,3], belt: 1.24, cab: [0.75,0.64], nose: 0.19, lamp: [0.73,0.85,-2.2], inner: 0},
  niva: {hw: 0.83, wr: 0.355, hl: 1.83, hh: 1.57, top: [[-1.75,0.88],[-0.61,1.08],[-0.29,1.48],[1.42,1.39],[1.61,1.05],[1.77,1.31]], glass: [1,3], belt: 1.08, cab: [0.71,0.65], nose: 0.13, lamp: [0.56,0.68,-1.68], inner: 0}
}
