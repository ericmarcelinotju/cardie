# Which card games can cardie run?

cardie runs a game from data: zones, decks, triggers, combinations, resources and a turn setup. Cards carry any
attributes the game needs (suit and rank, or cost, attack and defense); rules name the attributes they read. This page lists the common
families of card games and how well that data can express them today. "Players check it" means the table
lets the move happen and the players enforce that rule themselves, as at a real table.

| Family                      | Examples                                             | Status    | Notes                                                                                                                                                                                                         |
| --------------------------- | ---------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Climbing / shedding         | Big Two, President, Dai Di                           | Supported | Combinations, "beats the last play", pass rounds. Preset: Big Two.                                                                                                                                            |
| Matching / shedding         | Crazy Eights, Mau-Mau, Switch                        | Supported | "Any one of" checks, draw pile with reshuffle, skip / reverse / draw-2. Preset: Crazy Eights. Players name the suit after an 8.                                                                               |
| Trick-taking                | Hearts, Spades, Whist, Oh Hell                       | Supported | Follow suit, fixed trump, points per card, winner leads. Preset: Hearts. Bidding and "hearts broken" are checked by players.                                                                                  |
| Patience / solitaire        | Spider, Klondike, FreeCell                           | Supported | Build-down checks, run moves, reveal, collect a finished run. Preset: Spider.                                                                                                                                 |
| Draw and discard            | Rummy, Gin, Canasta                                  | Partly    | Manual End turn, draw limit, take the top discard. Melds can be checked with combinations; scoring is kept by the host.                                                                                       |
| Fishing / collecting        | Go Fish, Old Maid, Happy Families                    | Partly    | Give cards and draw work; asking and drawing blindly from another hand are done by players.                                                                                                                   |
| Comparing / betting         | Poker, Blackjack, Baccarat                           | Partly    | Dealing, hidden hands and scores (as chips) work; bets, pots and hand comparison are by players.                                                                                                              |
| War / beggar-my-neighbour   | War, Egyptian Ratscrew                               | Partly    | Players play from hand; collecting a won pile into a hand is done with Take on an "any" zone.                                                                                                                 |
| Creature / resource battles | Trading-card-style duels, Demon King's Journey rooms | Partly    | Cost paid from a resource (mana, energy), attack vs defense checks, damage counters with automatic defeat, life as a resource. Preset: Creature Duel. Card abilities and who attacks what are played by hand. |
| Trumps with changing trump  | Euchre, 500, Pinochle, Bridge auction                | Partly    | Trick play works with one fixed trump per board; a trump chosen each hand needs the board reloaded or players to check it.                                                                                    |

## Not yet expressible as data

- **Card abilities** written on cards ("when this enters, draw a card"): triggers belong to zones, not to cards.
- **Per-player areas** (a tableau or meld area for each player) — use one zone per seat for now.
- **Bidding and contracts**, and a trump chosen during play.
- **Bets and pots**; scores can stand in for chips.
- **Hand-to-hand blind draws** (Old Maid) and **asking** (Go Fish) as rules.
- **End-of-hand scoring rules** (e.g. "shoot the moon"); the host adjusts scores.
