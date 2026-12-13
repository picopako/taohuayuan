# The Peach Blossom Spring · PicoPako

[Open the WebXR edition](https://picopako.github.io/taohuayuan/) · [Light edition](https://picopako.github.io/taohuayuan/light.html)

The default experience adapts [Jim Liu’s real-time 3D production](https://github.com/JimLiu/taohuayuan) of Tao Yuanming’s story, narrated by Li Lihong. Select a visual style and enter VR. Pinch right to play or pause and left to skip ahead. Hold a palm up or look at the blossom for one second to open the controls.

## Light edition

An independent WebXR interpretation of Tao Yuanming's classical story. Visit the peach brook, pause under the mountain and look across the hidden village from three standing viewpoints. Trees, mountains and dwellings are fixed three-dimensional objects. The geometry, terrain, water and petals are original procedural art. The site uses no external resources during play and contains no narration or musical recordings.

Thanks to Jim Liu (宝玉) for the web inspiration from [his work of the same name](https://github.com/JimLiu/taohuayuan). The light edition distributes none of its code, models, textures, recordings, subtitles or directing. The classical text is by [Tao Yuanming](https://zh.wikisource.org/wiki/桃花源記); the English passages are newly translated. [Three.js](https://github.com/mrdoob/three.js) is MIT-licensed; fixed notice in [vendor/LICENSE-three.txt](vendor/LICENSE-three.txt).

### Controls

- Desktop: use the next/previous buttons, drag to look around, and double-click to recenter. The UI is bilingual.
- Headset: open over HTTPS, select **Enter Full Space**, and hold a palm up for **1 second**. The palm ring shows progress while the menu remains hidden. Once it opens, dwell on any button for **1 second** with the runtime's continuous aim, or aim with the head if the runtime does not expose a continuous aim ray. A breathing peach-blossom reticle sits at the center of your view while the menu is open. It never snaps to a button. If the browser’s aim and the reticle differ, the glowing tile and its countdown show the actual target. Neither input implies access to raw eye tracking. The menu hides when aim is outside it for **1 second**.
- **Exit Full Space** works in the menu. If hands are not tracked, the controller trigger can open the menu as fallback; the headset's system exit is always available. Scene changes use a brief fade, with no forced continuous locomotion or head rotation.
- Requests 90 Hz only when advertised by the runtime. Chromium’s two-eye WebXR mock checks that the reticle renders to both viewports only when the menu is visible and remains centered when the runtime targets a different tile. PICO hardware, eye and hand availability, comfort and 90 FPS are unverified.

Serve this directory as static files, including under /taohuayuan/. Desktop testing works at localhost; a headset needs a trusted HTTPS connection. No build step or CDN dependency.
