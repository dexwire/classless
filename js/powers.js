// What every ability does when the app plays it out on the map. The words in
// traits.js say what an ability is. The short codes here say what happens, so
// each one works the same with or without a dungeon master.
//
//   Name: codes with spaces between
//
// Used on purpose. First who it reaches, then what happens to them:
//   self party allies foes | foe6 friend6 spot12 (steps away) | burst2 (around you)
//   rush6 (run there and hit) | go6 (move there) | rad2 (how wide) | free (costs no action)
//   Damage, healing and the roll to resist come from traits.js.
// Always on:            +code
// Happens by itself:    when:what sets it off:what happens
// sheet: it only changes numbers on the character sheet.
// dm: the app cannot play this one, so it needs a dungeon master.
import { ABILITIES } from './traits.js';
import { wornOn } from './gear.js';

const SOURCE = `
# str.might
Heavy Lifter: +shove:1
Shove: free foe1 push:2
Boulder Toss: spot8 rad0
Earthshaker: burst3 prone
Door Crusher: +lock:5
Unstoppable: +rubble +immune:Grappled,Restrained
Bull Rush: rush4 push:1 prone
Tree Swing: burst2
Mountain Lift: dm
Wall Breaker: unlock
Shield Splitter: foe1 soft:2
Heave Ho: +shove:1
Domino: foe1 near prone
Unmatched: self luck:1 sure
# str.fury
Rage: free self each:5 halve:5
Reckless Swing: free self aim:1 exposed:1
Blood Rush: +killact
Last One Standing: when:drop:1
Terrifying Roar: burst6 fright:1
Shared Fury: free allies next
All or Nothing: free self next lose
Whirling Rage: burst1
Fed by Battle: +killheal:1d8
Challenge the Biggest: foe6 taunt:2
Echoing Roar: foes weak:2
Leap and Smash: rush4
Too Angry to Die: when:drop:1
Living Storm: free self each:20
# str.grappling
Iron Grip: +hold
Takedown: foe1 prone
Choke Hold: foe1 only:held dmg mute:2
Pin: foe1 hold
Human Missile: foe1 near push:4
Giant Wrestler: +shove:1
Slam: free foe1 only:held dmg
Sleeper Hold: foe1 sleep
Joint Lock: foe1 only:held weak:2
Hurl Aside: free foe1 push:3
Catch and Toss: foe1 push:4 prone
Leg Sweep: burst1 prone
Crushing Weight: foe1 only:held dmg
Titan's Embrace: foe1 dmg hold mute:3
# str.climbing
Sure Grip: +rubble
Strong Swimmer: dm
Up Its Leg: foe1 weak:2 open:2
Neck and Neck: foe1
Cliff Hanger: +res:falling +rubble
Rope Leader: dm
Lungs of Iron: +res:poison
Grab the Horns: foe1 turn:1
Bring Down the Beast: foe1 prone
Rockfall: spot8 rad2
Thin Air: +res:cold
Rescue Dive: friend12 fetch
Undertow: foe1 hold
Top of the World: go12
# str.giant-blood
Big Boned: +shove:1
Loom: foe1 taunt:2
Grow: self temp each:5:1d4
Towering: self temp each:5:1d6
Giant's Reach: +reach:1
Pluck: foe2 weak:2
Heavy Steps: burst1 slow:2
Stomp Flat: foe2 prone
Hard to Hurt: sheet
Backhand: burst1 prone
Shoulder Ride: dm
Voice Like Thunder: burst6
Old Giant Tongue: +tongue:Giants_and_dragons +talk:1
Walk Among Giants: self temp each:20:2d6
# dex.reaction
High Grounder: +open
Interceptor: when:shot:miss
Dodger: when:hit:miss
Slippery: +evasion
Parry: when:melee:block
Counterstrike: +counter
Return to Sender: foe12
Blur: free self veil:1
Not There: +steps:1
Redirect: foe1
Perfect Guard: free self guard:3
Cut from the Air: when:allyshot:miss
Spell Swat: when:spell:none
Time Slows: free self act
# dex.stealth
Sneaker: +hide:2
Hider: +hide:3
Vanish: +hide:2 +quickhide
Ghost Walk: self invis
Climber: +rubble
Leave No Trace: +trap:2
Strike from Nowhere: +hide:2
Smoke Out: party veil:2
Shadow Walk: go12
Through the Keyhole: +hide:1
Borrowed Uniform: foe6 only:folk charm:3
Blend In: +hide:2
Hush: party aim:1
Unseen: self invis veil:10
# dex.precision
Sneak Attack: +sneak:1d6
Smooth: +steal:2
Deep Cut: +sneak:3d6
Assassinate: +surprise
Hamstring: free self rider:slow:5
Nerve Strike: free self rider:stun:1
Vanishing Act: +steal:1
First Blood: +first:2d6
Heartseeker: free self next sure
Blind Spot: free self rider:blind:1
Silence Them: free self rider:mute:1
Quick Swap: foe1 weak:2
Sticky Fingers: +pick
One Perfect Strike: self next sure
# dex.mobility
Quick Feet: sheet
Light Landing: +res:falling
Dash: free self steps
Wall Runner: +rubble
Disengage: +steps:1
Tumble Through: +through
Great Leap: free go6
Full Tilt: free self steps:2
Hit and Run: +steps:1
Slip Free: free self shake
Cartwheel: +immune:Prone +steps:1
Wall Jump: +rubble
Air Step: +steps:1
Never Touched: free self quick:10 shake
# dex.riding
Steady Seat: +steps:2
Whistle: dm
Lance Charge: +charge:2d8
Trample: rush6 rad1
Side Saddle: +veilshot
Flying Dismount: rush4
Kindred Mount: +regen:1
Ride Them Down: rush6 prone
Circle Strike: +steps:1
Standing Rider: +immune:Prone
Pass the Reins: friend2 quick:3
Shared Shield: when:hit:miss
Any Beast: +talkbeast
Unbroken Charge: rush12 rad1
# dex.rope-work
Handy Rope: +steal:1
Good Knot: +hold
Lash: foe3
Yank: foe3 weak:2 prone
Hook and Line: free go12
Swing Through: rush6
Hogtie: foe1 only:held hold:5
Whirling Chain: burst2
Around the Neck: foe3 pull:3
Get Over Here: foe12 pull:12
Safety Line: friend12 fetch
Tripwire: burst3 prone
Hammock: +rest:4
Dancing Rope: burst4 hold
# dex.thieving
Light Touch: +steal:2
Palm It: +steal:1
Case the Place: scout
Crack the Safe: unlock
Out of the Ropes: +immune:Grappled,Restrained
Squeeze Through: +hide:1
Put It Back: foe1 turn:1
Second Story: +hide:1
Perfect Copy: loot
Gone Already: free go12 invis
Chase Me: escape
Cut the Purse Strings: foe1 steal
Bump and Grab: foe1 weak:3 steal
Steal Anything: foe6 yield steal
# con.mitigation
Blocker: +soak:1
Hardened: when:big:none
Mitigator: +soak:2
First Strike Guard: +evade
Step In: +stepin
Living Wall: +auraveil
Numb: when:big:half
Dull the Edge: +nocrit
Unmoving: +still:3
Shoulder to Shoulder: +aurasoak:1
Human Wall: burst1 hold:1
Rolling with It: when:big:half
Element Proof: free self proof:fire,cold,lightning,acid
Immovable: free self halve:10 firm
# con.regeneration
Sustainer: +regen:1
Survivor: self
Regenerator: +mendhit:2
Regrowth: self
Leech: +leech:3
Drain: free self next drain
Deep Reserves: free self
Knit Bones: +endheal:2d6
Spare Blood: +immune:Poisoned
Drink Deep: foe1 dmg drain
Share the Life: +leechall
Rest Anywhere: rest
Slow Heart: self invis
Undying: when:drop:full
# con.armor
Light Armor: sheet
Medium Armor: sheet
Heavy Armor: sheet
Plated: +nocritarmor
Unburdened: +steps:1
Tailored Fit: sheet
Glancing Blow: when:big:none
Walking Fortress: +heavysoak:3
Iron Fists: sheet
Swift Dressing: dm
Quiet Plates: sheet
Padded Lining: +res:falling,bludgeoning
Spiked: +thorns:1d8
One with the Steel: sheet
# con.endurance
Tough: sheet
Iron Stomach: +saveadv:Con +res:poison
Weatherproof: +res:cold,fire
Mountain Heart: sheet
Stubborn: +deathadv
Not Today: when:drop:half
Purge: free self shake
Deep Breath: +res:poison
Long March: +steps:1
Too Stubborn: when:save:win
Hold On: +auradeath
Poison Proof: +immune:Poisoned +proof:poison
Eat Anything: self
Last Breath: when:drop:1
# con.pain
Grit Your Teeth: +immune:Stunned
Walk It Off: free self shake
Payback: +payback:1d8
Mutual Harm: when:melee:thorn
Bleed for It: free self act
Red Mist: free self next
Stand Back Up: free self temp shake
Eye for an Eye: foe6 echo
Scarred: sheet
Burn Bright: free self act steps
Give My Strength: friend6
Still Standing: +low
Pain Is a Teacher: when:big:proof
Beyond Pain: free self halve:10
# con.blood
Red Hand: foe1
Taste of Truth: +lore
Crimson Blade: free self each:10
Red Rain: burst4
Blood Oath: friend6 halve:3
Shared Veins: friend12 share
Follow the Drop: +lore
Scab Armor: free self temp
Boil: foe6 only:hurt
Life Line: friend99
Family Blood: party each:10
Pulse: +sense
Still the Heart: foe6 slow:3
Heart's Blood: foe1 dmgself
# con.venom
Small Doses: +immune:Poisoned +res:poison
Milk the Fang: free self each:3
Venom Strike: foe1 poison
Numbing Sting: foe1 weak:5
Bitter Blood: +thorns:2d6
Poison Sweat: burst1
Slow Poison: foe1 slowly
Spit: foe6 blind:1
Fever Dream: foe6 turn:1
Toxic Cloud: burst3 poison
Feed on It: self shake
Sleeping Draught: foe1 sleep
Truth Serum: foe1 only:folk yield
Deadliest Thing Alive: foe1 poison
# int.arcana
Magnet: +sense
Discerner: +loot
Counterspell: when:spell:none
Dispel: foe12 mute:3 cure
Scroll Reader: +loot
Spell Thief: free self mp:4
Attunement: +loot
Drain Magic: self
Null Circle: burst3 mute:10
Quick Scribe: spot12 rad1
Double Reading: self free refresh
See the Weave: +sense +find:3
Curse Breaker: friend6 shake
Rewrite the Rules: foe12 turn:1
# int.lore
Well Read: scout lore
Quick Study: self luck:2
Polyglot: +talk:2 +tongue:all
Codebreaker: +lock:3 +find:2
Naturalist: +lore
Known Weakness: free foe12 lore critnext
Walking Library: self free luck:1
True Name: foe12 charm:3 soft:2
Silver Tongue: +talk:3
Beast Book: free foe12 lore weak:2
Trophy Hunter: +trophy
Old Song: scout
Teacher: friend6 luck:1
Living Memory: scout lore
# int.tactics
Read the Field: +sense
Study Foe: free foe12 lore open:1
Coordinate: free friend12 again
Ambush Plan: party ambush
Predict: free self guard:1
Checkmate: +prey:2d6
Share Notes: +aurahit:1d4
Open Ground: friend12 free steps
Focus Fire: +focus:1d8
Bait: foe1
Tell: free foe12 lore weak:1
Find the Leader: +lore
Break the Line: foes soft:2
Grand Strategy: free party rewind
# int.investigation
Attentive: +loot +find:3
Reconstruct: +find:2
Perfect Recall: +find:1 +talk:1
Only Answer: scout
Trap Sense: +trapsee
Disarm: +trap:99
Echo of the Past: search
Connect the Dots: search
Profile: +talk:1 +lore
Bomb Sense: trapoff
Turn It Around: trapfoe
Footage: scout
Hidden Compartment: +find:99 +loot
Case Closed: foe12 open:3 soft:2
# int.planning
Packed for This: potion:2d4+2
Study the Route: scout
Plan B: when:miss:again
As I Planned: self free luck:3
Weak Point: +lock:5 +trap:3
Bring It Down: spot12 rad2
Everyone in Place: free party aim:1 ambush
Backup: pet:Hired_hand,t.person,35,1,1d8+2,20
Escape Route: escape
Loose Screw: foe12 weak:2
False Trail: foe12 charm:2
Inside Man: foe12 only:folk turn:3
Timetable: +init:5 +open
Mastermind: free party rewind
# int.engineering
Good Measure: +lock:3
Lever and Pulley: +lock:3
Field Catapult: spot12 rad1
Battering Ram: rush4 rad1 prone
Bridge Builder: dm
Barricade: party veil:2
Hold It Together: friend12 live
Giant Crossbow: foe12 hold
Range Tables: free allies each:2
Fort in a Day: party temp:10
Water Works: dm
Load Bearing: spot12 rad1 dmg:4d6 sv:Dex
Improvised Lift: dm
Wonder of the World: pet:War_machine,t.trap,60,1,2d10,40
# int.spellshaping
Loose Thread: dm
Quiet Casting: +quietcast
Widen: free shape:wide
Two for One: free shape:twice
Heighten: free shape:hard
Overcharge: free shape:heavy
Delay: free shape:late
Careful Shape: +spelldc:1
Long Reach: +farcast
Seeking Spell: free shape:seek
Change the Element: +spelldc:1
Spell in a Stone: free shape:free
Thrifty: free shape:cheap
Make It Yours: free shape:heavy shape:wide shape:free
# wis.perception
Seeker: +find:99
Seer: +find:3 +immune:Blinded
Night Eyes: +find:2 +immune:Blinded
True Sight: +find:3 +immune:Blinded
Sixth Sense: +init:5
Perceptive: free foe12 open:1
Spotter: free foe12 open:3
Hawk Sight: +farshot
Heat Sight: scout
Hear a Heartbeat: +sense
Ready for It: +init:10
Trace of Magic: +find:3
Tremble: +sense
Nothing Hides: search scout
# wis.survival
Forager: +rest:4
Tracker: +sense
Marked Prey: free foe12 mark
No Escape: +markhold
Pathfinder: +auraspeed:1
One with the Wild: +rubble +calmbeast:3
Read the Ground: +sense
Pack Tactics: free foe12 open:10
Trophy Shot: +killnext:2d8
Shelter from Anything: rest
Shortcut: scout
Cover Tracks: +init:5
Scent: +sense
Heart of the Wild: burst6 slow:5
# wis.beast-bond
Beast Speech: +talkbeast +calmbeast:2
Animal Friend: foe12 only:beast yield
Loyal Companion: +pet:Wolf,e.wolf,60,1d8+2,16
Dire Companion: +petup:2d6+3,16
Borrowed Senses: +sense
Call the Pack: pet:Wild_wolf,e.wolf,95,2,1d8+2,14
Lasting Friend: foe12 only:beast turn:10
Bite and Hold: foe6 hold
Guard Dog: when:hit:miss
Swarm of Birds: spot12 rad2 blind:1
Messenger: dm
Speak for the Herd: pet:Great_boar,e.boar,95,1,2d6+2,26
Gentle Hand: +calmbeast:3 +talkbeast
King of Beasts: pet:King_of_beasts,e.bear,60,1,3d8+4,50
# wis.medicine
First Aid: +firstaid
Bandage: friend1
Stitch: friend1
Back on Your Feet: friend1
Antidote: free friend1 shake
Clean Air: +auraimmune:Poisoned
Quick Hands: free friend1
Steady Hands: friend1
Rebuild: friend1 shake heal:2d8
Quarantine: +auraimmune:Poisoned,Blinded
Turn the Poison: friend1 shake me:next
Pep Talk: free friend1 luck:1
Field Hospital: party
Not on My Watch: party live
# wis.insight
Honest Eyes: +talk:2
Centered: free self calmed
Meditate: self
Unshakeable: +immune:Charmed,Frightened
Read Intent: free foe12 lore talkup:5
Old Soul: free foe12 talkup:5
Shared Calm: free party calmed
Inner Fire: free self aim:3
Empty Mind: free self shake
Read the Room: foes lore
Mirror: foe12 only:folk yield
Deep Roots: +saveadv:Int,Wis,Cha
Trance: +fullrest
Enlightened: free self surf:10
# wis.omens
Gut Feeling: scout
Read the Bones: self free luck:2
Lucky Charm: free friend12 luck:1
Try That Again: free friend12 luck:1
Black Cat: free foe12 weak:1
Bad Day: foe12 weak:5 soft:2
Seen This Before: +init:5
It Was Meant to Be: when:miss:hit
Shared Luck: +critheal:2d8
Slip on Nothing: free foe12 prone:2
Fated Blow: free self next sure
Follow the Birds: scout
Dream of Tomorrow: self free luck:3
Written in the Stars: free self critnext sure
# wis.ancestors
Small Offering: +regen:1
Ask Grandmother: scout
Borrowed Sword Arm: free self next
Line of Heroes: spot6 rad2
Warm Hand: friend1
Not Your Time: friend1
Family Trade: self free luck:2
Guard My Back: +guardback
Old Grudge: foe12 weak:10
Circle of Elders: party
Watch Over Them: friend6 temp
Old Paths: +rubble +steps:1
Heirloom: loot
We Are Many: foes
# cha.persuasion
Friendly Face: +talk:2
Good First Word: +firstword
Peacemaker: foes charm:5
Beloved: dm
Haggler: +haggle
Favor Owed: pet:Old_friend,t.person,150,1,1d10+3,26
Open Door: foe12 only:folk yield
Treaty: foes charm:3
Second Chance: foe12 only:low yield
Sweeten the Deal: foe12 only:folk pay
Investor: gold
Common Ground: +talk:2 +retry
Remember Me: +talk:1
Change of Heart: foe12 turn:20
# cha.deception
Straight Face: +trick:3
Fast Talk: foe12 stun:1
Many Faces: +trick:2
Perfect Double: +trick:2
Feint: +open
Turncoat: foe12 turn:3
Big Lie: foe12 charm:5
Borrowed Voice: +hide:1 +trick:1
New Name: +trick:2
Play Dead: self invis temp:6
Dirty Trick: foe1 blind:1
Double Talk: +trick:1
Planted Idea: foe12 turn:2
Grand Illusion: foes charm:3
# cha.performance
Entertainer: +haggle
Inspire: free friend12 next luck:1
Battle Song: +aurahit:1 +aurasave:1
Encore: friend12 again
Cutting Words: foe12 weak:1
Enthrall: foes charm:2
Rousing Words: party temp
War Drums: free party each:1
Marching Tune: +auraspeed:2
Bad Reviews: free foe12 feeble:2
Showstopper: foes stun:1
Lullaby: burst6 sleep
Song of Rest: party
Legendary Encore: allies again
# cha.conviction
Sworn Word: +saveadv:Wis,Cha
Lay on Hands: friend1
Aura of Courage: +immune:Frightened +auraimmune:Frightened
Aura of Protection: +auraac:1
Challenge: free foe12 taunt:3
Righteous Strike: free self next
Take Their Pain: friend1 share
Bright Banner: free party surf:1
Hold the Door: burst1 hold:2
Marked for Justice: +lore
Verdict: foe12
Gift of Life: friend6
Clean Hands: free friend1 shake
Oathkeeper: free self each:10 regen:4:10 halve:3
# cha.leadership
Strong Voice: +talk:1
Rally: free friend12 calmed
Point the Way: free foe12 open:1
All Together: allies again
Loyal Helper: +pet:Helper,t.person,35,1d6+1,12
Small Army: pet:Volunteer,t.person,35,4,1d8+1,10
Last Stand: party
On My Mark: friend12 again aim:1 me:aim:1
Change Places: free friend12 again
Informants: +sense
Right Hand: +petup:1d4,10
Stay with Me: friend12
Shared Courage: +auraimmune:Frightened
Army of Friends: pet:Friend,t.person,60,5,1d10+3,18
# cha.fear
Hard Stare: free foe6 weak:1
Dark Rumors: +scare:2
Scare Off: foe12 fright:2
Wave of Dread: burst6 fright:3
Last Warning: foe12 fright:2
Break Their Nerve: foe12 only:scared yield
They Know My Name: foe12 only:small yield
Worst Fear: foe12 fright:2
Feed on Fear: free self temp
Make Them Talk: foe12 only:scared yield
Look Behind You: free foe12 open:1
Calling Card: foe12 weak:5
Protected by Me: friend12 veil:3
Nightmare Made Flesh: burst6 fright:3
# cha.fame
Making a Name: +talk:1
Free Drinks: +haggle
Play to the Crowd: free self temp
Crowd Goes Wild: free self each:10
Perfect Manners: +talk:2
Invited Everywhere: foe12 only:folk yield
Biggest Fan: +pet:Fan,t.person,310,1d4+1,12
Signature Move: free self next
Can't Hit This Face: when:hit:miss
Name Drop: foe12 only:folk yield
Start a Fashion: dm
Word Gets Around: foes weak:1
Mob of Admirers: burst3 hold:2
Living Legend: free self act sure luck:3
# mag.fire
Spark: foe12
Floor is Lava: spot4 rad2 burn:3
Fire Tornado: burst4
Explosion: spot12 rad2
Firewall: spot12 rad2 burn:2:1d8
Burning Weapons: party each:10
Ring of Fire: self aurafire:10:2d6
Fire Breath: spot6 rad1
Chasing Flames: foe12 three dmg
Dancing Ember: +find:2
Phoenix Feather: friend99
Boiling Point: foe12 weak:2
Smoke and Ash: spot12 rad3 blind:2
Heart of the Sun: self aurafire:10:4d6 proof:fire
# mag.ice
Ice Dagger: foe6
Frost: foe12 slow:1
Ice Scimitars: self next each:10:1d6
Ice Shurikens: foe12 three
Frozen Ground: spot12 rad3 prone:2
Entomb: foe12 para:3
Frostbite: foe12 weak:1 mute:1
Ice Lance: spot12 rad1
Frozen Armory: self each:20:1d4
Blizzard: spot12 rad4 blind:1 slow:2
Ice Bridge: go12
Cold Snap: foe12 soft:2
Winter Coat: self thorns:10
Absolute Zero: spot12 rad6 stun:1
# mag.storm
Jolt: foe1
Gust: burst4 push:3
Chain Lightning: foe12 three
Eye of the Storm: foe12 burn:2:2d10
Feather Wind: party quick:3
Flight: self quick:20 rubble
Whirlwind: spot12 rad2 prone
Thunderclap: burst3 push:2
Living Bolt: go99 zap
Cloud Step: go12
Weather Eye: foes weak:2
Wall of Wind: party veil:3
Vacuum: spot12 rad1 mute:2
Heart of the Hurricane: foes
# mag.stone
Pebble Shot: foe12
Shape Stone: unlock
Stone Skin: friend1 halve:10
Raise Wall: party veil:3
Tremor: spot12 rad3 prone
Swallow: foe12 hold:1
Tunnel: go6 through
Stone Guardian: pet:Stone_guardian,e.gargoyle,60,1,1d10+3,36
Rooted: self temp firm
Spikes: spot4 rad1
Quicksand: spot12 rad2 hold:2
Ask the Stones: scout
Earth Glide: go12 through
Move Mountains: dm
# mag.growth
Root: foe6 hold
Vine: foe12 hold
Sap: spot12 rad4 slow:3
Walking Tree: pet:Walking_tree,e.walking-tree,140,1,2d10+4,45
Goodberry: friend6
Lifebloom: party regen:4:5
Thorn Cage: foe12 hold:3
Grasping Forest: spot12 rad4 hold:2
Bark Armor: free self temp
Poison Bloom: spot12 rad2 poison
Tree Step: go12
Seed Bomb: spot12 rad2
Green Bridge: go12
Awaken the Forest: pet:Woken_tree,e.walking-tree,140,3,2d8+3,30
# mag.moon
Heal: friend6
Moonlight: +find:2 +immune:Blinded
Rejuvenate: party split
Second Dawn: friend99
Protect: party temp:10
Patience: friend12
Moonbeam: foe12
Soothing Tide: party
Clean Slate: friend12 shake
Silver Mirror: free self mirror
Moon Ward: friend12 thorns:10
Dream Walk: scout
Tidal Pull: spot12 rad3 gatherfoes
Full Moon: party
# mag.light
Guiding Bolt: foe12 open:1
Smite: free self next
Banish Undead: burst6 only:undead fright:5
Sunburst: spot12 rad3 blind:1
Bless: party luck:1 each:10:1d4
Sanctuary: friend12 sanctuary
Blazing Smite: foe1 blind:1
Spear of Dawn: foe12
Burning Truth: burst6 soft:2 open:2
Halo: party veil:2
Guardian Angel: friend12 live
Smite Wave: free self next burstnext
Holy Weapon: free self each:20
Second Sun: foes
# mag.shadow
Shadow Bolt: foe12
Hex: free foe12 mark
Wither: foe12 weak:10
Dark Bargain: free self
Speak with Dead: scout
Raise Dead: pet:Risen_dead,e.zombie,285,1,1d8+3,30
Spreading Curse: +markjump
Steal Strength: foe12 me:next:3d8
Night Falls: foes blind:2
Bone Armor: self temp
Ghostly Hands: foes hold:1
Evil Eye: foe12 weak:1 soft:3
Doom: foe12 slowly
Lord of Shadows: pet:Your_shadow,e.shadow,285,1,3d8+3,40
# mag.summoning
Unseen Hand: +steal:1 +trap:2
Summon Spirit: pet:Small_spirit,e.fire-spirit,280,1,1d8+2,14
Greater Summons: pet:Great_spirit,e.fire-spirit,280,1,2d8+4,40
Open Gate: escape
Small Companion: scout
Swap Places: friend12 swap
Spirit Swarm: pet:Little_spirit,e.fire-spirit,280,3,1d6+2,10
Guardian Beast: pet:Guardian_beast,e.bear,60,1,2d8+3,45
Dismiss: foe12 only:magic yield
Two Bodies: +farcast
Pocket World: potion:2d4+2
Elemental Friend: pet:Elemental,e.fire-spirit,200,1,2d6+3,26
Spirit Shield: free self temp
Open the Door: pet:Something_ancient,e.pit-lord,300,1,4d10,80
# mag.shapeshifting
Claws: sheet
Small Form: self veil:3 quick:3
Beast Form: self temp each:10:1d8
Monster Form: self temp each:10:2d8
Borrowed Face: foe12 only:folk charm:3
Adapt: self quick:10 proof:poison
Tiny Form: self invis
Pounce: rush6 prone
Thick Hide: sheet
Many Hands: self swings:10
Split Second Change: when:hit:miss
Swarm Form: self veil:5 rubble
Sharp Senses: +find:3
Any Shape: self temp each:10:2d6
# mag.mind
Small Illusion: +hide:1 +trick:1
Whisper: +trick:1 +talk:1
Mirror Images: free self guard:3
Living Nightmare: foe12 fright:3
Sleep: spot12 rad2 sleep
Obey: foe12 stun:1
Mind Link: party aim:1 ambush
Phantom Army: foes fright:2
Unmade Memory: foe12 charm:5
Nap Time: foe1 sleep
Puppet: foe12 turn:1
Overhear Thoughts: free foe12 lore open:1 talkup:4
Mind Spike: foe12
Dream Made Real: self temp:15 luck:3
# mag.water
Splash: foe12
Shape Water: dm
Wave: burst4 prone
Great Flood: foes push:2
Water Breathing: party proof:poison
Drown: foe12 mute:2
Healing Spring: party
Riptide: spot12 rad2 gatherfoes
Water Whip: foe6 grab:2
Call from the Deep: foe12 hold
Pressure: foe12 hold
Bubble: friend12 temp
Become Water: self halve:10 rubble
Rise of the Ocean: foes push:3
# mag.sound
Pulse of Sound: foe12
Throw Your Voice: +trick:1 +hide:1
Shatter: spot12 rad1
Wall of Noise: burst6 push:3
Hush Now: spot12 rad2 mute:10 sv:Wis
Steal a Voice: foe12 mute:10
Echo Map: scout
Ringing Ears: foe12 stun:1
Resonance: foe12 soft:2
Swallow the Blast: free self halve:1
Silent Steps: party ambush
Say It Again: foe12 dmg
Message on the Wind: dm
The Last Note: foes
# mag.teleporting
Hop: free go2
Fetch: +steal:2
Blink Strike: rush6
Everywhere at Once: foes
Two Doors: go12
Far Door: escape
Send Away: foe12 gone:1
Blink Out: free self guard:1
Leave Something Behind: burst2 blinkaway
Trapdoor: foe12 prone:1
Arrows In, Arrows Out: foe12
Whole Party: party gather veil:1
Marked Coin: +loot
Here, There and Home: escape
# mag.time
Spare Second: +init:5
Rewind: +lock:3
Haste: friend12 again quick:1
Double Time: free self act steps
Slow: foe12 slow:10 weak:1
Freeze Frame: foe12 gone:2
Take It Back: free self luck:1
Rush the Wound: friend1
Rust and Dust: foe12 soft:2
Heavy Minutes: spot12 rad2 slow:3 soft:1
Long Rest, Short Night: rest
See What Was: scout search
Return the Blow: foe12
Stop the World: free self act:3
# wpn.melee
Common Weapons: sheet
Rare Weapons: sheet
Epic Weapons: sheet
Legendary Weapons: sheet +sweep
Off Hand: +swing:melee
Blade Dance: +swing:melee
Disarming Strike: foe1 weak:3
Giant Swing: +misshurt:1d6
Execution: free foe1 only:low dmg
Crossed Blades: free foe1 weak:1 mute:1
Flying Steel: foe6
Reach: +reach:1
Duelist: +duel:2
Blade Saint: burst1
# wpn.ranged
Common Range: sheet
Rare Range: sheet +pointblank
Epic Range: sheet
Legendary Range: sheet
Rapid Fire: +swing:ranged
Arrow Storm: spot12 rad2
Pinning Shot: free self rider:hold:2
Eagle Eye: self critnext sure
Through and Through: spot12 rad1
Shoot on the Run: +steps:1
Point Blank: foe1 push:2
Special Arrows: +shot:1d6
Called Shot: free self aim:1 next:1d8
Impossible Shot: foe12 dmg
# wpn.unarmed
Punch: sheet
Combo: sheet +knock
Storm of Fists: sheet
Hundred Hands: burst1 swingall
Adept: free foe1 prone
Stunning Palm: free self rider:stun:1
Finisher: foe1 push:3
Iron Palm: +lock:5
Rush of Blows: foe1
Pressure Point: foe1 weak:5
Breath of Fire: burst3
Counter Kick: +counter
Drunken Steps: sheet
Open Hand: foe1
# wpn.shields
Shield Training: sheet
Raise Shield: when:hit:miss
Cover Ally: +auraac:2
Shield Wall: +stillveil
Bash: free foe1
Ricochet: foe6 three
Reflect: when:spell:none
Tortoise: party halve:2
Stand Behind Me: when:allyhit:miss
Shield Charge: rush4 prone
Ringing Blow: foe1 stun:1
Set Your Feet: +immune:Prone,Grappled
Arrow Catcher: +veilshot
Wall of Legend: free self guard:5 halve:5
# wpn.throwing
Good Arm: sheet
Fan of Knives: foe12 three
Ricochet Throw: +pointblank
Boomerang: +swing:ranged
Spear Thrower: sheet
Impale: foe6 dmg burn:2:1d8
Hail of Blades: burst4
Curve Ball: +pointblank
Trick Bounce: foe12 near
Pin to the Wall: foe6 hold
Shield Breaker: +soften
Knife from Nowhere: +steal:1
Pocket Sand: foe3 blind:1
Never Misses: foe12 dmg
# wpn.polearms
Long Reach Training: sheet +reach:1
Staff Spin: free foe1
Thrust and Step: foe2
Skewer: foe2 near
Brace: foe2
No Closer: +hold
Sweep the Floor: burst2 prone
Pole Vault: rush4
Dragon's Tail: burst2
Spear Wall: free allies next:1d8
Hook the Rider: foe2 pull:1 prone
Turning Staff: when:hit:block
Balance Point: +immune:Prone
Forest of Spears: burst2
# wpn.improvising
Anything Works: sheet
Always Armed: dm
Chair Shot: foe1
Flip the Table: burst1 push:2
Dirty Fighting: free foe1 weak:1
Headbutt: foe1 stun:1
Pan Defense: when:hit:block
Drop the Chandelier: spot8 rad1
Swing a Friend: foe1
Everybody Fight: foes turn:1
Roll with the Punches: free self temp
Broken Bottle: foe1
Use Their Own: foe1 weak:5
Armed with a Spoon: foe1
# cra.smithing
Repair: +lock:2
Forge: +loot
Sharpen: +hit:1d4
Masterwork Blade: +hit:2
Reinforce: +auraac:1 +plate:1
Masterwork Plate: +res:slashing
Perfect Tool: unlock trapoff
Balanced: +first:1d6
Magic Metal: +hit:1d8
Helmet Maker: when:crit:normal
Light as Cloth: free self quick:10
Traveling Forge: dm
Big Project: dm
Legendary Work: loot:rich
# cra.alchemy
Herbalist: +brew:2d4+2
Healing Potion: potion:2d4+2
Elixir: free friend1 quick:10 aim:2
Panacea: friend1 shake
Firebomb: spot12 rad1
Acid Flask: foe12 soft:2
Potent Brew: potion:4d8
Giant's Brew: friend1 temp each:10:1d6
Invisible Ink: friend1 invis
Sticky Bomb: spot12 rad1 hold:2
Lightning in a Bottle: foe12 three
Double Batch: +doublebrew
Transmute: gold
Philosopher's Flask: self shake heal:6d8 luck:2
# cra.runes
Glowing Rune: +find:2
Bind Rune: spot12 rad1
Rune of Striking: free friend1 each:20
Rune of Returning: +swing:ranged
Alarm Rune: +init:5
Warding Rune: free friend1 live
Rune Trap: spot6 rad1
Rune of Storms: spot12 rad1
Living Ink: sheet
Seal: party veil:2
Circle of Safety: party sanctuary
Rune of Memory: dm
Power Rune: self
First Word: party luck:2 halve:2
# cra.gadgets
Tinker: +trap:2
Lockpicks: +lock:99
Clockwork Helper: +pet:Clockwork_cat,t.trap,60,1d6+1,14
Turret: pet:Turret,t.trap,25,1,1d10+3,16,far
Snare: foe6 hold
Minefield: spot12 rad2
Skeleton Gadget: unlock
Flying Machine: go12
Upgrade: +petup:2d6,10
Net Launcher: spot12 rad1 hold:2
Flash Bomb: spot12 rad3 blind:1
Spyglass Kit: +sense
Zip Line: free go12
Masterpiece: pet:Masterpiece,t.trap,200,1,4d8+4,60
# cra.cooking
Camp Cook: +rest:4
Hot Meal: party
Hearty Feast: party temp
Banquet: foes charm:3
Fire Pepper: burst3
Monster Chef: self each:10:1d6 temp:10
Taste of Home: party calmed heal:1d8
Second Helping: party luck:1
Family Recipe: foe12 only:folk yield
Jelly Bomb: spot12 rad1
Mystery Stew: friend1 temp luck:1
Soup for the Sick: friend1 shake
Trail Snacks: free friend1
Meal of a Lifetime: party calmed
# cra.tailoring
Needle and Thread: dm
Patch It Up: sheet
Deep Pockets: +loot
Flying Carpet: party quick:10
Dress the Part: +trick:2 +talk:1
Quick Change: +trick:1
Warm Socks: +res:fire,cold
Cloak of Many Colors: +hide:3
Gloves for Every Job: self free luck:2 proof:fire,lightning
Seven League Boots: sheet
A Hundred Faces: foes charm:2
Living Thread: friend6
Silk Like Steel: sheet
Thread of Fate: foe12 hold:5
# cra.painting
Quick Sketch: dm
Good Likeness: +lore
Off the Page: pet:Painted_fox,r.Foxfolk,30,1,1d6+2,12
Paint a Monster: pet:Painted_monster,e.minotaur,330,1,2d10+3,40
Painted Window: scout
Door on the Wall: go12 through
Speaking Portrait: scout
Splash of Color: burst3 blind:1
Paint It Real: potion:2d4+2
Into the Picture: rest
False Wall: foes charm:1
War Paint: party each:20
Stolen Moment: foe12 stun:2
The Great Work: party temp:20 luck:3
`;

