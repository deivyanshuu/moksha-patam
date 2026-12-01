# Moksha Patam · मोक्ष पटम्
### The Game of Self-Inquiry

An online version of the ancient Indian board game Moksha Patam (also known as Gyan Chaupar or Paramapadham), the ancestor of snakes and ladders. Every square is a teaching, and every landing is a prompt to reflect together.

- **Play with friends online.** Create a room, share the link, and up to 8 people can join from their own phones or laptops.
- **Or play on one device.** Pass-and-play mode works fully offline.
- **Hindi or English first.** Switch anytime (the अ / A button). Board labels, teachings, questions and the whole interface change language.
- **Journey log.** Each player's ladders (ups), snakes (downs), the virtues they landed on and the vices they faced are tracked live, with an ups-and-downs graph.
- **Saved and exportable.** Every journey is saved automatically in the browser (see *Saved journeys* on the start screen) and can be downloaded as a flowchart image (PNG) to keep or share.
- **Bhagavad Gita shlokas.** About 30 key squares (moha, mada, karma-yoga, krodha, bhakti, brahman…) carry a Gita verse in Devanagari, with transliteration and meaning. When you land there it is recited aloud in the device's Hindi voice over a soft tanpura drone. Toggle recitation with the ॐ button.
- **Real chanting where it's freely available.** Verses 3.27, 3.35 and 3.37 play human chanting recorded by NehalDaveND (Wikimedia Commons, CC BY-SA 4.0; see `audio/CREDITS.md`). Players choose *Recorded*, *Browser voice* or *Off* in the ॐ Sound menu.
- **Organic sound.** Wooden dice clatter, a snake's hiss, a halo shimmer for ladders, a temple bell for birth, and a conch plus bell for moksha. All of it is synthesised in the browser, with no audio files.
- No accounts, no server, no build step. It's just static files.

## How to play
1. Everyone starts off the board. Roll a **6** to be born: you enter at *janma* (1) and move to *moha* (6).
2. **Ladders** (virtues) lift you; **snakes** (vices) pull you down.
3. A 6 gives you another roll (up to three in a row).
4. Land exactly on **68 · brahman** to attain *moksha*. A roll past 72 is lost.
5. Read each square aloud and discuss its "Reflect together" question.

## Put it on GitHub Pages (free)
1. Create a new **public** repository on github.com (e.g. `moksha-sopan`).
2. On the repo page, choose **Add file → Upload files** and drag in everything in this folder: `index.html`, `style.css`, `app.js`, `data.js`, `data-hi.js`, `i18n.js` and `README.md`. Commit.
3. Go to **Settings → Pages**. Under *Build and deployment*, set **Source: Deploy from a branch**, **Branch: main / (root)**, then **Save**.
4. After a minute your game is live at `https://<your-username>.github.io/moksha-sopan/`.

## How online rooms work
The room lives in the browser tab of whoever clicks **Create a room**. Everyone else connects directly to that tab with WebRTC, using the free public [PeerJS](https://peerjs.com) broker to find each other.

- Keep the host tab open while playing. If the host refreshes, the game is saved and reopens with the same code. Friends reconnect automatically.
- Players who drop out keep their place. If it's their turn, the host can **Skip turn**, and after 20 seconds it moves on automatically.
- On a few very strict networks (some corporate or school Wi-Fi), direct connections can be blocked. Switching to mobile data usually fixes it.

## Customising
Everything on the board lives in `data.js`: the square names, teachings, questions, row colours, the snake and ladder positions, and which squares count as virtues and vices. Hindi text is in `data-hi.js`, and the interface wording in both languages is in `i18n.js`.

Saved journeys live in each player's own browser (localStorage). Clearing site data removes them, so download the flowchart image to keep one for good.
