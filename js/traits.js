// Every trait in the game, as plain text so it is easy to read and rebalance.
//
//   @ Discipline | key | hue | what it covers
//   # Path | what it is | skill it trains | branch A | branch B | branch C
//   Ability | what it does | options
//
// Each path lists seven abilities. The first opens the path into three branches
// of two steps each. In order: start, C1, A1, A2, B1, B2, C2.
// Options (comma separated):
//   mp3            costs 3 MP                     2/rest, 1/day   limited uses
//   atk:spell      attack roll (spell, melee, ranged, unarmed)
//   save:Dex       the target rolls this save     dmg:2d6 fire    heal:1d8
//   +ac1 +hp5 +speed10 +init2                     always-on bonuses
//   train:heavy    armor training (light, medium, heavy, shield)
//   melee:d8 ranged:d8 unarmed:2d4                best weapon die you can use
//   expert:Stealth double proficiency             adv:Stealth     advantage
//   gain:5 hurt:10 temp:15                        restores MP, costs HP, gives temporary HP

const SOURCE = `
@ Strength | str | 20 | Lifting, breaking, grabbing and raw force
# Might | Move things that should not move | Athletics | Titan | Breaker | Pushing
Heavy Lifter | Carry, drag and lift twice as much as anyone your size. | adv:Athletics
Shove | As a bonus action, push a creature your size or smaller 10 ft. | save:Str
Boulder Toss | Hurl a rock, barrel or table up to 40 ft. | 2/rest, save:Dex, dmg:3d8 bludgeoning
Earthshaker | Stomp. Everyone within 15 ft is hit and knocked prone on a failed save. | 1/rest, save:Dex, dmg:4d8 bludgeoning
Door Crusher | Deal double damage to doors, walls, shields and objects. |
Unstoppable | Nothing can grapple, restrain or slow you by force, and rubble never slows you down. | +speed10
Bull Rush | Charge 20 ft and send everyone in your way sprawling. | 2/rest, save:Str, dmg:2d6 bludgeoning
# Fury | Trade caution for violence | Intimidation | Frenzy | War Cry | All In
Rage | For 1 minute, melee hits deal extra damage and you take half damage from weapons. | 2/rest, dmg:1d4 rage
Reckless Swing | Take advantage on a melee attack. Until your next turn, attacks against you have advantage too. |
Blood Rush | When you drop an enemy, move up to your speed and attack again. |
Last One Standing | While raging, falling to 0 HP leaves you at 1 HP instead. | 1/day
Terrifying Roar | Enemies within 30 ft are frightened of you for 1 round on a failed save. | 2/rest, save:Wis
Shared Fury | Allies who hear you deal extra damage on their next hit. | 1/rest, dmg:1d8 rage
All or Nothing | Put everything into one hit. It deals extra damage, and you lose your next turn. | 1/rest, dmg:5d8 rage
# Grappling | Get hold of them and keep hold | Athletics | Lock | Throw | Takedowns
Iron Grip | You can grapple with one hand, and creatures you hold have disadvantage to escape. |
Takedown | When you grapple a creature, you may also knock it prone. | save:Str
Choke Hold | A creature you hold cannot speak, shout or cast, and takes damage each round. | dmg:1d8 bludgeoning
Pin | Restrain a creature you hold. Attacks against it have advantage. | save:Str
Human Missile | Throw a creature you hold 20 ft. It and whatever it hits both take damage. | save:Dex, dmg:2d8 bludgeoning
Giant Wrestler | You can grapple and throw creatures up to two sizes larger than you. |
Slam | When you knock a held creature prone, hurt it too. | dmg:2d6 bludgeoning

@ Dexterity | dex | 158 | Speed, balance, reflexes and quiet hands
# Reaction | Act before the blow lands | Acrobatics | Untouchable | Riposte | Deflection
High Grounder | Advantage on your first attack of every fight. | +init2
Interceptor | Once per round, catch a projectile that would hit you. |
Dodger | Make an attack that hit you miss instead, once per round. | 3/rest
Slippery | When an area effect lets you save for half damage, a success means none. |
Parry | Once per round, use your reaction to reduce a melee hit. | dmg:1d10 blocked
Counterstrike | When you parry or a melee attack misses you, strike back at once. | +init2
Return to Sender | Throw a projectile you caught straight back. | atk:ranged, dmg:2d6 piercing
# Stealth | Be where nobody is looking | Stealth | Shadow Step | Infiltration | Hiding
Sneaker | You go unnoticed beyond 20 ft, even while walking. |
Hider | You can hide in nothing more than dim light or shadow. | adv:Stealth
Vanish | Hide as a bonus action, even in the middle of a fight. |
Ghost Walk | Turn invisible until you attack or 1 minute passes. | 1/rest
Climber | Climb virtually anything at full speed, ceilings included. |
Leave No Trace | Locks, traps and alarms you bypass show no sign you were there. | expert:Stealth
Strike from Nowhere | Attacking from hiding does not give you away if you miss. |
# Precision | One strike, in exactly the right place | Sleight of Hand | Ambush | Crippling Strikes | Light Fingers
Sneak Attack | Once per turn, add damage when you have advantage or an ally is beside the target. | dmg:1d6 precision
Smooth | Pick pockets, palm objects and swap items without being felt. | adv:Sleight of Hand
Deep Cut | Your sneak attack hits much harder. Roll this instead of the first die. | dmg:3d6 precision
Assassinate | A hit against a surprised creature is always a critical hit. |
Hamstring | On a sneak attack, halve the target's speed for 1 minute. | save:Con
Nerve Strike | On a sneak attack, the target loses its next action. | 1/rest, save:Con
Vanishing Act | Make a small object you are holding disappear, even while being searched. | expert:Sleight of Hand
# Mobility | Never stand still | Acrobatics | Runner | Tumbler | Leaping
Quick Feet | You move faster than most. | +speed10
Light Landing | Fall up to 40 ft without damage, and always land on your feet. |
Dash | Dash as a bonus action. | +speed10
Wall Runner | Run across walls and water as long as you end your turn on solid ground. |
Disengage | Leaving a creature's reach never provokes an attack. |
Tumble Through | Move through enemies' spaces, and gain advantage on your next attack when you do. | expert:Acrobatics
Great Leap | Jump 30 ft in any direction without a run-up. |
# Riding | At home in the saddle | Animal Handling | Charge | Trick Riding | Bonded Mount
Steady Seat | You cannot be thrown from a mount, and mounting takes no time. |
Whistle | Your mount comes to you from up to a mile away. |
Lance Charge | After riding 20 ft in a line, add damage to your hit. | dmg:2d8 piercing
Trample | Ride straight through your enemies. | 2/rest, save:Dex, dmg:4d6 bludgeoning
Side Saddle | Hang from your mount's side to take cover behind it. | +ac1
Flying Dismount | Leap from the saddle onto a target up to 20 ft away. | save:Str, dmg:2d6 bludgeoning
Kindred Mount | Your mount heals when you do and will never leave you. | +speed10

@ Constitution | con | 52 | Toughness, armor and staying alive
# Mitigation | Take the hit and shrug | Endurance | Stonewall | Bodyguard | Thick Skin
Blocker | Reduce the damage you take by 1 each round. |
Hardened | Ignore the damage from one attack. | 1/day
Mitigator | Reduce damage from every hit you take by 2. |
First Strike Guard | The first attack against you in each fight always misses. |
Step In | When an ally within 5 ft is hit, take the damage for them. |
Living Wall | Allies directly behind you cannot be targeted by ranged attacks. | +ac1
Numb | Take half damage from one attack. | 3/rest
# Regeneration | Wounds close on their own | Medicine | Self-Healing | Lifesteal | Second Wind
Sustainer | Heal 1 HP at the start of each of your turns while you are above 0. |
Survivor | Heal yourself without help or supplies. | 1/day, heal:1d8+4
Regenerator | Whenever you are hit, heal 2 HP afterwards. |
Regrowth | Regrow lost fingers, eyes and limbs over a long rest, or heal a great deal at once. | 1/day, heal:4d8
Leech | Heal 3 HP whenever you hit with a melee attack. |
Drain | On a melee hit, deal extra damage and heal that amount. | 2/rest, dmg:2d8 necrotic
Deep Reserves | Catch your breath and heal in the middle of a fight. | 2/rest, heal:2d8
# Armor | Learn to live inside steel | Endurance | Fortress | Second Skin | Field Armor
Light Armor | You are trained in light armor. | train:light
Medium Armor | You are trained in medium armor. | train:medium
Heavy Armor | You are trained in heavy armor. | train:heavy
Plated | While you wear armor, critical hits against you become normal hits. | +ac1
Unburdened | Armor never slows you or spoils your stealth, and you can sleep in it. |
Tailored Fit | Your armor moves with you. | +ac1, +speed5
Glancing Blow | Your armor soaks a whole hit and only needs patching. | 1/day
# Endurance | Outlast everything | Endurance | Iron Body | Refusal | Iron Guts
Tough | You have more to give than you look. | +hp5
Iron Stomach | Eat and drink anything. You resist poison and disease. |
Weatherproof | Heat, cold and thin air do not harm you, and you need only 2 hours of sleep. |
Mountain Heart | Your body is simply built differently. | +hp15
Stubborn | You have advantage on death saves. |
Not Today | When you would die, stand up with half your HP instead. | 1/day
Purge | Shake off any illness, poison or curse on yourself. | 1/day
# Pain | Turn hurt into strength | Endurance | Payback | Blood Price | Grit
Grit Your Teeth | Pain never makes you lose focus, drop anything or cry out. |
Walk It Off | End one condition that affects your body. | 2/rest
Payback | After you are hit, your next hit deals extra damage. | dmg:1d8 rage
Mutual Harm | When a melee attack hits you, the attacker takes damage too. | 3/rest, dmg:2d8 rage
Bleed for It | Take 10 damage to act twice this turn. | 1/rest, hurt:10
Red Mist | Take 10 damage to make your next hit devastating. | 1/rest, hurt:10, dmg:6d6 rage
Stand Back Up | Get up from being knocked down for free, and gain 10 temporary HP. | 1/rest, temp:10

@ Intelligence | int | 235 | Knowledge, planning and solving puzzles
# Arcana | Understand how magic works | Arcana | Unweave | Scroll Study | Identify
Magnet | Sense magic within 60 ft and point to its source. |
Discerner | Touch a magic item or effect to learn what it does. |
Counterspell | As a reaction, stop a spell being cast within 60 ft. | mp3
Dispel | End one magical effect you can see. | mp4
Scroll Reader | Cast from any scroll, even for magic you never learned. |
Spell Thief | After you see a spell cast, cast it once yourself before you rest. | 1/rest
Attunement | Use any magic item, even one made for somebody else. |
# Lore | You read about this once | History | Linguist | Monster Lore | Scholarship
Well Read | Ask the game master for one true fact about a place, people or legend. | 2/rest
Quick Study | After a night with a book, gain proficiency in its subject for a day. | 1/day
Polyglot | You read and speak every common language. |
Codebreaker | Crack ciphers, dead languages and magical writing given ten minutes. | expert:History
Naturalist | Recognise any creature and recall how it lives and fights. |
Known Weakness | Name a creature's weakness. Your party's next hit on it is a critical hit. | 1/rest
Walking Library | Add this to a check in a skill you have never trained. | 3/rest, dmg:1d6 bonus
# Tactics | Win before it starts | Investigation | Command | Duelling | Sizing Up
Read the Field | Learn the exits, cover and hazards of any place at a glance. | +init2
Study Foe | Learn a creature's AC, HP or best save. | 3/rest
Coordinate | An ally who can hear you moves or attacks right away. | 2/rest
Ambush Plan | With a minute to prepare, your whole party acts first and has advantage in round one. | 1/day
Predict | Impose disadvantage on an attack against you. | 3/rest
Checkmate | Pick one enemy each fight. Add extra damage to every hit. | dmg:2d6 precision
Share Notes | Allies add this to attacks against a creature you have studied. | dmg:1d4 bonus
# Investigation | Follow the thread to the end | Investigation | Deduction | Trapfinding | Reconstruction
Attentive | You always notice loot and anything out of place. |
Reconstruct | Study a scene to learn what happened there within the last day. |
Perfect Recall | Remember everything you have seen, heard or read, word for word. |
Only Answer | Ask one yes or no question about the scene. The answer is true. | 2/day, expert:Investigation
Trap Sense | Notice traps within 10 ft without searching, and know how they fire. |
Disarm | Take apart any trap you can reach, and keep the parts. | adv:Sleight of Hand
Echo of the Past | Watch the last ten minutes of a place replay itself. | 1/day
# Planning | You saw this coming | Investigation | Contingency | Sabotage | Preparation
Packed for This | You happen to be carrying one ordinary item you need. | 2/rest
Study the Route | Pick a place you will visit. Know its layout and guards. | 1/day
Plan B | Reroll any one roll you just made. | 2/rest
As I Planned | Explain how you prepared for this exact problem. You did. | 1/day
Weak Point | Spot how to break a machine, a building or a scheme. |
Bring It Down | Collapse a structure you have studied for a minute. | 1/rest, save:Dex, dmg:5d8 bludgeoning
Everyone in Place | Before a fight, move each ally wherever you like within 60 ft. | 1/rest

@ Wisdom | wis | 122 | Awareness, instinct, animals and calm
# Perception | See what others miss | Perception | Clear Sight | Danger Sense | Finding
Seeker | Notice secret doors and hidden entrances just by walking past. |
Seer | Notice hidden and invisible enemies within 30 ft. |
Night Eyes | See in total darkness as if it were daylight. |
True Sight | See through illusions, disguises and shapeshifting. | expert:Perception
Sixth Sense | You cannot be surprised, even asleep. | +init3
Perceptive | Spot the gap in a creature's guard. Your next attack on it has advantage. | 3/rest
Spotter | Point out a hidden enemy so your whole party can see it. | 2/rest
# Survival | At home where there are no roads | Survival | Hunting | Trailblazing | Tracking
Forager | Find food, water and shelter for six people anywhere. |
Tracker | Follow any trail less than a week old, and know who made it. |
Marked Prey | Mark a creature. You always know its direction and deal extra damage to it. | 1/rest, dmg:1d8 hunter
No Escape | Your marked prey cannot hide, turn invisible or outrun you. | adv:Survival
Pathfinder | Your group travels twice as fast and never gets lost. |
One with the Wild | Difficult ground never slows your group, and beasts leave you be. | expert:Survival
Read the Ground | Learn how many passed, how hurt they were and what they carried. |
# Beast Bond | Never travel alone | Animal Handling | Companion | Pack | Taming
Beast Speech | Understand animals and be understood by them. |
Animal Friend | Calm a hostile beast. | 2/rest, save:Wis
Loyal Companion | A beast up to your size joins you. It acts on your turn. | dmg:1d8+2 piercing
Dire Companion | Your companion grows a size and can carry you. | dmg:3d6+3 piercing
Borrowed Senses | See and hear through any animal within a mile. |
Call the Pack | Wild animals answer and fight beside you for 1 minute. | 1/day, dmg:4d6 piercing
Lasting Friend | A beast you have calmed remembers you and helps you when asked. | 1/day
# Medicine | Keep everyone breathing | Medicine | Surgery | Cleansing | First Response
First Aid | Stabilise a dying creature without a roll. |
Bandage | Patch up a creature you can touch. | 3/rest, heal:1d8
Stitch | Given ten minutes, treat serious wounds. | 2/day, heal:4d8
Back on Your Feet | A creature that dropped to 0 HP in the last minute stands up at once. | 1/day, heal:2d8
Antidote | End one poison or disease in a creature you can touch. | 2/rest
Clean Air | You and allies within 10 ft are immune to poison and disease. | expert:Medicine
Quick Hands | Treat somebody as a bonus action. | 2/rest, heal:2d8
# Insight | Know the person in front of you, and yourself | Insight | Still Mind | Open Book | Balance
Honest Eyes | You can tell when somebody is lying to your face. |
Centered | End one fear or charm effect on yourself. | 2/rest
Meditate | Clear your mind for ten minutes to recover 5 MP. | 1/day, gain:5
Unshakeable | You cannot be charmed, frightened or have your mind read. |
Read Intent | Learn what a creature wants most right now. | 2/rest
Old Soul | Ask what somebody has done that they regret, and know the answer. | 1/day, expert:Insight
Shared Calm | End fear and charm effects on everyone within 30 ft. | 1/rest

@ Charisma | cha | 350 | Presence, words, music and belief
# Persuasion | Get to yes | Persuasion | Diplomacy | Bargaining | First Impressions
Friendly Face | Strangers start out liking you unless given a reason not to. | adv:Persuasion
Good First Word | Hostile creatures who understand you will hear one sentence before attacking. |
Peacemaker | Stop a fight for 1 minute as long as nobody on your side attacks. | 1/day, save:Wis
Beloved | Name a town you have helped. Its people will hide, feed and defend you. |
Haggler | Buy at half price and sell at full price. |
Favor Owed | You know someone here who owes you. Call it in. | 1/day, expert:Persuasion
Open Door | Talk your way past one guard or gatekeeper. | 1/day, save:Wis
# Deception | Be whoever they expect | Deception | Disguise | Misdirection | Bluffing
Straight Face | Your lies show no tell, even to magic. |
Fast Talk | Stall or distract a creature for 1 round. | 2/rest, save:Wis
Many Faces | Put on a convincing disguise in one minute. | adv:Deception
Perfect Double | Copy a person's voice, walk and handwriting after an hour with them. |
Feint | Trick a foe in melee. Your next attack on it has advantage. |
Turncoat | Convince an enemy that its own ally betrayed it. | 1/rest, save:Cha, expert:Deception
Big Lie | A creature believes one thing you say for an hour. | 1/day, save:Int
# Performance | Hold a room, or a battlefield | Performance | Battle Music | Mockery | Inspiration
Entertainer | Perform for free food and lodging anywhere people gather. |
Inspire | Give an ally a die to add to any one roll. | 3/rest, dmg:1d6 bonus
Battle Song | While you play, allies who hear you add 1 to attacks and saves. |
Encore | Let an ally take their whole turn again. | 1/day
Cutting Words | An insult so sharp it hurts, and the target has disadvantage on its next attack. | save:Wis, dmg:1d6 psychic
Enthrall | Everyone watching you ignores everything else for 1 minute. | 1/rest, save:Wis, expert:Performance
Rousing Words | You and everyone who hears you gain 10 temporary HP. | 1/rest, temp:10
# Conviction | Swear something and mean it | Persuasion | Guardian Vow | Judgement | Mercy
Sworn Word | Swear an oath aloud. You have advantage on saves against anything that would make you break it. |
Lay on Hands | Heal a creature by touch. | 2/rest, heal:2d6
Aura of Courage | You and allies within 10 ft cannot be frightened. |
Aura of Protection | You and allies within 10 ft are harder to hit. | +ac1
Challenge | Call out one enemy. It has disadvantage to attack anyone but you. | 2/rest, save:Wis
Righteous Strike | On a melee hit, strike with the whole weight of your oath. | 2/rest, dmg:3d8 radiant
Take Their Pain | Move up to 20 damage from a creature you touch to yourself. | 2/rest
# Leadership | People follow you | Intimidation | Orders | Followers | Rallying
Strong Voice | Everyone within 100 ft hears you clearly and stops to listen. |
Rally | An ally you call to shakes off fear and heals. | 2/rest, heal:1d8
Point the Way | Pick a target. The next ally to attack it has advantage. | 3/rest
All Together | Every ally who can hear you may attack at once. | 1/day
Loyal Helper | An ordinary person joins you to carry, cook, guard and gossip. |
Small Army | Twelve volunteers will stand with you for one battle. | 1/day, dmg:4d8 volley
Last Stand | When things look worst, heal every ally who can hear you. | 1/day, heal:3d8

@ Magic | mag | 295 | Elements, spirits and changing shape
# Fire | Loud, bright and hard to stop | Arcana | Wildfire | Ember Craft | Burning Ground
Spark | Throw a bolt of fire up to 60 ft. | atk:spell, dmg:1d8 fire
Floor is Lava | Heat a 15 ft circle within 20 ft. It burns anyone who stands in it for 1 minute. | mp2, save:Dex, dmg:2d4 fire
Fire Tornado | A 20 ft cone of spinning flame. | mp3, save:Dex, dmg:4d6 fire
Explosion | Detonate a 20 ft circle within 90 ft. | mp5, save:Dex, dmg:8d6 fire
Firewall | Raise a wall of fire 30 ft long for 1 minute. | mp3, save:Dex, dmg:3d8 fire
Burning Weapons | Your party's weapons burn for 1 minute and add this to every hit. | mp4, dmg:1d8 fire
Ring of Fire | Fire circles you for 1 minute and burns anyone who comes close. | mp3, save:Dex, dmg:4d6 fire
# Ice | Sharp edges and slow enemies | Arcana | Ice Weapons | Deep Freeze | Chill
Ice Dagger | Conjure a dagger of ice and throw it up to 30 ft. | atk:spell, dmg:1d6 cold
Frost | Chill a creature. It is hurt and its speed is halved for 1 round. | mp1, save:Con, dmg:2d6 cold
Ice Scimitars | Twin blades of ice for 1 minute. Attack with both each turn. | mp3, atk:spell, dmg:4d6 cold
Ice Shurikens | Throw a storm of blades, split between targets within 60 ft as you like. | mp4, atk:spell, dmg:8d4 cold
Frozen Ground | Ice over a 30 ft circle. Creatures that move on it fall prone. | mp2, save:Dex
Entomb | Lock a creature in solid ice for 1 minute. It saves again each round. | mp5, save:Con, dmg:4d8 cold
Frostbite | Numb a creature so badly that it cannot attack on its next turn. | mp3, save:Con, dmg:3d8 cold
# Storm | Fast, noisy and everywhere at once | Nature | Lightning | Sky | Gales
Jolt | Shock a creature you can reach. It cannot react until its next turn. | atk:spell, dmg:1d8 lightning
Gust | Push everything in a 30 ft line back 15 ft. | mp1, save:Str
Chain Lightning | Lightning leaps between up to three targets within 60 ft. | mp3, save:Dex, dmg:4d8 lightning
Eye of the Storm | Call a storm for 1 minute. Each turn, drop a bolt on anyone beneath it. | mp5, save:Dex, dmg:5d10 lightning
Feather Wind | You and your party fall slowly and jump three times as far for 10 minutes. | mp2
Flight | You fly at double your speed for 10 minutes. | mp4
Whirlwind | Lift everyone in a 15 ft circle, then drop them. | mp3, save:Str, dmg:4d6 bludgeoning
# Stone | Shape the ground under everyone's feet | Nature | Bulwark | Quake | Shaping
Pebble Shot | Fire a stone as hard as a sling. | atk:spell, dmg:1d8 bludgeoning
Shape Stone | Mold a 5 ft cube of rock or earth like clay. | mp1
Stone Skin | For 10 minutes, a creature you touch takes half damage from weapons. | mp3
Raise Wall | Pull a stone wall 40 ft long and 10 ft high out of the ground. | mp4
Tremor | Shake a 30 ft circle. Creatures in it are hurt and knocked prone. | mp3, save:Dex, dmg:3d8 bludgeoning
Swallow | Open the ground under a creature and close it again. | mp5, save:Str, dmg:6d8 bludgeoning
Tunnel | Open a 30 ft tunnel through earth or rock. | mp3
# Growth | Roots, vines and patient green things | Nature | Thicket | Orchard | Vines
Root | Restrain one medium or two small creatures within 30 ft. | mp1, save:Str
Vine | A vine you command grabs, swings, trips or carries. It can restrain a large creature. | mp2, save:Str, dmg:2d6 bludgeoning
Sap | Flood a 40 ft square. Small creatures are stuck and larger ones are slowed. | mp3, save:Str
Walking Tree | Wake a tree to fight for you for 1 minute. It can restrain huge creatures. | mp5, atk:spell, dmg:4d10 bludgeoning
Goodberry | Grow ten berries. Each heals a little and counts as a meal. | mp2, heal:1d4
Lifebloom | A flower heals everyone within 15 ft at the start of their turn for 1 minute. | mp4, heal:1d8
Thorn Cage | Trap a creature in thorns that hurt it when it moves. | mp3, save:Str, dmg:4d6 piercing
# Moon | Healing, shields and quiet light | Medicine | Mending | Moonshield | Moonlight
Heal | Mend a creature within 30 ft. | mp1, heal:1d8
Moonlight | Cast soft light that shows hidden things and keeps undead away. |
Rejuvenate | Heal and split the total between any creatures you can see. | mp3, heal:4d8
Second Dawn | Bring back a creature that died within the last day. | mp6, 1/day, heal:2d8
Protect | Raise a dome 15 ft wide that absorbs 10 damage. | mp2
Patience | Release the healing you have been holding back, all at once. | mp3, 1/rest, heal:6d8
Moonbeam | A beam of cold light burns enemies and reveals shapeshifters. | mp3, save:Con, dmg:4d8 radiant
# Light | Burn away what hides in the dark | Religion | Dawn | Blessing | Smiting
Guiding Bolt | A streak of light. The next attack against the target has advantage. | atk:spell, dmg:1d8 radiant
Smite | When you hit with a weapon, add a burst of light. | mp2, dmg:2d8 radiant
Banish Undead | Undead and spirits within 30 ft flee you for 1 minute. | mp3, save:Wis, dmg:3d8 radiant
Sunburst | Blinding light fills a 30 ft circle. | mp5, save:Con, dmg:6d8 radiant
Bless | Three creatures add this to every attack and save for 1 minute. | mp2, dmg:1d4 bonus
Sanctuary | Nothing can harm a creature you choose until it attacks. Lasts 1 minute. | mp4, save:Wis
Blazing Smite | A heavier smite that also blinds for 1 round. | mp4, save:Con, dmg:5d8 radiant
# Shadow | Borrow power from the dark | Religion | Draining | Grave | Curses
Shadow Bolt | Launch a bolt of darkness up to 90 ft. | atk:spell, dmg:1d10 necrotic
Hex | Curse a creature. Your hits on it deal extra damage for 1 hour. | mp1, dmg:1d6 necrotic
Wither | Drain a creature. It has disadvantage on Strength and attacks for 1 minute. | mp3, save:Con, dmg:4d8 necrotic
Dark Bargain | Take 10 damage to recover 6 MP. | 2/day, gain:6, hurt:10
Speak with Dead | Ask a corpse three questions. | mp2
Raise Dead | A corpse rises and serves you until dawn. | mp4, 1/day, dmg:2d6 necrotic
Spreading Curse | When a creature you cursed falls, the curse jumps to another within 30 ft. |
# Summoning | Call something else to do it | Arcana | Great Callings | Familiar | Spirits
Unseen Hand | A floating hand moves and carries small things within 30 ft. |
Summon Spirit | A small elemental fights beside you for 1 minute. | mp2, atk:spell, dmg:2d6 force
Greater Summons | Call something large. It lasts 1 minute and obeys you. | mp5, atk:spell, dmg:5d8 force
Open Gate | Link two places you have stood in. The door stays open for 1 minute. | mp6, 1/day
Small Companion | A little spirit animal scouts for you and shares its senses. | mp1
Swap Places | Trade places with your familiar, a summon or a willing ally within 60 ft. | mp2
Spirit Swarm | Three small spirits fight beside you for 1 minute. | mp4, atk:spell, dmg:6d6 force
# Shapeshifting | Your body is a suggestion | Nature | Beast | Mimicry | Small Shapes
Claws | Grow claws for your unarmed strikes. They count as magical. | unarmed:1d6
Small Form | Turn into a cat, bird, rat or fish for up to 1 hour. | mp2
Beast Form | Turn into a wolf, bear or big cat for 10 minutes and gain 15 temporary HP. | mp3, temp:15, dmg:3d6 slashing
Monster Form | Turn into something huge for 1 minute and gain 40 temporary HP. | mp6, temp:40, 1/day, dmg:5d10 slashing
Borrowed Face | Look exactly like a person you have seen for 1 hour. | mp2
Adapt | Grow gills, wings, night eyes or a climbing grip for 1 hour. | mp3
Tiny Form | Become as small as an insect for 10 minutes. | mp3
# Mind | Change what they see and think | Arcana | Illusion | Dominion | Telepathy
Small Illusion | Create a small, silent image within 60 ft. |
Whisper | Speak in the mind of anyone you can see. They can answer. |
Mirror Images | Three copies of you appear. Attacks hit a copy first until all three are gone. | mp3
Living Nightmare | Show a creature its worst fear for 1 minute. | mp5, save:Wis, dmg:4d10 psychic
Sleep | Creatures in a 20 ft circle fall asleep for 1 minute or until hurt. | mp3, save:Wis
Obey | A creature obeys one short order that will not kill it. | mp4, save:Wis
Mind Link | Your whole party can talk silently at any distance for an hour. | mp3

@ Weapons | wpn | 200 | Blades, bows, fists and shields
# Melee | Up close with steel | none | Great Weapons | Twin Blades | Swordplay
Common Weapons | You are trained with melee weapons up to d6. | melee:d6
Rare Weapons | You are trained with melee weapons up to d8, and better at blocking with them. | melee:d8, +ac1
Epic Weapons | You are trained with melee weapons up to d10. | melee:d10
Legendary Weapons | You are trained with every melee weapon, and can sweep two adjacent enemies in one swing. | melee:d12
Off Hand | Attack with a second light weapon as a bonus action. |
Blade Dance | Take an extra melee attack every turn. | +ac1
Disarming Strike | On a melee hit, knock the weapon from their hand. | 2/rest, save:Str
# Ranged | Keep your distance | none | Long Shot | Quick Shot | Steady Aim
Common Range | You are trained with ranged weapons up to d6, with a reach of 30 ft. | ranged:d6
Rare Range | You are trained with ranged weapons up to d8, with a reach of 50 ft, and enemies beside you never spoil your aim. | ranged:d8
Epic Range | You are trained with ranged weapons up to d10, with a reach of 75 ft. | ranged:d10
Legendary Range | You are trained with every ranged weapon, reach 120 ft, and ignore cover. | ranged:d12
Rapid Fire | Take an extra ranged attack every turn. |
Arrow Storm | Hit every creature in a 20 ft circle. | 1/rest, save:Dex, dmg:5d8 piercing
Pinning Shot | On a hit, nail the target to the ground so it cannot move. | 2/rest, save:Str
# Unarmed | Your hands are enough | none | Flurry | Inner Force | Combos
Punch | Your fists count as real weapons. | unarmed:1d6
Combo | Strike with fists, knees and elbows, and push the target back 5 ft. | unarmed:2d4
Storm of Fists | A blur of blows. | unarmed:3d4
Hundred Hands | Your strikes land harder, and once per rest you can attack every creature within reach in one turn. | 1/rest, unarmed:3d6
Adept | On an unarmed hit, disarm the target or knock it prone. | save:Dex
Stunning Palm | On an unarmed hit, the target loses its next turn. | 2/rest, save:Con
Finisher | End a combo with a kick that sends them flying 15 ft. | 2/rest, save:Str, dmg:3d8 bludgeoning
# Shields | The best weapon has a flat side | none | Phalanx | Bashing | Guarding
Shield Training | You are trained with shields. | train:shield
Raise Shield | As a reaction, add 3 to your AC against one attack. | 3/rest
Cover Ally | Allies beside you add 2 to their AC while you hold a shield. |
Shield Wall | Hold your ground. Attacks from the front have disadvantage until you move. | +ac1
Bash | Hit with your shield as a bonus action. | save:Str, dmg:1d8 bludgeoning
Ricochet | Throw your shield at up to three targets. It comes back. | 2/rest, atk:melee, dmg:3d8 bludgeoning
Reflect | Block a spell aimed at you and send it back. | 1/rest
# Throwing | Everything is a weapon once | none | Trick Throws | Heavy Throws | Quick Hands
Good Arm | Throw anything you can lift in one hand up to 60 ft. | ranged:d6
Fan of Knives | Hit up to three targets at once. | 2/rest, save:Dex, dmg:3d4 piercing
Ricochet Throw | Bounce a throw around corners and behind cover. |
Boomerang | Whatever you throw comes back to your hand. |
Spear Thrower | Throw spears, axes and hammers with real weight. | ranged:d10
Impale | On a thrown hit, the weapon sticks and keeps hurting. | 2/rest, dmg:3d8 piercing
Hail of Blades | Empty your belt at everyone in a 20 ft cone. | 1/rest, save:Dex, dmg:6d4 piercing

@ Crafting | cra | 86 | Making, mending and inventing
# Smithing | Better gear from the same metal | Smithing | Weapons | Armor | Toolmaking
Repair | Fix any broken mundane object given ten minutes. |
Forge | Make any common weapon, armor or tool from raw materials. |
Sharpen | During a rest, hone one weapon. It adds this to every hit until your next rest. | dmg:1d4 slashing
Masterwork Blade | Craft a weapon with a +2 bonus, one at a time. | expert:Smithing
Reinforce | During a rest, give one creature's armor +1 AC until the next rest. |
Masterwork Plate | Craft armor that halves one damage type of your choice. | expert:Smithing
Perfect Tool | Make a tool built for one exact job. It cannot fail at it once. | 1/day
# Alchemy | Boil it and see | Alchemy | Remedies | Volatiles | Potions
Herbalist | Find and name useful plants, and brew simple potions from them. |
Healing Potion | Brew potions during a rest. Anyone can drink one. | 3/rest, heal:2d4+2
Elixir | Brew a drink that grants speed, strength or sharp senses for an hour. | 2/day
Panacea | Brew one dose that heals and cures any curse, poison or disease. | 1/day, heal:6d8
Firebomb | Throw a flask that bursts in a 10 ft circle. | 3/rest, save:Dex, dmg:3d6 fire
Acid Flask | Melt through armor, locks or flesh. The target loses 2 AC until it is repaired. | 2/rest, save:Dex, dmg:4d8 acid
Potent Brew | Brew one far stronger healing potion. | 1/rest, heal:4d8
# Runes | Write magic into things | Arcana | Weapon Runes | Ward Runes | Spell Runes
Glowing Rune | Mark an object to glow, chime or warm up when you say so. |
Bind Rune | Store one spell you know in an object. Anyone can release it once. | 1/day
Rune of Striking | Mark a weapon. It counts as magical and deals extra damage until your next rest. | 1/rest, dmg:1d6 force
Rune of Returning | A marked weapon flies back to its owner's hand from any distance. |
Alarm Rune | Mark a doorway or camp. You know at once when it is crossed. |
Warding Rune | Mark a creature. The next time it would drop to 0 HP, it stays at 1. | 1/day
Rune Trap | Leave a rune that bursts when stepped on. | 2/rest, save:Dex, dmg:4d8 force
# Gadgets | It will probably work | Tinkering | Machines | Traps | Lockbreaking
Tinker | Build small devices such as lighters, music boxes and grappling hooks. |
Lockpicks | Open any ordinary lock without a roll, given a minute. |
Clockwork Helper | A cat-sized machine carries, watches and follows simple orders. |
Turret | Set up a machine that fires each round for 1 minute. | 1/rest, atk:ranged, dmg:2d8 piercing
Snare | Set a hidden trap that restrains whoever springs it. | 3/rest, save:Dex
Minefield | Bury charges in a 20 ft square. | 1/day, save:Dex, dmg:6d6 fire
Skeleton Gadget | Open any lock, even a magical one. | 1/day
# Cooking | An army marches on its stomach | Survival | Feasts | Strange Dishes | Comfort Food
Camp Cook | Make a good meal from almost anything. Nobody in your party goes hungry. |
Hot Meal | Serve food during a rest. Everyone heals a little more. | 1/rest, heal:1d8
Hearty Feast | Feed your party before a hard day. Everyone gains 10 temporary HP. | 1/day, temp:10
Banquet | A meal so good that enemies will sit down and talk over it. | 1/day, save:Wis
Fire Pepper | One bite lets the eater breathe fire once. | 2/rest, save:Dex, dmg:3d6 fire
Monster Chef | Cook a monster to borrow one of its traits for an hour. | 1/day
Taste of Home | A favorite dish ends fear, sorrow and exhaustion. | 1/day
`;

