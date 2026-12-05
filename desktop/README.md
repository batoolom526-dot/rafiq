# Rafiq for Windows

Your pixel companion lives just above the taskbar, walks around, talks in speech bubbles and
reacts to you. Clicks pass straight through to your apps except on Rafiq and her bubbles.

## Install
1. Download the latest `.exe` from the GitHub release **"Rafiq for Windows (latest)"**.
2. Run it. Windows may say **"Windows protected your PC"** because the app isn't code-signed yet:
   click **More info**, then **Run anyway**.
3. Rafiq appears above your taskbar. Her icon is in the notification area (near the clock):
   right-click it to hide her or quit.

## What works now (stage 2)
- Transparent always-on-top overlay, click-through except on Rafiq
- Walks along the taskbar, idles, waves, blinks, dresses by time and day (pajamas at night, Friday outfit)
- Click her: she jumps and says hi. Drag her: "Put me down!", then she falls back with gravity
- Speech bubbles type out with soft 8-bit blips; English, Palestinian Arabic and slang lines, jokes
- Adaptive frame rate (30 fps walking, 10 fps idle, slower on battery)

## Files you can edit
- `lines.js`: everything she says
- `buddies.js`: friends, cousins, pets and their chats
- `art.js`: looks and outfits

## Decided for later stages
- Weather: Bethlehem (31.7054, 35.2024). Weekend: Thursday and Friday.
- Snacks: pizza, shawarma, koshari, donut, coffee, watermelon, falafel, ramen, strawberry cake.
- Visit a friend's desktop: 12 Sparks per visit; the friend you visit gets a 3 Sparks gift.
  Friends only, never during focus or sleep hours, daily cap.

## Develop
```
npm install
npm start
```
