# Flow State Canvas

A quiet desktop wallpaper for [Lively Wallpaper](https://github.com/rocksdanister/lively). Your cursor leaves faint ripples and ink lines on dark paper. Through the day they build into a topographic ring print, cool in the morning and warmer by evening. Overnight the page clears itself.

![A full day's print](lively/thumbnail.png)

## Install

**By URL.** In Lively choose *Add wallpaper*, then paste:

```
https://krugou.github.io/flow-state-canvas/
```

**As a package**, which adds the *Customise* menu and pause events: download [flow-state-canvas.zip](https://krugou.github.io/flow-state-canvas/flow-state-canvas.zip) and drop it onto the Lively window.

## Settings

The package shows these under *Customise*. Lively has no such menu for URL wallpapers, so there you add them to the address, for example `?colorScheme=2&resetHour=6`.

| Name | Values | Default |
| --- | --- | --- |
| `lineOpacity` | 5 to 100 (%) | 55 |
| `persistence` | 4 to 60 (seconds until ripples and lines settle) | 16 |
| `colorScheme` | 0 monochrome, 1 muted slate, 2 dim amber | 0 |
| `maxRings` | 6 to 48 (most rings in one place) | 24 |
| `resetHour` | 0 to 23 (hour of the daily clear) | 5 |

**Clear it now:** press *Clear the canvas now* under *Customise*, or press and hold the left mouse button on an empty part of the desktop for 2.5 seconds without moving.

**See a finished day:** add `?preview=1` to the address, or any value from 0 to 1 for an earlier hour. Previews are made up and never saved.

The print is stored only on your computer, separately for each monitor, and survives restarts.

## Develop

```
npm install
npm run dev
npm test
npm run build
```

Every push to `main` is tested, built and deployed to GitHub Pages.
