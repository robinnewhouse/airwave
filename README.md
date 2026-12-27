# Airwave

Play a theremin and control [WLED](https://kno.wled.ge/) lights with your hands. Pinch a color on the left, then sweep your other hand across the right side to bend the pitch and move the lights.

![Airwave with the color wheel, theremin and a simulated purple wave in Peek](docs/airwave.png)

## Run locally

Use Node.js 22 or newer, a recent Chromium browser, and an ESP32 running WLED on the same network. A webcam is optional. You can also use a mouse, touchscreen or the arrow keys.

```sh
git clone https://github.com/robinnewhouse/airwave.git
cd airwave
npm ci --ignore-scripts
npm run setup
cp .env.example .env
```

Set `WLED_HOST` in `.env` to your controller’s IP address or local hostname. The default is `wled.local`. You can also set `WLED_MAC` to restrict connections to a specific board.

Run `npm start` and open [Airwave on this computer](http://127.0.0.1:3417). On macOS, you can also double-click **Open Airwave.command** after setup.

## Play

Choose **Wave**, then **Start camera**. Keep your hands on opposite sides of the dotted line in the mirrored preview. One hand works too. Turn on **Sound** to hear the theremin.

| Gesture | What happens |
| --- | --- |
| Point on the left | The purple ring follows your index finger. |
| Pinch and drag on the wheel or slider | Pick a color or adjust brightness. Release to keep it. |
| Move up on the right | Raise the pitch and shape the effect. |
| Move right | Speed up the lights and brighten the tone. |
| Spread thumb and index finger on the right | Turn up the volume. Pinch to mute. |
| Press Escape | Stop the camera and sound. |

**Peek** shows the pixels coming back from the ESP32, even without a strip connected. WLED sends one preview at a time. If another tab takes it, click **Show Peek here**.

## How it works

```text
[Webcam] → [Browser hand tracking] → [Local server] ⇄ [WLED]
                     ↓                      ↓
              [Optional sound]         [Live Peek]
```

The browser processes camera images locally. The server listens only on this computer. Setup downloads [Google’s MediaPipe hand model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) once and checks the file. Camera images stay in the browser.

Smooth motion was built for **one segment of 150 LEDs** on WLED 16.1.0. Airwave sends 25 frames per second over WebSocket so changing speed keeps each wave moving from its current position. Other strip layouts use WLED’s native effects on the first segment.

Choose **Return to WLED** or close the controlling tab to hand the animation back to the board. The pattern may change once during handoff. Airwave leaves boot presets and wiring settings alone.

## Tests

Run `npm test` for the color, hand tracking and animation checks. To run the browser test, start Airwave, then run the following in another terminal.

```sh
npx playwright-core install chromium
npm run test:browser
```

The browser test uses a simulated camera and controller. To use an existing Chromium executable, set `CHROMIUM` to its path instead of installing a browser.
