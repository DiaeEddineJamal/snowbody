# Snowbody for Windows

Drop in above the clouds and ride a whole mountain down to a village at dusk.
Steer with the keys, or with your body in front of a webcam.

![Snowbody icon](build/icon.png)

## Install

1. Download `Snowbody-Setup-1.0.0.exe` from the [latest release](../../releases/latest).
2. Open it. It installs for your user only and doesn't need administrator rights.
3. The installer isn't code-signed, so Windows may show "Windows protected your PC".
   Choose **More info**, then **Run anyway**.

You need 64-bit Windows 10 or 11. A dedicated graphics card is recommended.
The game works offline.

## Play

| Key | What it does |
|---|---|
| Arrow keys or WASD | Ride |
| Space | Hold, then let go to jump |
| M | Music |
| F11 or Alt+Enter | Full screen |

To steer with your body, choose **Ride with your body** on the title screen.
If the camera doesn't start, allow desktop apps to use it in Windows Settings,
under Privacy & security > Camera.

The whole mountain can take about a minute to finish loading. The game pauses
while its window is hidden.

## What's in this repository

Only the Electron wrapper that turns the web game into a Windows app. The game's
own files aren't here. To build the installer, put this folder inside the folder
that holds the game's `index.html`, then run:

```
npm install
npm run dist
```

Credits and licences for the third-party work used by the game (three.js,
MediaPipe pose models, Jost* and FXAA) are included with the game.