// For each ability in a path: the ability it follows, and its XP cost. The first
// step always costs 1, the second 2 and the third 3.
const FOLLOWS = [null, 0, 0, 2, 0, 4, 1];
const COSTS = [1, 2, 2, 3, 2, 3, 3];
// Costs before each path had three branches. Older saves are refunded the difference.
export const OLD_COSTS = [1, 2, 3, 4, 3, 4, 3];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseOptions(text) {
  const o = { bonus: {}, train: [], adv: [], expert: [] };
  for (const raw of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    let m;
    if ((m = raw.match(/^mp(\d+)$/))) o.mp = +m[1];
    else if ((m = raw.match(/^(\d+)\/(rest|day)$/))) o.uses = { max: +m[1], per: m[2] };
    else if ((m = raw.match(/^\+(ac|hp|speed|init)(\d+)$/))) o.bonus[m[1]] = +m[2];
    else if ((m = raw.match(/^(atk|save):(\w+)$/))) o[m[1]] = m[2];
    else if ((m = raw.match(/^(gain|hurt|temp):(\d+)$/))) o[m[1]] = +m[2];
    else if ((m = raw.match(/^dmg:(\S+) (\w+)$/))) { o.dmg = m[1]; o.dmgType = m[2]; }
    else if ((m = raw.match(/^heal:(\S+)$/))) o.heal = m[1];
    else if ((m = raw.match(/^(melee|ranged|unarmed):(\S+)$/))) o[m[1]] = m[2];
    else if ((m = raw.match(/^(train|adv|expert):(.+)$/))) o[m[1]].push(m[2]);
    else throw new Error(`Unknown trait option: ${raw}`);
  }
  return o;
}

