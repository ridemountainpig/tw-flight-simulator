# TW Flight Simulator

[繁體中文](README.md) | **English**

![A Sika Air airliner over the east coast of Taiwan](public/og.jpg)

Fly all over Taiwan in your browser, on a phone or a computer, with nothing to install.

- Real terrain, satellite imagery and buildings, with nine airports
- Sky, clouds, sea and daylight computed in real time
- 19 aircraft, from a Cessna 172 and an A380 to fighters and helicopters, with clickable cockpits
- Cold starts, air traffic control, autopilot and ILS, or let the computer fly the whole trip
- Lessons, landing challenges, races, air combat and practice duels between fighters, a career and emergency practice
- Interface in Traditional Chinese, English and Japanese

| | |
|---|---|
| ![Taoyuan from the A350 flight deck](docs/images/cockpit.jpg) | ![A Boeing 787 heading for Taipei](docs/images/taipei.jpg) |
| ![An F-16V near Hualien](docs/images/fighter.jpg) | ![A Chinook over Kaohsiung](docs/images/heli.jpg) |

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22.12 or later and [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm dev      # http://localhost:5173
pnpm build    # builds the site into dist/, ready for any static host
```

## Project structure

Written in TypeScript with [three.js](https://threejs.org/) and [Vite](https://vite.dev/).

```
src/          the program
  main.ts       entry point and main loop
  world/        terrain, airports and other aircraft
  flight/       flight model, systems, control tower and aircraft data
  aircraft/     aircraft shapes
  cockpit/      cockpits and instruments
  ui/           menus, maps and touch controls
  play/         lessons, challenges and career
public/       maps, voices, translations and pictures
tools/data/   programs that made the map data
```

To change the code, see the [development notes](docs/DEVELOPMENT.md#english).

## License

The code is under the [MIT License](LICENSE). The map data has [its own licences](THIRD_PARTY_NOTICES.md). For entertainment only, not for real flight.
