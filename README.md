# Meridian

A standalone React dashboard for Home Assistant. It is a single-page app that you copy into Home Assistant's `www` folder and open at `/local/meridian/`. It signs in with your normal Home Assistant login and talks to the WebSocket API directly, so there is no add-on, no custom integration and no YAML to write.

![Home, dark theme](docs/screenshots/home.png)

Meridian is organised around devices, not entities. Each device becomes one card with its main control and the few readings worth a glance; everything else is one tap away in a details sheet. It builds itself from your areas and device registry, so a fresh install shows a usable dashboard before you configure anything.

## Screenshots

| | |
|---|---|
| ![A room page](docs/screenshots/room.png) Room page | ![Climate dashboard](docs/screenshots/climate.png) Climate dashboard |
| ![Entity details](docs/screenshots/details.png) Details sheet with controls and history | ![Idle screen](docs/screenshots/idle.png) Idle screen for wall tablets |
| ![Light theme on a desktop](docs/screenshots/home-light.png) Light theme on a desktop | ![Lights dashboard in the light theme](docs/screenshots/lights-light.png) Lights dashboard, light theme |

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="Phone layout, Home in the dark theme" width="300">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-room.png" alt="Phone layout, a room page in the light theme" width="300">
  <br>
  Phone layout
</p>

All screenshots use the built-in demo data. You can try it yourself without a Home Assistant instance: build the app and open `index.html?demo`.

## Features

**Pages**

- **Home.** A clock, one sentence on what the house is doing, weather, scenes and scripts, now playing, lights by room, thermostat, 3D printers, car charger, cameras, bin collection and any to-do list with items.
- **Rooms.** One page per area: lights, media, climate, purpose-built cards for printers and chargers, and a shared panel for small sensors.
- **Dashboards.** Built-in boards for lights, climate, cameras, media, printers and charging, plus your saved Home Assistant dashboards drawn with Meridian's cards.
- **Everything.** Every entity, filterable by type, room and search, with inline controls.
- **Routines** (scenes, scripts, automations), **Activity** (the logbook, with repeated changes folded together) and **Settings**.

**Devices and controls**

- Duplicate media players for the same box (Cast, Jellyfin, Android TV Remote, Music Assistant) are merged into one card. Play and pause go to whichever one can actually control playback.
- Cameras play live over WebRTC where the camera supports it, with MJPEG and snapshot fallbacks.
- Tap a tile to toggle it. Drag sideways on lights, covers, fans and playing media to set the level. Press and hold, or right-click, for full controls, history, the logbook and attributes.
- Devices that report nothing are collected under "Not responding" instead of cluttering each page.
- `Ctrl K` or `/` opens search across entities, rooms and pages.

**Wall tablets**

- Installs as a PWA and runs fullscreen.
- **Keep screen on** holds a wake lock while the app is open.
- **Idle screen** replaces the dashboard with a large clock, the status sentence and a few readings after a set time without input. It is always dark and shifts by a few pixels each minute.
- **Wake on approach** uses the tablet's front camera to leave the idle screen when someone walks up. The camera runs only while idle, frames are compared on the device and never leave it, and the screen returns to idle after 30 seconds without a touch.
- Layouts are fitted for phones, landscape tablets (around 1024×640) and desktops.

**Bin collection**

Add each bin in Settings with a colour, an interval (every 1 to 4 weeks) and any one collection date. Home lists what goes out next and shows a reminder the evening before and on the day; the idle screen shows the same reminder. No calendar or waste integration is needed.

**Appearance**

Dark and light themes (fixed, following the device, or following daylight at your home location) and nine accent colours. Theme, accent, favourites, hidden entities and bin schedule are stored against your Home Assistant user, so every device you sign in on shares them. Keep screen on, idle time and wake on approach are per device.

## Requirements

- Home Assistant with access to its `config/www` folder (File editor, Samba, SSH or Studio Code Server all work).
- Node.js 22 or newer on any computer, to build the app.
- HTTPS for the PWA install, wake lock and camera features. Browsers do not allow those on plain `http://` addresses, apart from `localhost`. Everything else works over HTTP.

## Install

1. Build the app:

   ```sh
   git clone https://github.com/safwyls/meridian.git
   cd meridian
   npm ci
   npm run build
   ```

   The result is about 16 files, all directly inside `dist/`.

2. In Home Assistant's config folder, create `www/meridian/`. On Home Assistant OS the full path is `/config/www/meridian/` (shown as `/homeassistant/www/meridian/` in some add-ons; they are the same folder).

3. Copy every file from `dist/` into that folder.

4. If you had to create the `www` folder itself, restart Home Assistant once. It only starts serving `/local/` when the folder exists at startup.

5. Open `https://<your-home-assistant>/local/meridian/index.html` and sign in. If that browser is already signed in to Home Assistant on the same address, Meridian reuses that sign-in.

To install it as an app, open the page over HTTPS and use **Settings → Install as an app**, or your browser's install or "Add to Home screen" option. Install it from the address you intend to keep using; the sign-in is tied to the address.

### Updating

Build again and copy the new `dist/` files over the old ones. Home Assistant tells browsers to cache `/local/` files for 31 days, so Meridian checks for a newer build itself (on load, every 30 minutes, and when the tab becomes visible) and reloads when it finds one. Older `index-*.js` and `index-*.css` files in the folder are unused after an update and can be deleted.

### A note on access

Files under `/local/` are served without a login, so anyone who can reach your Home Assistant can download the app's code. They get no data from it: every entity, control and history request goes through the Home Assistant sign-in.

## Dashboard cards

When Meridian draws one of your saved Home Assistant dashboards, these card types are rendered natively: heading, tile, entity, button, light, entities, glance, sensor, gauge, history-graph, statistics-graph, thermostat, humidifier, media-control, weather-forecast, alarm-panel, todo-list, picture, picture-entity, picture-glance, area, markdown (including templates), logbook, iframe, conditional, entity-filter, vertical-stack, horizontal-stack, grid, view badges, section and card visibility conditions, streamline-card and decluttering-card templates, and advanced-camera-card and frigate-card as live camera views.

Any other custom card is replaced by tiles for the entities and devices it refers to, because custom cards are code that only runs inside Home Assistant's own front end.

## Limitations

- No dashboard editor, map, energy dashboard, calendar view or media browser. Each page links back to Home Assistant for those.
- Bin collection does not know about holiday delays; move the date in Settings for that week.
- Wake on approach detects motion, not presence, and works poorly in a dark room.
- The device grouping rules were tuned on one home. Printers are recognised from Bambu Lab entities and chargers from ChargePoint entities; other brands fall back to a generic device card.

## Development

```sh
npm install
npm run dev      # then open http://localhost:5173/?hass=http://<your-home-assistant>:8123
npm run build    # type-checks, builds into dist/, prunes unused icon font formats
```

Useful URLs while developing:

- `?demo` runs on sample data with no connection.
- `?demo&theme=light` or `&theme=dark` forces a theme; `&accent=teal` sets the accent.
- `?demo&idle` opens straight into the idle screen.
- `?demo&info=light.sitting_room_lights` opens an entity's details sheet.

Project layout:

```
src/
  lib/          connection, store, device grouping, demo data, PWA, wake lock, idle, bins
  components/   tiles, panels, per-domain controls, camera, history charts, Lovelace renderer
  views/        Home, Room, Boards, Everything, Routines, Activity, Settings
public/         manifest, service worker, icons
scripts/        post-build cleanup
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, Radix UI primitives, cmdk, Recharts, sonner, zustand, home-assistant-js-websocket and Material Design Icons.
