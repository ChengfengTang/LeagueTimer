# LeagueTimer

Track enemy summoner spell and ultimate cooldowns in League of Legends. Runs in any browser, on a second monitor or your phone.

## How to use it

1. Pick the five enemy champions and their summoner spells.
2. Click a spell or ultimate when the enemy uses it. Click it again to clear it.
3. Use **-5s** if you noticed the cast late, or **+5s** to add time.
4. Update **Ult rank**, **Ability haste** and **Summoner haste** as the game goes on. Changes apply to the next timer you start.

Ability haste affects ultimates and summoner haste affects summoner spells. Both use `cooldown × 100 / (100 + haste)`.

Your game is saved in the browser, so timers survive a reload.

## Cooldown data

Champions, icons and cooldowns load from Riot's [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) and follow the latest patch, so there's nothing to update by hand.

- Some ultimates, such as Corki's and Shyvana's, have no usable cooldown in that data. Enter one under **Ult cooldown** to time them.
- Smite isn't timed, because the data lists only the gap between uses, not how long a charge takes to come back.

## Development

```bash
npm install
npm run dev      # local server
npm test         # unit tests
npm run build    # type check and build to dist/
```

LeagueTimer isn't endorsed by Riot Games. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