const AIMS = /^(self|party|allies|foes|foe|friend|spot|burst|rush|go)(\d*)$/;
const n = (v, d) => (v === undefined || v === '' ? d : +v);
const BOTH = 9; // a fight rarely lasts longer than this many turns

export const POWERS = new Map();
{
  const found = new Map();
  let path = '';
  for (const line of SOURCE.split('\n')) {
    if (line.startsWith('# ')) { path = line.slice(2); continue; }
    const at = line.indexOf(': ');
    if (at > 0) found.set(`${path}|${line.slice(0, at)}`, line.slice(at + 2));
  }
  for (const a of ABILITIES.values()) {
    const codes = found.get(`${a.path.id}|${a.name}`);
    if (codes === undefined) throw new Error(`Nothing says what ${a.name} does`);
    const p = { codes, dm: codes === 'dm', sheet: false, free: false, aim: null, rad: 0, rush: 0, fx: [], me: [], on: [], when: null, only: '', save: a.save };
    for (const word of codes.split(' ')) {
      const [k, ...rest] = word.split(':'), aim = word.match(AIMS);
      if (word === 'dm') p.dm = true;
      else if (word === 'sheet') p.sheet = true;
      else if (word === 'free') p.free = true;
      else if (word.startsWith('+')) p.on.push([k.slice(1), ...rest]);
      else if (k === 'when') p.when = { on: rest[0], does: rest[1] };
      else if (k === 'only') [p.only] = rest;
      else if (k === 'sv') p.save = rest[0].toLowerCase();
      else if (k === 'me') p.me.push(rest);
      else if (/^rad\d$/.test(word)) p.rad = +word.slice(3);
      else if (aim && !rest.length) {
        const [, at, far] = aim;
        if (at === 'rush') Object.assign(p, { rush: +far, aim: { at: 'foe', range: +far + 1 } });
        else if (at === 'go') p.aim = { at: 'spot', range: +far, radius: 0, go: true };
        else if (at === 'burst') p.aim = { at, radius: +far };
        else if (at === 'spot') p.aim = { at, range: +far, radius: 0 };
        else p.aim = ['foe', 'friend'].includes(at) ? { at, range: n(far, 12) } : { at };
      } else p.fx.push([k, ...rest]);
    }
    if (p.aim?.at === 'spot' && !p.aim.go) p.aim.radius = p.rad;
    // Things that happen without choosing anybody happen to you.
    if (!p.aim && p.fx.length) p.aim = { at: 'self' };
    // The dice go to one of these when it is there, and are not dealt at once.
    p.keeps = p.fx.some(([k, , dice]) => (k === 'next' && !dice) || (k === 'each' && !dice) || ['mark', 'slowly', 'rider', 'pet', 'burstnext', 'aurafire'].includes(k)) || p.fx.some(([k, v]) => k === 'thorns' && v);
    if (a.path.disc.key === 'mag' && p.fx.some(([k]) => k === 'pet')) p.keeps = true;
    POWERS.set(a.id, p);
  }
}
export const powerOf = (a) => POWERS.get(a.id);
// Can it be used on purpose? The rest is always on, happens by itself or only changes the sheet.
export const usable = (a) => !!powerOf(a).aim;

