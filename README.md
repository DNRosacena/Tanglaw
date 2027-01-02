<picture><source media="(prefers-color-scheme: dark)" srcset="docs/tanglaw-dark.svg"><img src="docs/tanglaw-light.svg" alt="Tanglaw" width="420"></picture>

# Tanglaw

Worship slides for the room and a camera production for people online, in one Windows app.

## First run on the church PC
1. Extract the whole Windows zip, then open `Tanglaw.exe`. Windows may show "Windows protected your PC" because the app is not code-signed. Choose More info, then Run anyway.
2. Settings: choose the projector screen. Windows must be set to Extend (Windows + P), not Duplicate.
3. Songs, Import songs: choose the EasyWorship folder. It is usually `C:\Users\Public\Documents\Softouch\Easyworship`.
4. Press Turn on cameras. In each scene, double-click the camera under Sources to choose it. Press + in the Audio mixer to add your sound mixer.
5. Stream setup: paste the stream key from Facebook or YouTube. Test with a private or unlisted stream first.

## If it does not open
1. Extract the whole zip first (right-click, Extract All). Opening `Tanglaw.exe` from inside the zip does not work.
2. The first start can take a minute while Windows checks the files. A Tanglaw window should appear within seconds after that.
3. If nothing appears, open Task Manager, end every Tanglaw task, then open `Tanglaw safe mode.bat`.
4. The log is `%APPDATA%\Tanglaw\log.txt`. If there is no log, Windows or the antivirus stopped the app before it started.

## The studio
Every part of the window is a dock. Drag a tab to move it, drop it on another dock to stack them, or drag the lines between docks to resize.
- Docks menu: show or hide docks, and Lock docks so nothing moves by accident during a service.
- Layout menu: Studio, Slides only, Streaming, and Reset this layout. Each one keeps your own arrangement by itself, so you can switch and come back to it.
- The two small buttons on each dock open it in its own window, or make it fill the window.
- Preview is what comes next in the room. Scene preview is what comes next online. Show now and Transition send them out.
- Slides in Preview lists every slide of the thing you have lined up. Nobody sees these yet. Slides on screen lists the slides of what the projector is showing now; click one to jump to it.
- Pictures and videos can be moved, resized and cropped in Preview. Press Show now to send the change to the projector.
- To resize the logo screen, right-click the Logo button and choose Resize the logo.
- Right-click almost anything to see what you can do with it.
- To select several songs, files or service items, Ctrl-click, Shift-click, or drag a box from an empty part of a row. Drag by the name to move them.
- Studio mode off: clicking a scene sends it online at once.
- Appearance menu: dark, light, or same as Windows, and the opening animation on or off. A click or a key also skips it.

Blue means selected or next. Red always means on air.

## Keys
| Key | Action |
|---|---|
| Enter | Show what is in Preview |
| Space, →, ↓, Page Down | Next slide |
| ←, ↑, Page Up | Previous slide |
| 1 to 9 | Jump to that slide |
| B, C, L | Black, hide words, logo |
| Ctrl + F | Search |

## Choosing verses

Click a verse, then Shift-click another, or drag across them. Ctrl-click adds or removes one verse. They go together on one slide. For separate slides, change “All on one slide” in the Bible library.

## Finding verses
| Type | Finds |
|---|---|
| John 3:16-18, Juan 3:16, 1 cor 13 | That passage |
| Lamentations 3:22-23, 25 | Those verses of one chapter, together |
| living water | Verses with both words |
| "living water" | The words side by side |
| heal* | heal, healed, healing |
| "mark" | The word, when it is also the name of a book |

## Hymns
2,583 hymns whose words are in the public domain are included. Press **Hymn library** in Songs, or search as usual: they appear below your own songs. Using or editing one copies it into your songs, so the original stays as it was. Newer worship songs are under copyright. Import those from EasyWorship or type them in, with the licence your church has.

## Backgrounds
Twenty landscape photos and seven plain or moving backgrounds are included. Choose one with **Background** above the slides in Preview, by right-clicking an item in the service, or in a theme. Your own pictures in Media appear there too.

## Picture shapes
Select a picture or video in Media, then choose Fit (show all of it), Fill (trim the edges) or Stretch (change its shape to fill the screen). Sources have the same choices in their properties.

## Wireless TV
- Miracast TV: press Windows + K, connect, then choose the TV under Projector in Settings.
- TV browser: turn on "Phones, tablets and TVs on this Wi-Fi" in Settings, then open the address shown there on the TV and enter the code. If Windows Firewall asks, allow private networks. The TV shows slides, pictures and videos, not the camera picture, and it is silent until you press OK on the remote.

