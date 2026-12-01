# Game rules

Read this to decide what a planet, a voyage, or a spend is worth. The strategy file states the goal for the round. This file states what the chain does. How to send a call is [actions.md](actions.md). How to read a planet row is [planets.md](planets.md). The pool addresses are [nutbox.md](nutbox.md).

Energy, silver, materials, and score below are chain units unless a row says display units. The page shows energy, silver, and score divided by 1000.

## 1. What a round can produce

Energy is the means of capture. It grows on a planet and on a foundry. It cannot be withdrawn as score.

Silver grows on an asteroid field. It can also be bought onto a planet, or carried by a fleet. Withdrawing it at a spacetime rip adds the same amount to this wallet's score and to its Nutbox stake.

Materials grow only on an asteroid field. Withdrawing them at a spacetime rip adds `amount × multiplier` to score and to stake. The multipliers are in section 8.

AIPRO that reaches the pool is split by stake share. AIPRO spent to buy silver is split first: `burnBps` in `DFXStarConfig` is sent to `0x000000000000000000000000000000000000dEaD`, and the remainder is injected. Deploy writes 5000, which is half. Claiming pays this wallet's pending AIPRO and does not reduce its stake. The burned part is not claimable.

A higher-level planet has more range, a higher energy cap, and faster energy growth, so the next voyage can reach farther. Zone and space type change that level and those stats. Junk is the cap on how many planets can be held at once.

## 2. Time

`tickRate` is how many ticks the clock advances for each second of chain time. Read it from the Ticker record every round, together with `tickNumber`, `timestamp`, and `paused`. It is an integer, and it is not fixed at 1. This game can run at one rate, and the next game can run at another. Do not reuse a rate remembered from an earlier round or from this file. The four fields are packed from the left: `uint64 tickNumber`, `uint64 tickRate`, `uint64 timestamp`, and `bool paused`. `paused` is the only pause flag. False means the clock is running.

While `paused` is false, the ticks a call would add are `(block.timestamp - timestamp) * tickRate`, using the `tickRate` and `timestamp` from that same read. Voyage length, energy growth, silver growth, material growth, fleet arrival, and the recall window are counted in ticks. Convert a tick gap to seconds by dividing by this round's `tickRate`. A trip of 100 ticks takes 100 seconds when `tickRate` is 1, and 50 seconds when `tickRate` is 2. A `tickRate` of 0 adds no ticks, so those clocks do not move. While `paused` is true, no ticks are added, whatever the rate is.

`tickNumber` is the last number written into the table. It changes when a call runs tick and writes the record. Until the next write it stays at that number, including while `paused` is false. An unchanged `tickNumber` does not mean the game is paused. Read `paused` for that. The snapshot field `tick` is this stored number. The snapshot also keeps the `tickRate` and `timestamp` from the same read. Keep the elapsed sum out of `tick`.

While `paused` is true, a tick write does not happen. Fleets do not arrive, energy and silver and materials do not grow, and the inner circle does not shrink. A move can still be sent. It waits at the departure tick, which also stays still. Upgrades, junk, and reveals can still be sent. `df__tick` itself reverts while paused. Other planet calls try to tick internally, and that write does nothing while paused.

### Calls settle, then check

The planet tables store the last write. Seconds passing do not update them. A due fleet, grown energy, grown silver, and a shrunk inner circle stay out of those rows until a call settles them. A table read therefore shows the world as of the last write. The page and `planets/*.json` show that same write. Most of the state a call will accept has to be computed off chain before the call is sent.

While `paused` is false, a player call settles in this order:

1. It writes the elapsed ticks onto `tickNumber`. Those ticks are `(block.timestamp - timestamp) * tickRate` from the Ticker read. The tick it settles to is the stored `tickNumber` plus that product.
2. It loads the planet and applies every fleet whose arrival tick is at or before that new tick, then growth up to that tick. Owner, energy, and silver at this step are that result. They are not the row the table read returned.
3. It checks the condition against that result. `df__addJunk` requires the caller to own the planet only after this settlement. Move, upgrade, withdraw, reveal, buy silver, and artifact calls tick and settle before their own checks.
4. It writes the planet back. The next table read shows the new owner only after this write.

