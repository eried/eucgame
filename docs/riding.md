# How EUC riding maps to the game

Status: first notes. Sources 1-6 were read as search summaries only: those sites answer automated visits with a bot check, so the pages themselves were not opened. Sources 7-11 were opened. Items marked (design) are game choices, not facts.

## Riding
- Accelerate: lean forward, the motor drives to catch you. Brake: lean/sit back ("invisible chair"). [1][9]
- Fast stance: feet forward on the pedals, knees bent, low; pads to push against. [1][2]
- Turn: tilt the wheel under a loose upper body, sink into the lean, push back upright (carving). [2]
- Wobble: starts small and can grow with speed. Riders fix it by slowing down, relaxing the knees or carving. Whether gripping the wheel helps is disputed. [3][4]
- Cutout: at 100 % PWM no torque is left to hold the rider, who goes down forward. Tiltback itself needs torque, so a sudden hard lean can beat it. A lower battery lowers the limit. [5][6]

## Controls (design)
| Action | Keys | Phone |
|---|---|---|
| Punch | Up / W | right thumb up |
| Brake | Down / S / Space | right thumb down |
| Turn, carve | Left / Right | slide left thumb; tilt (gyro) as option |

Touch is the default. Tilt: iOS asks permission for motion sensors after a tap, and only on HTTPS. A claude.ai artifact frame blocks them. Without motion data the thumb pad stays.

## Risk loop (design)
- Load = speed + punch + hill + low battery. Beeps, then tiltback, then cutout and ragdoll.
- Holding a straight line at high speed builds wobble; a carve or a gentle brake clears it.
- Hard braking downhill also uses up the margin.
- 100 % PWM is a fall, at once. Leaning into tiltback for more than a second gets there.
- Bends: a card shows the safe speed. A little over it, the wheel leans deeper; about 15 % over, the pedal digs in and the rider goes down.
- Leaning and braking share the tire's grip. Braking hard in a deep lean slides the tire away: brake first, then turn.

## Ways to fall (design)
Cutout: forward, over the wheel. Wobble: thrown sideways. Pedal scrape in a deep lean: low side. Car or rail: as in Low Sun. The wheel tumbles on its own.

## Physics
- Forward/back: an inverted pendulum on a motor with a torque limit. Past the limit the rider can't be caught, which is the cutout. [9]
- Turning: a rolling wheel steered by moving the centre of gravity sideways. [10]

## Wheels
From the official pages [7][8], opened on 2026-12-23. The game reads `public/wheels/wheels.json`.

| | V14 | P6 |
|---|---|---|
| Top speed | 43.5 mph, 50 mph Pro | 93 mph |
| Torque | 230 N·m, 276 N·m Pro | 300 N·m |
| Motor | 4000 W, 9000 W peak | 6000 W, 20000 W peak |
| Battery | 2400 Wh, 134.4 V | 4200 Wh, 235 V |
| Weight | 86 lb (39 kg) | 112 lb (51 kg) |
| Suspension travel | 85 mm | 90 mm |
| Size | 18.9 x 9 x 26.8 in (48 x 23 x 68 cm) | page says 29 x 20 x 11 in; the game uses 53.5 x 20.9 x 71 cm from the first notes |
| Tire | 16 x 3 in (12 in rim) | 80/90-14, about 50 cm (20 in) across |

Pedal height and width are guesses until measured.

## Sources
1. https://forum.electricunicycle.org/topic/20568-getting-comfortable-with-speed/
2. https://forum.electricunicycle.org/topic/18002-changing-riding-style-carving/
3. https://forum.electricunicycle.org/topic/14027-speed-wobble-problem/
4. https://forum.electricunicycle.org/topic/27314-how-to-deal-with-wobbles-anything-to-reduceavoid-them/
5. https://forum.electricunicycle.org/topic/8041-overspeed-cutoffs/
6. https://forum.electricunicycle.org/topic/28126-the-power-margin-of-an-euc-must-be-better-communicated-while-riding-heres-some-ideas/
7. V14: https://inmotionworld.com/products/inmotionadventure
8. P6: https://inmotionworld.com/products/inmotion-p6
9. https://arxiv.org/abs/1511.04171 (On the Control of Self-Balancing Unicycles)
10. https://arxiv.org/abs/2307.08387 (Steering Control of an Autonomous Unicycle)
11. Textures, HDRIs and models, CC0: https://polyhaven.com/license