## Second hall, with camera and sound
1. Main PC: press Turn on cameras, then turn on "Phones, tablets and TVs on this Wi-Fi" in Settings.
2. Second hall PC (HDMI to its projector, audio to its speakers): open the `/hall` address from Settings in Chrome or Edge, enter the code and press Watch. It goes full screen and reconnects by itself.
- Both PCs must be on the same network. Turn off "AP isolation" or "guest network" on both routers. If Windows Firewall asks, allow private networks.
- Connect each PC to its router by LAN cable. Only the link between the routers should be wireless.
- Up to 3 halls can watch. Each one adds work for the main PC.

## Two halls, both ways
1. Main hall PC: cameras on, and "Phones, tablets and TVs on this Wi-Fi" on in Settings. Note the address and code.
2. Second hall PC: open Tanglaw (not a browser). Settings, Join another hall. Type the address and code, choose the projector, camera and microphone, then Join. It rejoins by itself after a restart.
3. Main hall: Media, "Second hall, live". Double-click to add it to the service, or press Show now to put it on the projector. Its sound plays from the projector's sound output.
4. For people online, use the "Both halls" or "Second hall" scene. The second hall's volume is in the Audio mixer.

Echo: Tanglaw never sends a hall its own sound back. It cannot stop a microphone from hearing the speakers in the same room. On the sound desk, do not send the PC's sound channel back into the feed that goes to the PC, and keep unused microphones muted.
Only one hall can send its camera at a time. Two more can watch.

## Choir: lyrics videos and scores
Open **Tools > Choir** and choose a piano accompaniment video that shows the sheet music, in 720p or higher. Reading a song of four minutes takes a minute or two.

- Check every slide. The words are usually right, but not always. Press a time to hear that part.
- Small words under the main words belong to another voice: blue for men, pink for women.
- **Starts here** moves a slide to the moment now playing. **Split** cuts a slide at the text cursor. **Undo** takes back the last change.
- **Make lyrics video** saves an MP4 and adds it to Media.
- The **Score** tab shows the same music as an assembled score. It is a draft: compare it with the video, and fix mistakes in MuseScore.
- No sheet music in the video? Paste the words, then play the song and press Space at each slide.

Only use videos that you may use this way. A channel can allow its own videos, but copies of a published song may need permission from its publisher.

## Updates
Tanglaw checks this page's Releases for a newer version. Press Update, then Restart now. It never updates by itself, and never restarts during a stream or recording. Help > Check for updates looks right away.

## For developers
`npm install`, then `node tools/get-ffmpeg.js` and `npm start`.
- Release: raise `version` in `package.json`, describe it in `CHANGELOG.md`, and push to `main`. Then on GitHub open Actions > Windows > Run workflow. GitHub builds it on Windows, runs `test/smoke.js`, and publishes it only if the test passes. Pushing a tag such as `v0.6.1` does the same.
- `node tools/build-release.js` builds into `dist`. `npm run tv` rebuilds the TV page from `app/screen.js`.
- `launcher.js`: starts the newest installed version. `lib/updater.js`: downloads and checks updates.
- `main.js`: windows, storage, network pages. `lib/encoder.js`: recording and RTMP. `lib/easyworship.js`: song import.
- `app/operator.js`: interface. `app/mixer.js`: online picture and sound. `app/screen.js`: projector drawing. `app/logic.js`: songs and verse references.
- `lib/choir`: the Choir window. `studio.js` handles windows and files, `worker.js` runs the reading in its own process: `pages.js` (still pages from the video), `sheet.js` (staves and note heads), `music.js` (bars and rhythm), `signs.js` (keys, sharps, flats), `words.js` (the words), `slides.js` (slides and second voices), `score.js` (MusicXML and pages). `app/choir.js` is its interface and `app/choir-draw.js` draws the video.
- Data is kept in `%APPDATA%\Tanglaw\library`.

## Licences
Docking: dockview-core, MIT licence (see `app/vendor`).
Choir: PaddleOCR text model (Apache 2.0), ONNX Runtime (MIT) and Verovio (LGPL 3.0), see `lib/choir/licenses`.
KJV text: github.com/farskipper/kjv, MIT licence. Words in [brackets] were added by the translators. Ang Biblia (1905): github.com/scrollmapper/bible_databases. Hymns: github.com/dexiadigi-cloud/hymn-desk (words checked against Hymnary.org), the Open Hymnal Project, github.com/emnextech/bible-hymns and other public hymnals. Landscape photos: see `app/bg/CREDITS.md`. Fonts are under the SIL Open Font License (see `app/fonts`). `ffmpeg.exe` is a separate GPL program: source at ffmpeg.org, build from github.com/eugeneware/ffmpeg-static.