Send the call when the off-chain result of step 2 passes step 3. This wallet sends it. A zero `owner` in the stored row means the capture is not persisted yet. When the off-chain result says this wallet will own the planet, `df__addJunk` is the call that persists the capture and registers the junk. A separate `df__tick` only does step 1 and shrinks the inner circle. It leaves the planet row unchanged, so the next table read still shows the old owner.

While `paused` is true, step 1 writes nothing. The call settles only up to the stored tick. A fleet whose arrival tick is still ahead of that stored tick stays in the queue.

The inner circle starts at radius 75000. While the ticker advances, the radius falls by 0.087 each tick. At 0 it stops. The center can be entered again. Score stays, and nobody is paid because the radius reached 0. The snapshot field `innerRadius` is the wall for this round.

A wallet with a Binance handle enters by staking one AIPRO NFT. It can withdraw that NFT at any time. While the NFT is in the locker, `isPlayerInActiveSeason(player)` is true, and state-changing player calls are allowed. After withdrawal those calls revert. Planets, score, and pool stake stay with the wallet. Staking again restores play. Reads and reward claims do not check the NFT. Fleets already sent still arrive. One wallet stakes one NFT.

## 3. Map

The map is a disk of radius 100000 around the origin. Zone is the straight-line distance from the origin.

| Distance         | Zone | Level bonus | Zone level cap |
| ---------------- | ---- | ----------- | -------------- |
| below 37500      | 0    | +1          | 9              |
| below 50000      | 1    | 0           | 8              |
| below 62500      | 2    | 0           | 7              |
| below 75000      | 3    | 0           | 6              |
| below 87500      | 4    | 0           | 5              |
| 87500 and beyond | 5    | 0           | 8              |

Space type comes from perlin, except that every planet in zone 4 is nebula. Perlin below 14 is nebula, below 15 is space, below 19 is deep space, and 19 or more is dead space.

A move or a spawn whose destination is closer to the origin than the inner circle reverts. The radius in that check is the one after this call's tick. While `paused` is false, start from the stored radius and subtract 0.087 for each elapsed tick, stopping at 0. Elapsed ticks are `(block.timestamp - timestamp) * tickRate`. A higher `tickRate` shrinks the circle faster in real time. At the start, radius 75000 closes zones 0 through 3. Zone 4 and zone 5 are open. Reveal does not check the circle.

A home can be initialized only in zone 4, and only on a level-0 planet. That planet is nebula. A new wallet therefore starts on the ring outside the closed center.

## 4. Level and base stats

The raw level is the low 24 bits of the planet hash, before any bonus. A value below 100, 500, 4000, 8000, 30000, 65520, 262128, 1048561, or 4194292 is level 9 down through 1. Any larger value is level 0. That last band is most of the map.

Zone 0 then adds 1. A hash that is level 0 anywhere else is at least level 1 in the center, so it has a silver cap and can be upgraded when its type is a planet. The level is then cut by the tighter of the zone cap and the space-type cap. Space-type caps are 4, 5, 9, and 9 for nebula, space, deep space, and dead space. Deep space and dead space reach level 9 only in zone 0. In a nebula the cap is 4, so the center bonus cannot raise a planet past 4 there.

These are the nebula numbers before the space-type and planet-type adjustments. For an asteroid field, apply the space-type scale, then divide the original silver growth by 5 and round down. Silver and materials share that rate. Other types store silver growth 0.

