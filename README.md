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

Cars: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) models from Sketchfab.
* [Daniel Zhabotinsky](https://sketchfab.com/DanielZhabotinsky): [Fairheaven LT '80](https://sketchfab.com/3d-models/e2678da920cc4be68dbc193727919ffb), [Negotiator '80](https://sketchfab.com/3d-models/892b2684fb37442299bfad9222cf331c), [Kiri '86](https://sketchfab.com/3d-models/5c17c582ef9549798f694b660feea42a), [Fairheaven SW '84](https://sketchfab.com/3d-models/aa0becb6e854422596cac6b21bf79787), [Shvan '92](https://sketchfab.com/3d-models/09d718c9cf72401b8534d265a06a803f), [Lightbody Lifted '85](https://sketchfab.com/3d-models/67beae18c3d24be68f9c8f0ec382d8e3)
* [Greg McKechnie](https://sketchfab.com/mckechniegreg6): [Lada Niva](https://sketchfab.com/3d-models/26ebf5872bce4ff4ad2baee41882d6b2)
* [wintrez](https://sketchfab.com/wintrez): [Tesla M3 model](https://sketchfab.com/3d-models/3a602469d7874d1397efa67182198705)
* [LagzDesign](https://sketchfab.com/LagzDesign): [Volvo EX30](https://sketchfab.com/3d-models/5e87758ab84646629ada4f7516f70b95)
* [JakobOlbracht](https://sketchfab.com/JakobOlbracht): [KIA Ceed](https://sketchfab.com/3d-models/2874517681bc475e904f81ecf5dcb1db) (on the wheels of the Volvo)
* [Rosemary](https://sketchfab.com/rosemarinch): [BMW M4 G82](https://sketchfab.com/3d-models/5a9007d569a846548dbf352877550c4e)
* [andikapratamaw](https://sketchfab.com/andikapratamaw): [Hyundai Ioniq 5](https://sketchfab.com/3d-models/675e78311e8440d88714bd212cb7a8fb)
* [Danut_Stanciu](https://sketchfab.com/solidmodelsproject): [Dacia Duster](https://sketchfab.com/3d-models/ea275644cd634593b6a97eacf0ede405)
* [Lexyc16](https://sketchfab.com/Lexyc16): [Mercedes Benz G-class](https://sketchfab.com/3d-models/1a2a52b16cad4e618af347461817895c)

Changed for the game: new paint, rust, glass and drivers, badges and plates left out, fewer triangles, packed by `tools/bake-cars.mjs`. The makers of the models and the car brands have no part in this game.

The shops, parcel lockers and petrol stations on the Warsaw track only show what such a street looks like: the signs are drawn here after the real ones, no logo files are used. Żabka, Biedronka, InPost, ORLEN and Pasibus belong to their owners, who have no part in this game. Matfart, Hjultema, Spotifjell, Pizza Chata and all other shop names are made up; some are jokes about real brands, which have no part in this game either. What an order pays and how the courier's job works is made up.

Tromsø: streets and houses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/); heights © [Kartverket](https://www.kartverket.no), CC BY 4.0. The file the game loads, public/assets/town/tromso.bin, is made from both and is under the ODbL too.

The riders' lines and the music: made with [ElevenLabs](https://elevenlabs.io). All are stock voices, not the riders' own: Gio "Joey", Landy "Collin", Wrong Way "Dawid", Xan "Chris". Sky, textures, plants and the living room ("Anniversary Lounge"): [Poly Haven](https://polyhaven.com/license), CC0. App design: [EUC Planet](https://github.com/eried/eucplanet), MIT, redrawn here. Rider's body and hands: [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh, [CC0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md); clothes, armour, pose and skin are made here. Icons: Material Icons, Apache-2.0. Fonts: Roboto, Orbitron (titles) and Russo One (podium), OFL-1.1. Everything else is own code. Look inspired by [Low Sun](https://claude.ai/artifact/WfpTw8v4z8oeo58bimeKEn) by @brandongalang; none of its code or assets are used. Preview of Tromsø: map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), heights © [Kartverket](https://www.kartverket.no) (CC BY 4.0).