export const DISCIPLINES = [];
export const PATHS = new Map();
export const ABILITIES = new Map();

for (const line of SOURCE.split('\n').map((l) => l.trim()).filter(Boolean)) {
  const parts = line.replace(/^[@#] /, '').split('|').map((s) => s.trim());
  if (line.startsWith('@')) {
    const [name, key, hue, about] = parts;
    DISCIPLINES.push({ name, key, hue: +hue, about, paths: [] });
  } else if (line.startsWith('#')) {
    const [name, about, skill, a, b, c] = parts;
    const disc = DISCIPLINES.at(-1);
    const path = { id: `${disc.key}.${slug(name)}`, name, about, skill: skill === 'none' ? null : skill, disc, abilities: [], branches: [[c, 1, 6], [a, 2, 3], [b, 4, 5]].map(([label, first, second]) => ({ label, steps: [first, second] })) };
    disc.paths.push(path);
    PATHS.set(path.id, path);
  } else {
    const [name, text, options = ''] = parts;
    const path = DISCIPLINES.at(-1).paths.at(-1);
    const step = path.abilities.length;
    const needs = path.abilities[FOLLOWS[step]] || null;
    // Saved characters store these ids, so renaming an ability needs a migration.
    const ability = { id: `${path.id}.${slug(name)}`, name, text, step, cost: COSTS[step], needs, path, ...parseOptions(options) };
    path.abilities.push(ability);
    ABILITIES.set(ability.id, ability);
  }
}