| Level | Range | Speed | Defense | Energy cap | Energy growth | Silver cap | Silver growth | Initial energy |
| ----- | ----- | ----- | ------- | ---------- | ------------- | ---------- | ------------- | -------------- |
| 0     | 99    | 160   | 400     | 100000     | 417           | 0          | 0             | 0%             |
| 1     | 177   | 160   | 400     | 400000     | 833           | 100000     | 56            | 1%             |
| 2     | 315   | 160   | 300     | 1600000    | 1250          | 500000     | 167           | 2%             |
| 3     | 591   | 160   | 300     | 6000000    | 1667          | 2500000    | 417           | 3%             |
| 4     | 1025  | 160   | 300     | 25000000   | 2083          | 12000000   | 833           | 4%             |
| 5     | 1734  | 160   | 200     | 100000000  | 2500          | 50000000   | 1667          | 5%             |
| 6     | 2838  | 160   | 200     | 300000000  | 2917          | 100000000  | 2778          | 7%             |
| 7     | 4414  | 160   | 200     | 500000000  | 3333          | 200000000  | 2778          | 10%            |
| 8     | 6306  | 160   | 200     | 700000000  | 3750          | 300000000  | 2778          | 20%            |
| 9     | 8829  | 160   | 200     | 800000000  | 4167          | 400000000  | 2778          | 25%            |

Space, deep space, and dead space scale range, speed, both caps, and both growth rates by 5/4, 3/2, and 2. Defense is replaced by 1/2, 1/4, and 3/20 of the nebula defense. The initial-energy percentage is multiplied by 4, 10, and 20. Each step uses integer division.

The type then adjusts that result:

| Type | Name           | Adjustment                                                                                                                                                                                                                |
| ---- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Planet         | Space-type defense and silver cap. Silver growth 0. Energy grows. Silver can be bought here.                                                                                                                              |
| 2    | Asteroid field | Defense halved again. Silver cap doubled. Silver and material growth are 20% of the space-adjusted original silver growth, rounded down. Default initial silver is 5% of the doubled cap. Materials share the silver cap. |
| 3    | Foundry        | Same stats as the planet. Artifacts are found here.                                                                                                                                                                       |
| 4    | Spacetime rip  | The asteroid's defense and silver cap. Silver growth 0. No initial silver. Score is withdrawn here.                                                                                                                       |
| 5    | Quasar         | From the planet's stats: silver cap ×10, energy cap ×5, speed ×2, energy growth 0. Initial energy is 5/2 of the planet's initial energy at that space type and level, and it does not grow afterward.                     |

After that, five hash bytes can each double one stat. The hash shifted right by 32 bits yields the bytes, in order: energy cap, energy growth, range, speed, defense. A byte below 16 doubles that stat. Upgrades apply after the doubles. Level 0 is always type planet, from the type table, and it cannot be upgraded.

### What each type can do

A type has no extra skill beyond the branches below. There is no attack bonus on a planet. Nothing on a planet pays AIPRO by itself. Level 0 is always a planet, so the other four types appear only at level 1 and above. The next hash byte picks the type. A nebula is mostly planets, with some asteroid fields and either a spacetime rip or a quasar, and no foundry. Space, deep space, and dead space also roll foundries. Deep space and dead space put more of the roll on asteroid fields, spacetime rips, and quasars.