// ---------- Everything that is always on, added up ----------

const LISTS = ['hit', 'first', 'sneak', 'shot', 'charge', 'payback', 'killheal', 'killnext', 'thorns', 'endheal', 'critheal', 'misshurt', 'focus', 'prey', 'brew'], SETS = ['immune', 'res', 'proof', 'saveadv', 'auraimmune', 'tongue'];
const known = new WeakMap();
export function gifts(ch) {
  // Magic things that are worn count like abilities that are always on.
  const extra = wornOn(ch), was = known.get(ch.owned), sign = `${ch.owned.length}${extra.length ? JSON.stringify(extra) : ''}`;
  if (was?.sign === sign) return was.found;
  const g = { pets: [], petup: [], swing: { melee: 0, ranged: 0 }, aurahit: [] };
  for (const k of LISTS) g[k] = [];
  for (const k of SETS) g[k] = new Set();
  for (const [k, ...v] of [...ch.owned.flatMap((id) => POWERS.get(id)?.on || []), ...extra]) {
    if (LISTS.includes(k)) g[k].push(v[0]);
    else if (SETS.includes(k)) for (const x of v[0].split(',')) g[k].add(x);
    else if (k === 'swing') g.swing[v[0]] = 1;
    else if (k === 'pet') g.pets.push(petOf(v.join(':')));
    else if (k === 'petup') { const [dice, hp] = v[0].split(','); g.petup.push({ dice, hp: +hp }); }
    else if (k === 'aurahit') g.aurahit.push(v[0]);
    else g[k] = (g[k] || 0) + n(v[0], 1);
  }
  // A better sneak attack takes the place of the first one.
  g.sneak = g.sneak.sort((a, b) => +b[0] - +a[0]).slice(0, 1);
  known.set(ch.owned, { sign, found: g });
  return g;
}
// "Wolf,icon,hue,how many,dice,health,far". A pet that is always there leaves out how many.
export function petOf(text) {
  const [name, pic, hue, ...rest] = text.split(','), many = /d/.test(rest[0]) ? 1 : +rest.shift(), [dice, hp, far] = rest;
  return { name: name.replace(/_/g, ' '), pic, hue: +hue, many, dice, hp: +hp, far: far === 'far' };
}

