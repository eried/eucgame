# EUC Game

[![Play](https://img.shields.io/badge/Play-in_your_browser-26C6DA)](https://eucgame.ried.no)
[![EUC Planet](https://img.shields.io/badge/App-EUC_Planet-3DDC84?logo=googleplay&logoColor=white)](https://github.com/eried/eucplanet)
[![EUC Stats](https://img.shields.io/badge/Web-EUC_Stats-39d98a)](https://eucstats.ried.no)
[![EUC Viewer](https://img.shields.io/badge/Web-EUC_Viewer-39d98a)](https://eucviewer.ried.no)
[![Telegram](https://img.shields.io/badge/Telegram-EUCPlanetApp-26A5E4?logo=telegram&logoColor=white)](https://t.me/EUCPlanetApp)
[![Donate](https://img.shields.io/badge/Donate-PayPal-00457C?logo=paypal&logoColor=white)](https://www.paypal.com/donate/?hosted_button_id=AEB2RPZHNRTKG)

Race Gio down a mountain road at sunset on an electric unicycle, in your browser. **GRATIS**: nothing to install, no account, no ads.

[![Gio, the rider to beat](docs/shots/gio.jpg)](https://eucgame.ried.no)

* **Twelve real wheels.** Each with its own power, weight, suspension and top speed
* **It rides like one.** PWM, tiltback, wobble, pedal scrape. Ask for too much and it cuts out
* **Many ways to fall.** Sand, bends, guard rails, windscreens

Runs best in Chrome or Edge, on a phone or a computer.

| | Keys | Phone |
|---|---|---|
| Go | Up | slide up |
| Brake | Down | slide down |
| Carve | Left, Right | slide sideways, or tilt |

## Run it

```bash
npm install && npm start
```

Needs Node 20.19 or newer. More in [docs/develop.md](docs/develop.md).

## Credits

The rider to beat is Gio, of [Wheel In Motion](https://www.youtube.com/@RealWheelInMotion). Thanks for the InMotion P6 testing.

Gio's lines and the music: made with [ElevenLabs](https://elevenlabs.io). The voice is the stock voice "Leonard". It is not Gio's own voice. Sky, textures and plants: [Poly Haven](https://polyhaven.com/license), CC0. App design: [EUC Planet](https://github.com/eried/eucplanet), MIT, redrawn here. Rider's body and hands: [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh, [CC0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md); clothes, armour, pose and skin are made here. Icons: Material Icons, Apache-2.0. Fonts: Roboto, Orbitron (titles) and Russo One (podium), OFL-1.1. Everything else is own code. Look inspired by [Low Sun](https://claude.ai/artifact/WfpTw8v4z8oeo58bimeKEn) by @brandongalang; none of its code or assets are used.
