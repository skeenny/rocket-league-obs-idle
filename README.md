# OBS Idle Rocket League scene

A self-playing pixel-art scene for stream "Starting soon", "BRB" and "Ending" screens.
A rocket league car drives through a cyberpunk stadium and jumps over obstacles on its own.
The text in the middle is set through the URL, so one folder covers every screen.

There are no images, fonts or online links. All the graphics are drawn by code,
so the scene works offline and needs no web server.
<img width="800" height="450" alt="286bb8f2-0f1c-4c72-a2c0-0b025cf299ed" src="https://github.com/user-attachments/assets/d82c3794-a6b6-4524-ab41-846718cbb74e" />

---


## Quick start

Open `index.html` in any browser. You should see the car driving and the text
`STREAM STARTING`.

---

## Adding it to OBS

### 1. Keep the folder in one place

The scene is loaded by its file path. If you move or rename this folder later,
update the URL in OBS too.

In the examples below, replace `C:/path/to/scene` with the folder where you put
`index.html`. Use forward slashes `/`, even on Windows.
On macOS or Linux the URL looks like `file:///Users/you/scene/index.html`.

### 2. Create a scene

In the **Scenes** panel, click **+** and name it, for example `Starting`.

### 3. Add a Browser source

In the **Sources** panel, click **+** → **Browser** → **Create new** → **OK**.

### 4. Fill in the properties

| Setting | Value |
|---|---|
| Local file | **Leave unchecked.** With it checked, OBS ignores the `?text=` part. |
| URL | `file:///C:/path/to/scene/index.html?text=STREAM%20STARTING` |
| Width | `1920` |
| Height | `1080` |
| Use custom frame rate | On, `60` (or `30` if you stream at 30 FPS) |
| Custom CSS | **Delete everything in this field.** The default line makes the background transparent. |
| Shutdown source when not visible | On, so the scene uses no CPU or GPU while you are in game |

Click **OK**.

### 5. Fit it to the canvas

If your OBS canvas is not 1920×1080, right-click the source →
**Transform** → **Fit to screen** (`Ctrl+F`).

---

## One scene per screen

You don't need copies of the files. Make another OBS scene and add a new Browser
source with the same path but a different text:

| Scene | URL |
|---|---|
| Starting | `file:///C:/path/to/scene/index.html?text=STREAM%20STARTING` |
| BRB | `file:///C:/path/to/scene/index.html?text=BRB%20%7C%20BE%20RIGHT%20BACK&sub=BACK%20IN%205%20MIN` |
| Ending | `file:///C:/path/to/scene/index.html?text=THANKS%20FOR%20WATCHING` |

---

## URL parameters

Add them after `index.html`: the first one starts with `?`, every next one with `&`.

| Parameter | What it does | Example |
|---|---|---|
| `text` | Main headline. Without it the scene shows `STREAM STARTING`. Long text wraps onto 2–3 lines by itself. `%0A` forces a line break. Cyrillic works. | `?text=GAME%20TIME` |
| `sub` | Optional small line under the headline. | `&sub=BACK%20IN%205%20MIN` |
| `speed` | Speed multiplier from `0.4` to `2`. The jumps adapt automatically. | `&speed=0.8` |
| `debug` | `1` shows hit boxes, take-off points and a collision counter. | `&debug=1` |

### Writing text in a URL

Some characters have to be encoded:

| Character | Write as |
|---|---|
| space | `%20` |
| `\|` | `%7C` |
| `&` | `%26` |
| `#` | `%23` |
| `?` | `%3F` |
| new line | `%0A` |

Letters, digits and `!` can be typed as they are.

---

## Changing the stadium banners

There are two kinds of banners, and both are set in **`js/background.js`**.
They are not URL parameters, so they are the same in every OBS scene.
After editing the file, open the Browser source properties in OBS and click
**Refresh cache of current page**.

### Advertising boards along the pitch wall

The row of framed words just above the track. Edit this line near the top of
the stadium section:

```js
const AD_WORDS = ['%TTS', '!discord', '!RLUA', '!steam', '!sr', 'Тут', 'Може', 'Бути', 'Ваша', 'Реклама', ':)'];
```

- **One word = one board.** The stadium strip is 720 pixel-art columns wide, and it is
  split evenly between the words, so fewer words make wider boards.
- **Order** is left to right. The frame colours repeat pink → cyan → purple → yellow
  (`AD_COLORS` right below).
- **Length.** A letter takes about 6 columns. Each board has `720 / number of words − 4`
  columns for text. With 11 words that is 61 columns, so about 10 characters.
  Longer text runs over the frame.
- **Letters.** Latin, Cyrillic, digits and common symbols. Lower case is drawn as
  capitals, so `!discord` shows as `!DISCORD`.
- The boards scroll slowly with the stadium. The whole set takes about 37 seconds to
  go past and then repeats; at `speed=1` you see roughly two thirds of it at once.

### Big screens hanging from the roof

There are two screens per stadium strip. When nothing is happening, each one cycles
every 6 seconds through three pictures: **LIVE** with a blinking red dot, an
equalizer, and **REPLAY**. The two screens are out of step, so they rarely match.
These three pictures are drawn in `_drawScreen()` in the same file.

Every time the car clears an obstacle, all the screens flash pink and cyan for
1.7 seconds and show a random line from this list:

```js
const CHEERS = ['NICE ONE', '...', 'WOW', 'GG', 'WHAT A SAVE', 'This is Rocket League!'];
```

- Add, remove or reword lines freely. One is picked at random each time.
- A line is fitted automatically onto one or two lines of the screen. Up to about
  9 characters per line keeps the letters at full size; longer text is shrunk and
  gets softer.
- After every second flip jump the screens show **`FLIP!`** instead. That word is in
  `js/main.js`, in the line with `cheer(`.

---

## Troubleshooting

**Black screen in OBS.** Almost always a wrong path. Paste the same URL into a normal
browser. If it works there but not in OBS, check that the URL starts with
`file:///` (three slashes) and uses forward slashes `/`.

**The text is ignored and shows `STREAM STARTING`.** The **Local file** box is checked.
Uncheck it and type the full URL with `?text=` into the URL field.

**I changed the text but the old one still shows.** Open the source properties and
click **Refresh cache of current page**.

**The background is see-through.** Clear the **Custom CSS** field in the source properties.

**Choppy movement.** Turn on **Use custom frame rate** and set it to match your stream.

---

## Files

| File | Contents |
|---|---|
| `index.html`, `style.css` | The page with a single 16:9 canvas |
| `js/config.js` | Every tunable number: speed, jump sizes, obstacle spacing |
| `js/utils.js`, `js/font.js` | Helpers and the built-in pixel font |
| `js/sprites.js` | Car, flame, obstacles, fan |
| `js/background.js` | Sky, stadium, banners and screens, track, basement and their parallax |
| `js/physics.js` | Jump arcs and the auto-play planner |
| `js/obstacles.js`, `js/car.js`, `js/particles.js`, `js/title.js`, `js/main.js` | Obstacles, car, particles, neon headline, main loop |

A Ukrainian version of this guide is in `README.uk.md`.

---

Fan-made scene for streamers. Not affiliated with or endorsed by Psyonix or Epic Games.
Rocket League is a trademark of Psyonix LLC.