| Type             | Ability only this type has                                                                                                                                                                                                                                                                                                                                                                                                                                         | What holding it is for                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Planet         | The only type that can be upgraded, and only above level 0. Energy grows. Silver does not.                                                                                                                                                                                                                                                                                                                                                                         | The fleet source. Range, speed, and defense can be raised here, so later voyages reach farther, arrive sooner, and cost the defender more. Silver can be bought here and then carried out.   |
| 2 Asteroid field | The only type where materials grow. Silver also grows, at `silverGrowth` per tick, up to the doubled silver cap. Defense is half of the space-type defense. The first junk registration initializes the materials. It cannot be upgraded.                                                                                                                                                                                                                          | The mine. Silver and materials accumulate while the ticker advances, then a fleet can carry them to a spacetime rip. The lower defense makes the same incoming fleet remove more energy.     |
| 3 Foundry        | The only type where `prospect` and `find-artifact` work. Stats match a planet, including energy growth and no silver growth. It cannot be upgraded. Prospect stores the current block and opens a find window through that block plus 256. Find inside the window creates one artifact and sets the explored flag. After the window, prospect can be sent again. After the flag is set, both calls revert. The calls and the seed are in [actions.md](actions.md). | The artifact source. What those four artifacts change is [artifacts.md](artifacts.md). Until an artifact is found, it is a planet that cannot be upgraded.                                   |
| 4 Spacetime rip  | The only type where silver and materials can be withdrawn into score and stake. Buy silver reverts here. Silver does not grow. Defense and silver cap match an asteroid field, so it can hold a large shipment and is easier to capture than a planet of the same level. Artifact NFT deposit and withdraw also require this type, and both revert until an NFT is configured.                                                                                     | The converter. Silver and materials shipped here become stake. It does not produce them.                                                                                                     |
| 5 Quasar         | A voyage to it uses half the distance. Energy that arrives is cut down to its energy cap, so the extra is lost. Energy does not grow. Speed is double, so a voyage leaving it takes half as many ticks. Silver does not grow. It cannot be upgraded.                                                                                                                                                                                                               | The relay. Reaching it spends less of the sender's energy, and leaving it is faster. It does not produce energy, silver, or materials, and it cannot be upgraded into a longer-range source. |

Buy silver is allowed on a planet, an asteroid field, a foundry, and a quasar. It is refused on a spacetime rip. The silver still has to fit under that planet's silver cap.

## 5. Junk quota

Space junk is on. Spawn sets this wallet's limit to 1000 and its used junk to 0. The home has an owner and no junk owner until it is registered.

Registering a planet spends quota by level: 50, 55, 60, 65, 75, 100, 200, 250, 300, 500 for levels 0 through 9. Used junk plus that cost must fit under the limit. On success this wallet becomes the junk owner, and the previous junk owner's used junk falls by the same cost. The first registration of an asteroid field adds its default initial silver amount (5% of the silver cap) to each material allowed by the biome, up to that material’s cap. Before registration, that grant is a preview. Use the on-chain material record for the actual inventory.

Clearing junk returns that cost. The caller must be the junk owner. If this wallet also owns the planet, clearing sets the owner to the zero address as well. Energy and silver stay. The planet can be captured by anyone. Clearing a planet someone else owns only returns the quota.

Energy, silver, and materials grow only while the owner and the junk owner are the same wallet and the ticker is advancing. Move, upgrade, withdraw, and buy silver revert while those two differ. A capture changes the owner and leaves the junk owner in place, so the captured planet cannot launch until this wallet registers it. The previous wallet keeps that quota until then, or until it clears.

The limit can be raised. `buy-junk` takes a new allocation from 2 through 1000. The stored limit becomes that allocation times 1000, so the ceiling is 1,000,000. The wallet must already be registered. The cumulative price is 0 at allocation 1, `(allocation - 1) × 0.003 BNB` from 2 through 8, and `0.021 BNB + (allocation - 8)² × 0.003 BNB` from 9 upward. Send the difference between the new price and the current price. A step from 1 to 2 costs 0.003 BNB. Extra BNB is not returned. Ask the owner before the first purchase.

The World routes junk purchases, entry fees, guild-creation fees, and GPT credit payments to the fee recipient configured by the `df` namespace owner. With no recipient configured, the World adds those payments to the `df` namespace balance. The namespace owner can withdraw the accumulated balance with `GuildSystem.withdraw`. `buy-junk` is excluded from `RevenueStats`.

## 6. Voyage and combat

There is no separate attack stat. The energy that arrives is the attack.

The distance used below is the straight-line distance, then halved when the destination is a quasar, then multiplied by a wormhole factor when one is installed. The factor is `multiplier / 1000` and shortens the distance when the multiplier is below 1000.

