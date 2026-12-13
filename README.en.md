# The Peach Blossom Spring · PicoPako

An independent WebXR interpretation of Tao Yuanming's classical story. Visit the peach brook, pause under the mountain and look across the hidden village from three standing viewpoints. Trees, mountains and dwellings are fixed three-dimensional objects. The geometry, terrain, water and petals are original procedural art. The site uses no external resources during play and contains no narration or musical recordings.

Thanks to Jim Liu (宝玉) for the web inspiration from [his work of the same name](https://github.com/JimLiu/taohuayuan). This is **not a port of that project** and distributes none of its code, models, textures, recordings, subtitles or directing. The classical text is by [Tao Yuanming](https://zh.wikisource.org/wiki/桃花源記); the English passages are newly translated. [Three.js](https://github.com/mrdoob/three.js) is MIT-licensed; fixed notice in [vendor/LICENSE-three.txt](vendor/LICENSE-three.txt).

### Controls

- Desktop: use the next/previous buttons, drag to look around, and double-click to recenter. The UI is bilingual.
- Headset: open over HTTPS, select **Enter Full Space**, and hold a palm up for **1 second**. The palm ring shows progress while the menu remains hidden. Once it opens, dwell on any button for **1 second** with the runtime's continuous aim, or aim with the head if the runtime does not expose a continuous aim ray. That does not imply access to raw eye tracking. The menu hides when aim is outside it for **1 second**.
- **Exit Full Space** works in the menu. If hands are not tracked, the controller trigger can open the menu as fallback; the headset's system exit is always available. Scene changes use a brief fade, with no forced continuous locomotion or head rotation.
- Requests 90 Hz only when advertised by the runtime. Desktop and mocked WebXR checks are not physical PICO validation.

Serve this directory as static files, including under /taohuayuan/. Desktop testing works at localhost; a headset needs a trusted HTTPS connection. No build step or CDN dependency.