// ---------- The same thing in words ----------

const turns = (v) => (+v >= BOTH ? 'for the rest of the fight' : +v === 1 ? 'for 1 turn' : `for ${v} turns`);
const steps = (v) => `${v} ${+v === 1 ? 'step' : 'steps'}`;
const times = (v) => (+v === 1 ? 'next' : `next ${v}`);
const CONDITION = { prone: ['is knocked down', 1], blind: ['is blinded', 2], fright: ['is frightened and backs away', 2], charm: ['will not fight', 2], para: ['cannot move or act', 1], poison: ['is poisoned', 2], hold: ['is held in place', 2], grab: ['is held in place', 2], stun: ['cannot act', 1] };
const FOLK = { folk: 'people, raiders, demons and giants', beast: 'beasts', undead: 'undead', magic: 'undead and magical creatures', low: 'enemies below half health', hurt: 'wounded enemies', small: 'small enemies', scared: 'frightened enemies', held: 'enemies that are held, down or helpless' };
// Said about an enemy.
const HARMS = {
  push: (v) => `is pushed back ${steps(v)}`, pull: () => 'is pulled next to you', sleep: () => 'falls asleep until hurt', yield: () => 'gives up, for the same XP', turn: (v) => `fights for you ${turns(v)}`, taunt: (v) => `is worse at attacking anyone but you ${turns(v)}`,
  soft: (v) => `loses ${v} armor`, slow: (v) => `moves at half speed ${turns(v)}`, weak: (v) => `attacks with disadvantage ${turns(v)}`, mute: (v) => `cannot use special attacks ${turns(v)}`, feeble: (v) => `deals half damage ${turns(v)}`, open: (v) => `is easier to hit ${turns(v)}`,
  burn: (v, d) => `takes ${d || 'the damage again'} ${+v === 1 ? 'on its next turn' : `on each of its next ${v} turns`}`, near: () => '', three: () => '', gone: (v) => `is gone ${turns(v)}`, slowly: () => 'takes the damage three turns later',
  lore: () => 'shows its health, armor and weakest side', critnext: () => 'is hit critically by the next hit', mark: () => 'takes extra damage from each of your hits', steal: () => 'loses something from its pockets to you', pay: () => 'leaves if you can pay, for the same XP', talkup: (v) => `is easier to talk to by ${v}`, echo: () => 'takes as much damage as the last hit you took', drain: () => 'gives you back the health it loses', dmg: (v) => (v ? `takes ${v}` : ''), gatherfoes: () => 'is pulled to the middle', swingall: () => 'is hit by your best weapon', blinkaway: () => 'is left behind while you appear farther away',
};
// Said about you or a friend.
const HELPS = {
  each: (v, d, dmg) => `deals ${d || dmg} extra with every weapon hit ${turns(v)}`, next: (d, _, dmg) => `deals ${d || dmg} extra with the next hit`, halve: (v) => `takes half damage ${turns(v)}`, aim: (v) => `has advantage on the ${times(v)} ${+v === 1 ? 'attack' : 'attacks'}`, exposed: () => 'is easier to hit until the next turn', sure: () => 'cannot miss with the next attack', critnext: () => 'hits critically with the next hit',
  lose: () => 'loses the next turn', veil: (v) => `is harder to hit ${turns(v)}`, guard: (v) => `makes the ${times(v)} ${+v === 1 ? 'attack' : 'attacks'} against them miss`, act: (v) => `gets ${+n(v, 1) === 1 ? 'one more action' : `${v} more actions`} this turn`, steps: (v) => `can move ${+n(v, 1) === 1 ? 'twice' : 'three times'} as far this turn`, quick: (v) => `moves twice as far ${turns(v)}`, shake: () => 'is free of every condition', calmed: () => 'is no longer afraid or charmed',
  fetch: () => 'is pulled next to you', live: () => 'stays at 1 health once instead of falling', again: () => 'gets one more action on their next turn', ambush: () => 'acts early in the next fight', rewind: () => 'gets back the health lost this round', luck: (v) => `rolls again on the ${times(v)} failed ${+v === 1 ? 'roll' : 'rolls'}`, surf: (v) => `resists the ${times(v)} ${+v === 1 ? 'effect' : 'effects'} without a roll`, proof: () => 'takes half damage from it', firm: () => 'cannot be moved, held or knocked down', rest: () => 'rests as if by a fire',
  temp: (v, _, __, t) => `gains ${v || t} extra health`, heal: (d) => `heals ${d}`, invis: () => 'is hidden until they attack', regen: (v, r) => `heals ${v} each turn ${turns(r)}`, thorns: () => 'hurts anyone who hits them up close', aurafire: (r, d) => `deals ${d} to enemies beside them each turn ${turns(r)}`, mirror: () => 'sends the next special attack back', sanctuary: () => 'cannot be attacked until they attack', burstnext: () => 'also hits everyone beside the target', swings: (v) => `can attack twice ${turns(v)}`, share: () => 'gets up to 20 of your health', gather: () => 'is pulled next to you', split: () => 'shares the healing', mp: (v) => `gets back ${v} magic`, refresh: () => 'gets one used ability back', rubble: () => 'walks over anything', swap: () => 'trades places with you', dmgself: () => '', me: () => '',
  rider: () => '',
  scout: () => 'learns what is behind every door here', search: () => 'finds every trap and secret here', unlock: () => 'opens every lock here', trapoff: () => 'makes every trap here safe', trapfoe: () => 'turns the traps here on the enemies', loot: () => 'comes away with something of worth', gold: () => 'comes away with silver', potion: (d) => `gets a potion that heals ${d}`, escape: () => 'leads the whole party out of the fight', pet: () => '',
  shape: (k) => ({ wide: 'spreads the next spell twice as wide', twice: 'hits a second target with the next spell', hard: 'makes the next spell harder to resist', heavy: 'adds 3d8 to the next spell', late: 'casts the next spell without using an action', seek: 'rolls again if the next spell misses', free: 'casts the next spell for no magic', cheap: 'gets 2 magic back from the next spell' }[k]),
};
const WHEN = { hit: 'an attack would hit you', melee: 'a blow would hit you', shot: 'a shot would hit you', allyshot: 'a shot would hit a friend near you', allyhit: 'an attack would hit a friend near you', spell: 'a special attack hits you', big: 'you take a heavy hit', drop: 'you would fall', save: 'you fail to resist', miss: 'your attack misses', crit: 'you take a critical hit' };
const THEN = { miss: 'it misses', block: 'it does less damage', none: 'you take nothing', half: 'you take half', thorn: 'the attacker is hurt too', proof: 'you take half damage of that kind from then on', 1: 'you stay at 1 health', full: 'you get up with full health', win: 'you resist after all', again: 'you roll again', hit: 'it hits after all', normal: 'it becomes a normal one' };
THEN.dropHalf = 'you get up with half your health';
const EVER = {
  shove: 'You push enemies 2 steps farther.', lock: (v) => (v >= 99 ? 'Locks open for you without a roll.' : `+${v} to open locks.`), rubble: 'Rubble never slows you.', immune: (v) => `You cannot be ${list(v.toLowerCase())}.`, res: (v) => `You take half damage from ${list(v)}.`, proof: (v) => `You take no damage from ${list(v)}.`, killact: 'When you defeat an enemy, you can act again, once each turn.', killheal: (v) => `You heal ${v} when you defeat an enemy.`, hold: 'What you hold or trip stays that way one turn longer.', reach: 'Your weapons reach 1 step farther.',
  tongue: '', talk: (v) => `+${v} to win enemies over.`, trick: (v) => `+${v} to trick enemies.`, scare: (v) => `+${v} to frighten enemies.`, calmbeast: (v) => `+${v} to calm beasts.`, talkbeast: 'You can talk to beasts and monsters.', retry: 'You can try to talk to the same enemy twice.', firstword: 'In the first round, talking does not use your action.', open: 'Your first attack in every fight has advantage.', evasion: 'When you resist, special attacks do no damage at all.', counter: 'When a blow misses you, you hit back, once each round.', steps: (v) => `You move ${steps(v)} farther.`,
  hide: (v) => `+${v} to hide in a fight.`, hideany: 'You can hide with enemies right beside you.', quickhide: 'Hiding does not use your action.', trap: (v) => (v >= 99 ? 'You make every trap safe without a roll.' : `+${v} to make traps safe.`), trapsee: 'You always notice traps.', steal: (v) => `You can steal from enemies, at +${v}.`, sneak: (v) => `Once each turn, ${v} extra when you have advantage or a friend is beside the target.`, first: (v) => `Your first hit in every fight deals ${v} extra.`, surprise: 'Attacks from hiding are critical hits.', pick: 'Your hits also take a few coins.', through: 'You can move through enemies.', charge: (v) => `${v} extra when you moved 4 steps before the hit.`,
  veilshot: 'Shots at you have disadvantage.', regen: (v) => `You heal ${v} at the start of each turn.`, soak: (v) => `Every hit does ${v} less damage to you.`, evade: 'The first attack against you in every fight misses.', stepin: 'You take hits for a friend beside you while you have more health.', auraveil: 'Shots at friends near you have disadvantage.', nocrit: 'Critical hits against you are normal hits.', nocritarmor: 'In armor, critical hits against you are normal hits.', still: (v) => `${v} less damage while you have not moved.`, aurasoak: (v) => `Friends near you take ${v} less damage from every hit.`, mendhit: (v) => `You heal ${v} after every hit you take.`, leech: (v) => `You heal ${v} with every blow that hits.`, endheal: (v) => `You heal ${v} after every fight.`, leechall: 'A hurt friend near you gets the health you steal.', heavysoak: (v) => `In heavy armor, hits of ${v} or less do nothing.`, thorns: (v) => `Whoever hits you up close takes ${v}.`, saveadv: () => 'You resist this kind of effect with advantage.', deathadv: 'Your death saves have advantage.', auradeath: 'Friends near you have advantage on death saves.',
  payback: (v) => `After you are hit, your next hit deals ${v} extra.`, low: 'Below half health, you attack with advantage.', lore: 'You see the health, armor and weakest side of every enemy.', sense: 'You know what is behind a door before it opens.', loot: 'You find more in every chest.', find: (v) => (v >= 99 ? 'You always notice hidden doors and secrets.' : `+${v} to notice traps and secrets.`), trophy: 'Defeated enemies leave something you can sell.', prey: (v) => `The first enemy you hit in a fight takes ${v} extra from each of your hits.`, aurahit: (v) => (/d/.test(v) ? `You and friends near you deal ${v} extra.` : `You and friends near you attack at +${v}.`), aurasave: (v) => `You and friends near you resist at +${v}.`, focus: (v) => `After you hit an enemy, the next friend to hit it deals ${v} extra.`,
  init: (v) => `+${v} to act early in a fight.`, spelldc: 'Your spells are harder to resist.', farcast: 'Your spells reach twice as far.', farshot: 'Your shots reach twice as far.', quietcast: 'Spells do not give you away when you are hidden.', rest: (v) => `Everyone heals ${v} more when the party rests.`, markhold: 'You have advantage against enemies you marked.', markjump: 'When a marked enemy falls, the mark moves to another.', killnext: (v) => `After you defeat an enemy, your next hit deals ${v} extra.`, auraspeed: (v) => `The whole party moves ${steps(v)} farther.`, pet: (v) => `${petOf(v).name === 'Helper' ? 'A helper' : `Your ${petOf(v).name.toLowerCase()}`} follows you and fights beside you.`, petup: 'Your companion hits harder and has more health.', firstaid: 'Fallen friends near you do not get worse.', auraimmune: (v) => `Friends near you cannot be ${list(v.toLowerCase())}.`, fullrest: 'A short rest does as much for you as a long one.', critheal: (v) => `When you roll a 20, a hurt friend heals ${v}.`, guardback: 'Being surrounded does not help your enemies: they attack with disadvantage.', haggle: 'Everything in town costs you half.',
  auraac: (v) => `Friends near you have +${v} armor.`, plate: '', swing: (v) => `A second ${v === 'melee' ? 'blow' : 'shot'} on each of your turns.`, sweep: 'Your blows also hurt a second enemy beside the first.', misshurt: (v) => `Even a miss does ${v}.`, duel: (v) => `+${v} armor while you face a single enemy.`, pointblank: 'Enemies beside you do not spoil your shots.', shot: (v) => `Your shots deal ${v} extra.`, knock: 'Your punches push the target back 1 step.', stillveil: 'Attacks against you have disadvantage while you have not moved.', soften: 'Your hits take 1 armor off the target.', hit: (v) => `Every weapon hit deals ${v} extra.`, brew: (v) => `You wake up with a new potion that heals ${v}.`, doublebrew: 'You make two potions at a time.',
};
const list = (v) => { const l = v.split(',').map((s) => s.replace('res:', '')); return l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]; };
const TARGETS = { self: 'You', party: 'Everyone in your party', allies: 'Every friend', foes: 'Every enemy you can see', friend: 'You or a friend', foe: 'The enemy', burst: 'Every enemy around you', spot: 'Every enemy there' };
const YOU = [[/^is /, 'are '], [/^has /, 'have '], [/^gets /, 'get '], [/^goes /, 'go '], [/^cannot /, 'cannot '], [/^can /, 'can '], [/^does /, 'do '], [/^(\w+?)(ss|ch|sh)es /, '$1$2 '], [/^(\w+)s /, '$1 ']];
const you = (s) => { const r = YOU.find(([re]) => re.test(s)); return (r ? s.replace(r[0], r[1]) : s).replace(/their next/g, 'your next').replace('until they attack', 'until you attack').replace('against them', 'against you').replace('hits them up', 'hits you up').replace('beside them', 'beside you'); };