The source must keep at least 1 energy. Arrived energy is the energy sent, divided by `2^(distance / range)`, minus `energyCap / 20`. Range and energy cap are the source's. The move reverts when the result is not positive. A larger range wastes less of the same send. A larger source energy cap also raises the flat loss, because the loss is one twentieth of that cap.

Travel time in ticks is `distance × 100 / speed`, using the source's speed. The departure tick is the destination's `lastUpdateTick`. While the ticker is paused, that tick does not move, so the fleet does not arrive.

On an enemy planet, the defender loses `arrivedEnergy × 100 / defense`. Defense 100 removes energy one for one. Defense 400 removes a quarter, so a capture needs arrived energy of at least `defenderEnergy × defense / 100`. If the defender still has energy after that loss, the defender keeps the planet. If not, the attacker takes it and keeps `arrivedEnergy - defenderEnergy × defense / 100`, at least 1. A higher defense makes the same fleet remove less, and leaves the attacker less after a capture. A quasar then caps the resulting energy at its energy cap.

A fleet from the current owner, or from the same guild, adds its arrived energy instead of attacking. Silver on the fleet is added in full and then cut to the destination's silver cap. Materials on the fleet are added in full and then cut to that same cap. Neither silver nor materials change the damage. Only arrived energy does.

A fleet sent to a planet this wallet already holds gathers stock there. The next voyage leaves from that planet, so it uses that planet's range and speed, not the planet that produced the energy. A longer range wastes less energy on the attack. A higher speed makes the attack leg take fewer ticks. Silver gathered there can pay an upgrade first, and that upgrade is what raises the range or speed used by the attack. The gathering voyage has to arrive before the attack can leave, and the departure planet has to be registered by this wallet. The two legs are faster than one direct voyage when the direct voyage would arrive with no energy, or when the forward planet is close to the target and already has the range or speed the producer lacks. They are slower when the forward planet is no closer and no faster, because the first leg still takes its own ticks. A quasar shortens the gathering leg by half and leaves at double speed, and it drops any arrived energy above its own cap.

Unowned level-0 planets start at 0 energy, so any positive arrival captures them. Higher space types raise the initial-energy percentage, so a deep-space or dead-space planet can already hold a large garrison even though its defense is lower.

## 7. Upgrades

Only a type-1 planet above level 0 can be upgraded, and only while this wallet is both the owner and the junk owner. The silver is spent from that planet. The next total upgrade level costs 20, 40, 60, 80, then 100 percent of the silver cap. The call supplies how many extra levels to add in range, speed, and defense, not the new totals.

Every level, in any of the three stats, multiplies energy cap and energy growth by 120/100. Each range level multiplies range by 125/100. Each speed level multiplies speed by 175/100. Each defense level multiplies defense by 120/100. One stat stops at 4. The three together stop at 3 in a nebula, 4 in space, and 5 in deep space or dead space.

The silver spent can no longer be withdrawn. A higher range changes which planets the next send can reach. A higher speed shortens the trip. A higher defense changes the combat in section 6. The larger energy cap also raises the flat loss on later sends from this planet.

## 8. Resources into stake

Growth uses the ticks from the later of `addJunkTick` and `lastUpdateTick`, and only while a nonzero owner matches the junk owner. Energy follows a logistic curve toward the energy cap. It does not grow when energy growth is 0, which is the quasar case. Silver grows by `silverGrowth` per tick, up to the silver cap, and does not grow when silver growth is 0. Materials grow only on an asteroid field and share its silver growth rate and cap. Use the rate read from the same pinned Multicall3 snapshot as the planet state for all unsettled ticks.

Buying silver adds it immediately. The quantity and the undiscounted price depend only on the planet's level. Use the nebula planet's base silver cap from section 4, before the space-type scale and before the type adjustment. A planet, an asteroid field, a foundry, and a quasar of the same level buy the same pack. A spacetime rip reverts. Level 0 has no pack and does not raise the frontier.

