# LeagueTimer

Track enemy summoner spell, ultimate and ability cooldowns in League of Legends. Runs in any browser, on a second monitor or your phone.

## How to use it

1. Pick the five enemy champions and their summoner spells.
2. Click a spell or ability when the enemy uses it. Click it again to clear it.
3. Use **-5s** if you noticed the cast late, or **+5s** to add time.
4. Click **Rank** under an ability when the enemy levels it, or right-click to go back. Ranks start at 1, and abilities with the same cooldown at every rank don't have one.
5. Update **Ability haste** and **Summoner haste** as the game goes on.

Rank and haste changes apply to the next timer you start. Ability haste affects ultimates and abilities, and summoner haste affects summoner spells. Both use `cooldown × 100 / (100 + haste)`.

Your game is saved in the browser, so timers survive a reload.

## Voice

**Voice** starts timers from speech and can say when a spell is back. Recognition runs on your computer, in Chrome or Edge 139, or Firefox 160, or later. The first time, the browser downloads speech recognition: about 230 MB for English or 120 MB for Chinese.

1. Click **Voice**, then **English** or **中文**. Allow the microphone if the browser asks.
2. Say who, then what: “mid flash”, “Ahri ultimate”, “bottom heal”. In Chinese: 中单闪现, 阿狸大招, 下路治疗.
3. For Q, W and E, the ability’s name works better than the letter: “Akali shroud”. Chinese recognition often misses Q, W, E and R, so say 大招 for an ultimate.
4. Say “undo that” or 撤销 to take back the last timer you started by voice.

Saying a command again restarts a running timer. Ordinary talk is ignored. Headphones keep the microphone from hearing the alerts.

On Windows, turning the microphone on can lower other sounds, including the game. In Sound settings, open the Communications tab and choose **Do nothing**.

## Tracked abilities

Every ultimate is tracked, plus the basic abilities worth waiting out: escapes, defensive spells and strong crowd control with a cooldown of 16 seconds or more at rank 1. To change the list, edit `src/lib/tracked.ts`.

## Charges

Amumu Q, Corki R, Milio E, Nilah E and Teemo R store several uses. The number on the icon is how many are left.

- Each click uses one charge. Charges come back one at a time, and the icon turns grey only when none are left.
- To give a charge back, right-click the ability. On the page you can also click **+1** under it.
- LeagueTimer assumes the enemy has every charge until you record their first cast.

## Overlay

**Open overlay** moves the timers into a small window that stays in front of League. The page and the overlay share the same timers.

1. In League, press Esc and set **Video → Window Mode** to **Borderless**. Nothing can stay in front of the game in Full Screen.
2. Open LeagueTimer in Chrome, Edge or Firefox 151 or later, and click **Open overlay**. Keep the LeagueTimer tab open.
3. Drag the overlay where you want it, and drag its edges to resize it.

**Customize overlay** sets the layout (tall or wide), which enemies and timers appear, and whether you can edit ability ranks, ability haste (AH) and summoner haste (SH) there.

Clicking the overlay takes keyboard focus from the game until you click back in the game.

Overlays only work on `https://` addresses and `localhost`, which is a browser rule.

## Cooldown data

Champions, icons and cooldowns load from Riot's [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) and follow the latest patch, so there's nothing to update by hand.

- Recharge times for abilities with charges come from [CommunityDragon](https://www.communitydragon.org/), because Data Dragon leaves them out.
- Bel'Veth's, Shyvana's and Tahm Kench's ultimates have no usable cooldown in that data. Enter one under **Ult cooldown** to time them.
- Smite isn't timed, because neither source lists how long a charge takes to come back.

## Development

```bash
npm install
npm run dev      # local server
npm test         # unit tests
npm run build    # type check and build to dist/
```

LeagueTimer isn't endorsed by Riot Games. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