const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]).replace(' and and ', ' and ');
// One plain sentence or two about what the app does with an ability.
export function inPlay(a) {
  const p = powerOf(a);
  if (p.dm) return 'Needs a dungeon master. It never uses up your turn.';
  const said = [];
  for (const [k, ...v] of p.on) { const t = EVER[k]; const s = typeof t === 'function' ? t(k === 'pet' ? v.join(':') : v[0]) : t; if (s) said.push(s); }
  if (p.when) said.push(`Happens by itself: when ${WHEN[p.when.on]}, ${p.when.on === 'drop' && p.when.does === 'half' ? THEN.dropHalf : THEN[p.when.does]}.`);
  if (p.sheet && !said.length) said.push('Always on. Already counted on your sheet.');
  if (!p.aim) return said.join(' ');
  const foe = ['foe', 'foes', 'burst'].includes(p.aim.at) || (p.aim.at === 'spot' && !p.aim.go), selfish = p.aim.at === 'self';
  if (p.aim.go) said.push(`You move up to ${steps(Math.min(p.aim.range, 99) === 99 ? 'as many' : p.aim.range)}${p.fx.some(([k]) => k === 'through') ? ', through walls too' : ', past anything in the way'}.`.replace('as many steps', 'as far as you can see'));
  const pets = p.fx.filter(([k]) => k === 'pet').map(([, ...v]) => petOf(v.join(':')));
  for (const x of pets) said.push(`${x.many > 1 ? `${x.many} of them fight` : `${/^(Your|A |Some)/.test(x.name) ? x.name : `${/^[aeiou]/i.test(x.name) ? 'An' : 'A'} ${x.name.toLowerCase()}`} fights`} beside you for this fight.`);
  const deals = a.dmg && !p.keeps && (foe || p.rush), rider = p.fx.find(([k]) => k === 'rider');
  if (rider) said.push(`Your next weapon hit does more: the target ${CONDITION[rider[1]] ? `${CONDITION[rider[1]][0]} ${turns(rider[2])}` : HARMS[rider[1]](rider[2])}${p.save ? ' if it does not resist' : ''}.`);
  const parts = p.fx.filter(([k]) => !['pet', 'through', 'zap', 'rider'].includes(k)).map(([k, ...v]) => {
    if (foe && CONDITION[k]) { const [t, d] = CONDITION[k]; return k === 'prone' ? t : `${t} ${turns(n(v[0], d))}`; }
    return ((foe ? HARMS[k] : null) || HELPS[k] || HARMS[k])?.(...v, ...Array(Math.max(0, 2 - v.length)).fill(undefined), a.dmg, a.temp);
  }).filter(Boolean);
  if (deals) said.push(`${TARGETS[p.aim.at]} takes ${a.dmg} ${a.dmgType}${a.atk ? ' if you hit' : p.save ? ', or half if it resists' : ''}.`);
  if (p.aim.go && p.fx.some(([k]) => k === 'zap')) said.push(`Enemies where you land take ${a.dmg}.`);
  if (a.heal && !p.fx.some(([k]) => k === 'heal')) parts.unshift(`heals ${a.heal}`);
  if (parts.length && !p.aim.go) {
    const line = `${TARGETS[p.aim.at]} ${and(selfish ? parts.map(you) : parts)}`;
    said.push(`${line}${foe && p.save ? ' if it does not resist' : ''}.`);
  } else if (p.aim.go && parts.length) said.push(`You ${and(parts.map(you))}.`);
  for (const [k, ...v] of p.me) said.push(`You ${you(HELPS[k](...v, ...Array(Math.max(0, 2 - v.length)).fill(undefined), a.dmg))}.`);
  if (p.fx.some(([k]) => k === 'near')) said.push('One more enemy beside it is hit too.');
  if (p.fx.some(([k]) => k === 'three')) said.push('Up to two more enemies nearby are hit too.');
  if (p.only) said.push(`Only for ${FOLK[p.only]}.`);
  if (p.rush) said.push('You run to them first.');
  if (p.fx.some(([k]) => k === 'dmgself')) said.push('It leaves you at 1 health.');
  if (p.free) said.push('Does not use your action.');
  return said.join(' ');
}