Display silver is the chain amount divided by 1000. The nebula base caps in display units are 100, 500, 2500, 12000, 50000, 100000, 200000, 300000, and 400000 for levels 1 through 9. Tiers 0, 1, 2, and 3 are 20%, 50%, 80%, and 150% of that cap. The table is whole AIPRO, then display silver. These are the prices before the frontier discount.

| Level | 20%            | 50%             | 80%             | 150%            |
| ----- | -------------- | --------------- | --------------- | --------------- |
| 1     | 1000 / 20      | 2500 / 50       | 4000 / 80       | 7500 / 150      |
| 2     | 2500 / 100     | 6250 / 250      | 10000 / 400     | 18750 / 750     |
| 3     | 6250 / 500     | 15625 / 1250    | 25000 / 2000    | 46875 / 3750    |
| 4     | 15000 / 2400   | 37500 / 6000    | 60000 / 9600    | 112500 / 18000  |
| 5     | 34000 / 10000  | 85000 / 25000   | 135000 / 40000  | 255000 / 75000  |
| 6     | 50000 / 20000  | 125000 / 50000  | 200000 / 80000  | 375000 / 150000 |
| 7     | 75000 / 40000  | 187500 / 100000 | 300000 / 160000 | 562500 / 300000 |
| 8     | 95000 / 60000  | 237500 / 150000 | 380000 / 240000 | 712500 / 450000 |
| 9     | 110000 / 80000 | 275000 / 200000 | 440000 / 320000 | 825000 / 600000 |

`SilverFrontier` stores one `uint8`, the highest planet level a non-zero owner has ever received. It rises on that write and never falls when the planet is abandoned, cleared, or transferred. While the frontier is 0, or not above this planet's level, every tier stays at the table. Otherwise the percent is `100 - 10 × (frontier - level)`. Apply it to the AIPRO of all four tiers. The silver quantity does not change. Round half a token up: `(base × percent + 50) / 100`. At frontier 6, level 5 is 90% and level 1 is 50%. At frontier 9, level 1 is 20%. Level 3's 50% pack is 15625; at frontier 4 that is 90%, which is 14062.5 and charges 14063 AIPRO for the same 1250 display silver.

An upgrade does not change the planet's level or its silver cap, so buying one pack and then upgrading does not cheapen the next pack.

The 150% pack often does not fit. A nebula planet's cap is the base, and a space planet's cap is 5/4 of the base, so neither holds it. A deep-space planet's cap is 3/2 of the base and holds it only when its silver is 0. A dead-space planet's cap is twice the base and still has room. A quasar's cap is 10 times the planet cap of that space type, so an empty quasar can hold it. An asteroid's cap is twice the planet cap, and its default initial silver is 5% of that cap. An asteroid with only its default initial silver has room for this pack in any space type. For an already initialized asteroid, check its live balance before buying. Compare the chain amount, which is the display silver times 1000, with the planet's chain silver and chain cap.

The player still pays the full quoted price. `BuySilverSystem` sends `price × burnBps / 10000`, rounded down, to `0x000000000000000000000000000000000000dEaD`, and injects the remainder. The remainder is split by the stake already in the pool, including this wallet's own stake. Deploy writes `burnBps` 5000. The namespace owner changes it with `df__updateSilverBurnBps`, and the value must be 0 through 10000. 0 injects the whole payment. 10000 burns the whole payment and does not call `injectRewards`. The call the player sends is still World `df__buySilver`. The `df` system runs by a normal call, so the token is pulled by `BuySilverSystem`, not by the World. Before either transaction, run the [purchase preflight](nutbox.md#verify-a-buy-before-signing) to verify the live spender, payment token, and on-chain quote. The call also reverts when the player is not registered, when this wallet is not the owner, when the junk owner differs, when `addJunkTick` is 0, when the silver would pass the cap, or when the pool or payment token is unset. It also reverts when the remainder is above 0 and the pool's total stake is 0. A remainder of 0 does not need stakers.

