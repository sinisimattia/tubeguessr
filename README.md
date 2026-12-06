<div align="center">

# 🎬 tubeguessr

### You've seen a million thumbnails. Can you name the video?

**GeoGuessr, but for YouTube.** One thumbnail. No title, no channel, no clues.
Just you, your friends, and that flash of *"wait… I KNOW this one!"*

[How it plays](#-how-a-round-plays) · [Game modes](#-make-it-your-game) · [Streamer mode](#-streamer-mode-play-with-your-whole-chat) · [Roadmap](#-whats-next) · [Contributing](CONTRIBUTING.md)

</div>

---

## 🔥 How a round plays

```
 ┌──────────────────────────────────────────┐
 │  Round 3 of 10                ⏱ 0:24     │
 │  ┌────────────────────────────────────┐  │
 │  │                                    │  │
 │  │        [ the thumbnail ]           │  │
 │  │                                    │  │
 │  └────────────────────────────────────┘  │
 │  ▶ Thumbnail from YouTube                │
 │                                          │
 │  🔎 [ why is the sky▌                ]   │
 │     Why is the sky blue? · ChannelA      │
 │     Sky colours explained · ChannelB     │
 │                           [ LOCK IN ]    │
 └──────────────────────────────────────────┘
```

1. **👀 A thumbnail drops.** Everyone in the room sees the same one at the same moment.
   The clock only starts once it has loaded for every player, so a slow connection never
   costs you.
2. **🔎 Search the playlist.** Type what you think it is. Results show titles and channels,
   never thumbnails. That would be cheating.
3. **🔒 Lock it in.** No take-backs.
4. **🎉 The reveal.** The answer, everyone's guess, everyone's points, and the video itself,
   ready to play.

## 🏆 Scoring

| You guessed…                   | Points          |
| ------------------------------ | --------------- |
| ❌ The wrong channel           | 0               |
| 🟡 The right channel, wrong video | **1,000**    |
| ✅ The exact video             | **5,000**       |
| ⚡ …and you were *fast*        | **+ up to 500** |

The speed bonus melts away the longer you take. A perfect, instant round is worth
**5,500**. Ties share the podium.

## 🎮 Make it your game

Paste **any public YouTube playlist** (your favourite creator, a music mix, your own
channel) and tune the room:

- 🎯 **Guess the video**, or the easier **guess the channel**
- 🔁 **1 to 20 rounds**, **10 to 120 seconds** each
- 👁️ **Live picks**: once you've locked in, watch everyone else's guesses land in real time
- ⏳ **First-lock-in countdown**: the moment someone locks in, everyone else's clock drops to 15 seconds
- ⚡ **Speed bonus** on or off

Then share the link. **No accounts, no sign-up, no downloads.** Pick a nickname and play.
Up to **20 players** per room, and when the game's over, **Play again** keeps everyone
together for another round with fresh videos.

## 📺 Streamer mode: play with your whole chat

Built for creators who want their audience in the game:

- 🎙️ **You host, they play.** Run the game on stream while **up to 300 viewers** guess on
  their phones.
- 🙈 **Stream-safe.** Your screen never shows anyone's pick before the reveal.
- 📊 **Crowd picks.** Viewers who've locked in see what chat is guessing, as live percentages.
- 🥇 **Top-10 leaderboard**, plus every viewer's own rank, no matter how far down.
- ⏭️ **Skip** a round, 🚫 **remove** a troll (and keep them out).

## 🛡️ Fair play, by design

- The server never sends the title or the channel before the reveal: there's nothing in
  the page to peek at.
- Thumbnails are drawn on a canvas, so "copy image address" gives nothing away.
- Every player gets the same thumbnail, and the timer waits for everyone.
- tubeguessr plays by YouTube's rules: official thumbnails only, always credited, served
  straight from YouTube, and the video plays in YouTube's own player.

## 🚀 What's next

- [x] **Private rooms**: friends, links, every setting, both modes
- [x] **Streamer mode**: 300 viewers, stream-safe, skip and remove
- [ ] **Official playlists and presets**: curated packs, ready to play
- [ ] **Accounts and community playlists**: save, publish and favourite playlists
- [ ] **Ranked 1v1 duels**: matchmaking, a ladder, and bragging rights

## 🤝 Contributing

Want to run it locally, poke at the code, or add something? Everything technical (setup,
architecture, tests, conventions) lives in **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## 📄 License

[MIT](LICENSE) © 2026 Mattia Sinisi

<sub>tubeguessr is a fun, non-commercial fan project. It is not affiliated with, endorsed
by, or sponsored by YouTube, Google or GeoGuessr. tubeguessr uses YouTube API Services; see
the [YouTube Terms of Service](https://www.youtube.com/t/terms).</sub>