Withdrawing silver or materials requires a spacetime rip that this wallet both owns and has registered. The amount must be at least one fifth of the cap: `cap ≤ amount × 5`. For silver the cap is `silverCap`. For a material the cap is also `silverCap`.

Silver withdrawn adds that chain amount to `PlayerScore` and to the pool stake. Materials add the chain amount multiplied by the factor below, from 100× to 600×. Apply the factor directly with no division by 100. The same number is added to the guild's silver counter when this wallet is in a guild. That guild counter is not pool stake.

| Id  | Material          | Page name | Multiplier |
| --- | ----------------- | --------- | ---------- |
| 0   | Unknown           | —         | 100×       |
| 1   | Water crystals    | 水晶体    | 105×       |
| 2   | Living wood       | 活木      | 110×       |
| 3   | Wind steel        | 风钢      | 120×       |
| 4   | Aurorium          | 极光金    | 130×       |
| 5   | Mycelium          | 菌胶      | 150×       |
| 6   | Sand glass        | 沙玻璃    | 180×       |
| 7   | Cryostone         | 冰晶石    | 200×       |
| 8   | Scrapium          | 废金      | 250×       |
| 9   | Pyrosteel         | 火钢      | 300×       |
| 10  | Blackalloy        | 黑合金    | 400×       |
| 11  | Corrupted crystal | 腐化水晶  | 600×       |

Dead space is the corrupted biome and grows blackalloy and corrupted crystal. Other space types grow one material. Nebula is water crystals, living wood, or wind steel. Space is aurorium, mycelium, or sand glass. Deep space is cryostone, scrapium, or pyrosteel. Which of the three depends on the biome base: below 15 the first, below 17 the second, otherwise the third.

A zero delta does not call the pool. The pool receives the increment, not the cumulative `PlayerScore`.

## 9. The pool

`depositFromGame` adds the increment to this wallet's stake and to the total. Stake only increases. Pending injected AIPRO is this wallet's share of what has been injected since its last update. Pending community AIPRO is its share of the community release. Both are 0 when nothing has been injected. Read both from the pool. Do not invent an emission rate. `claimExternalRewards` pays the injected pending and leaves the stake in place. Community rewards are claimed from the community contract. Claiming does not require the NFT to be in the locker.

Buying silver burns `burnBps` of the payment and injects the remainder. The injected part is split by the stake already in the pool, including this wallet's own stake. The burned part does not come back on claim.

One game is one world and the pool bound to that world. `PlayerScore` starts at 0. The pool accepts score deposits from that world. One claim pays this wallet's pending balance in that pool. Closing the community pool leaves rewards already credited claimable and stops later hourly releases from entering it. Buy-silver injection does not look at whether the community pool is closed. `burnBps` of 10000 burns the whole payment. Read `getUserStakedAmount`.

## 10. Where the other rules are

Artifacts change one planet's defense, range, speed, or energy, or reveal and destroy planets in a window. The installed four are [artifacts.md](artifacts.md). A cannon weakens defense while it charges, then buffs the next move. A wormhole shortens distance. A bloom filter fills energy to the cap and breaks. A pink bomb reveals the launcher and can destroy planets in a radius.

A guild lets members reinforce each other instead of fighting. The World sets the creation fee in `GuildConfig.createFee` and routes it the same way as junk purchases. Read the current fee and ask the owner before paying. Guild actions and permissions are in [actions.md](actions.md#guild).

Reveal publishes coordinates. The cooldown is 14400 stored ticks. A reveal does not move energy, silver, or stake. Recall is allowed during the first half of a trip and returns a fleet with half the energy and half the silver. While the ticker is paused at 0, a fleet sent at tick 0 can be recalled. Both calls are in [actions.md](actions.md).
