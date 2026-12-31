// Ready-made stories for the dungeon master, as plain text.
//
//   @ mood | hue | picture | one line          three moods, three stories each
//   # title | one line | picture
//   ~ name | who they are and what they want    people the players will meet
//   = scene
//   > what to read aloud
//   ! what is really going on, for the dungeon master only
//   ? what the players might do | what happens then
//   fight: easy|fair|hard enemy enemy...        sized to the players when it starts
//   dungeon: theme                              a map to go with the scene
//   + a loose end, kept for next time
// The last scene of a story lists its endings instead of choices.
const SOURCE = `
@ Mystery | 285 | t.quest | Something is wrong, and nobody will say what
# The Village That Stopped Sleeping | Nobody in Hollin has slept for nine days | t.tavern
~ Mayor Orla Hollis | Has been awake for nine days and laughs too much. Wants the travelers to stay, eat and ask no questions.
~ Pip | A boy of eight, the only one who still sleeps. Hears singing from the well.
~ The Lullaby | A lonely spirit under the well. It sang the village to sleep for three hundred years, until they sealed it in.
= The Bright Windows
> It is past midnight when you reach Hollin, and every window is lit. A man is painting his fence. Two women hang washing in the dark. They all turn to you at the same time and smile a little too long. "Travelers! Good. Good. Sit. Nobody here is tired."
! Nobody can sleep since the mayor had the old well sealed nine days ago. They are frightened, and hiding it badly.
? Talk to the villagers | Insight 10: they are terrified. Their hands shake. One whispers, "Ask the mayor about the well."
? Look around the square | Perception 12: the well is covered with fresh planks and forty nails. The wood is warm.
? Try to go to bed | They lie awake too. Around three o'clock, very faintly, something hums below the floor.
= Pip Knows
> A small boy tugs at your sleeve. He is the only person here who does not have grey rings under his eyes. "She only wants to finish her song," he says. "They nailed the lid on in the middle."
! Pip sleeps in the cellar of the inn, close enough to the well to hear the song through the wall.
? Ask Pip about her | "She sings everyone to sleep. The mayor's wife fell asleep and did not wake up. So he shut her in."
? Ask the mayor | Persuasion 13: he breaks down. His wife was very old. He needed somebody to blame.
? Open the well at once | Athletics 12 to pull the planks. The villagers panic, and three of them try to stop you with tools and no plan.
fight: easy village-witch bandit
= Down the Well
> The rope is old but holds. At the bottom there is no water, only a round door of white stone, open a hand's width. The humming is louder here. It is beautiful, and it has the wrong number of notes.
! Nine days of silence have turned the spirit's loneliness into shapes that walk. They are not evil. They are bad dreams with nowhere to go.
? Hum along | Performance 12: the dreams step aside and let the singer through.
? Sneak past | Stealth 13: one dream notices, and it looks like somebody the sneaker misses.
? Fight through | The dreams burst like smoke, and each one sighs.
fight: fair shadow
dungeon: crypt
= The Singer
> In the last room sits a woman made of candlelight, with her back to you. She sings four notes, stops, and starts again. "I cannot remember how it ends," she says. "They closed the lid, and I lost my place."
! If nobody helps her finish the song, she tries again with all her strength, and that hurts.
? Help her finish the song | Performance or Arcana 14. Each player may add one line. Best of 2 if they ask Pip, who knows it by heart.
? Tell her about the mayor's wife | She remembers. "She asked me to. She was so tired." She gives you a ring to take back to him.
? Silence her for good | She does not want to fight. She screams anyway.
fight: hard ghost shadow
= Morning in Hollin
> The sun comes up over a village where every door is open and nobody moves. For one long moment you think the worst. Then somebody snores.
! Choose the ending that fits what they did.
? She finished the song | The village sleeps for two days. The mayor wakes last, wearing his wife's ring. Hollin will always have beds for you.
? She was destroyed | They can sleep again, but nobody in Hollin ever dreams. Pip will not look at you.
? The well stays closed | You leave at dawn. Behind you, one by one, the windows light up again.
+ The white door under the well was built by somebody. There is another one in the capital.

# The Duke's Second Shadow | A duke hires you to find out who is following him. It is his own shadow | t.villain
~ Duke Anselm Vane | Charming, rich and afraid of lamps. Made a bargain at nineteen and hopes you will not find out.
~ Captain Dessa Oakes | Head of his guard. Honest to a fault. Has seen the shadow move by itself, and thinks she is going mad.
~ The Second Shadow | Wants its body back. It was the real Anselm, twenty years ago.
= A Dinner by Daylight
> The duke receives you at noon in a hall with every curtain open and not one candle. "Someone means to kill me," he says pleasantly, and passes the bread. Behind his chair his shadow lies on the wall. It does not pass the bread.
! The man at the table is a creature that traded places with the duke's son long ago. The shadow is the real man.
? Watch the shadow | Perception 12: it is pointing at the duke. Then at you. Then it holds a finger to its lips.
? Question the duke | Insight 14: he is truly afraid, but not of a murderer. He never once says "my father."
? Talk to the captain | "It moves at night. I have told nobody. Please tell me you saw it too."
= The Locked Nursery
> At the end of the east wing is a door with three locks and a child's height marked on the frame. The marks stop at nineteen. Beside the last one somebody has scratched, very small, LET ME OUT.
! The bargain was struck here. A dark mirror still hangs under a sheet.
? Open the door | Sleight of Hand 13, or the captain has two of the three keys and a strong shoulder.
? Look into the mirror | You see the room as it was twenty years ago. A young man is crying, and something wearing his face is not.
? Set a trap for the shadow | Bring one lamp and wait. It comes gladly. It has been trying to talk to somebody for years.
fight: fair living-armor
= What the Shadow Says
> By the light of a single lamp the shadow kneels and writes with one finger in the dust. MY NAME IS ANSELM. HE HAS MY FACE. BREAK THE GLASS WHILE HE STANDS IN DARKNESS. Then, slowly: HE HAS BEEN KIND TO MY PEOPLE. I DO NOT KNOW WHAT IS RIGHT.
! Every word is true. The false duke has ruled well for twenty years.
? Believe it | It can help. It may put out one light, anywhere in the castle, once.
? Confront the duke in public | He goes pale, asks for one private hour, and spends it hiring killers.
? Take the mirror | It is heavy and cold, and it whispers offers to whoever carries it. Resist with Wis 12.
fight: fair hired-killer thief
= The Hour Without Lamps
> The hall is dark. The duke stands in the middle of it with a sword he plainly knows how to use, and for the first time he has no shadow at all. "Twenty years," he says. "I built the bridges. I fed them in the bad winter. What did he ever do but be born?"
! He will talk as long as you like. He will not go back into the glass by choice.
? Break the mirror | The one who swings takes 2d6 cold. The two trade places in a sound like tearing cloth.
? Offer him a way out | Persuasion 16: he will leave the name behind and go, if somebody promises to keep the bridges mended.
? Fight | He is quick and sad, and the darkness fights on his side.
fight: hard shadow living-armor
= Who Sits at the Table
> The curtains are opened. The captain looks from one face to the other and waits for somebody to tell her whom she serves.
! Choose the ending that fits what they did.
? The real Anselm rules | He has never held a fork as a grown man. He will need friends, and he will remember who came.
? The false duke stays | You are paid in gold and silence. Every shadow you meet for a month bows to you.
? They share the name | One rules by day and one by night. It should not work. It does.
+ The mirror came from a seller of bargains, who keeps a list of everyone who ever bought one.

# Thirteen for Dinner | A snowed-in inn, twelve guests and one who should not be here | t.weather
~ Mabel Kettle | The innkeeper. Counts everything twice. Would do anything to protect the girl in the kitchen.
~ Brother Osric | A traveling monk who does not know any prayers. He is a hunter, and he is hunting.
~ Lark | The kitchen girl. A young werewolf, and more frightened than anybody.
= Snowed In
> Snow has closed the pass. The Sleeping Badger is warm, loud and full. The innkeeper counts the guests, frowns, and counts again. "Twelve rooms," she mutters. "Twelve names in my book. So who are you all, then?" There are thirteen people at the tables.
! The thirteenth is Brother Osric, who came in through the cellar. He is waiting for the moon.
? Count for yourself | Investigation 12: the monk has no room key, and his boots are dry. He has been here since before the snow.
? Get to know the guests | A merchant, two sisters, an old knight, a card player. Each noticed something scratching last night.
? Help in the kitchen | Lark drops a plate when somebody says "full moon." There is a chain under her bed.
= The Barn
> A scream, and then the horses. In the barn a pony lies in the straw, and big tracks lead out into the snow. After ten steps they become the tracks of bare human feet.
! Lark did this, and remembers none of it. She chained herself up. Somebody cut the chain.
? Follow the tracks | Survival 12: they go to the kitchen door. The chain beside it was cut with a good tool.
? Calm the guests | Persuasion 13. If it fails, they start pointing at the strangers, and that means you.
? Search the rooms | Investigation 14: a silver knife and a list of names in the monk's bag. Every name is crossed out but one.
= The Hunter's Offer
> The monk is waiting for you on the stairs. The kindness has gone out of his face. "There is a monster in this house," he says. "I need it to change, so that nobody will weep when I kill it. Stay out of my way until moonrise and I will pay you half."
! He cut the chain. He is paid by the head, and only for wolves.
? Refuse | He shrugs and whistles. His dogs have been waiting in the snow.
? Pretend to agree | Deception 13: he tells you his plan and turns his back.
? Warn Lark and Mabel | Mabel has a herb that slows the change. It grows in the cellar, and something else lives down there.
fight: fair wild-dog
= Moonrise
> The clouds tear open, and the snow turns silver. In the kitchen a girl grips the edge of the table and says, very quietly, "Please go. Please go. Please go." On the stairs, a blade comes out of its sheath.
! Lark becomes a wolf for one hour. She knows the voice of anybody who was kind to her.
? Protect Lark from the hunter | He fights well and dirty, and he has one helper left among the guests.
? Hold the wolf without hurting her | Athletics or Animal Handling 14, three times. Kind words give best of 2.
? Lock everyone in and wait | One hour. Something heavy leans on the door. Ask each player what they whisper to keep the others calm.
fight: hard hired-killer bandit
= The Thaw
> By morning the pass is open. The innkeeper stands in the door with her book and counts everybody out.
! Choose the ending that fits what they did.
? Lark lives, and the hunter is gone | She asks if she may walk with you as far as the next town. Mabel gives you a key to a room that is always yours.
? Lark was killed | The hunter pays, as promised. Mabel counts the coins, and then the chairs, and closes the inn.
? Nobody ever finds out | Thirteen came, and twelve leave. You will always wonder.
+ The hunter's list had a second page, and one of the names on it is somebody you know.

@ Danger | 25 | t.fight | Something is coming, and somebody has to stand in its way
# The Goblins Want Peace | The goblins have surrendered. Nobody knows what to do | e.goblin-king
~ Grubnick | Goblin envoy in a stolen wedding hat. Proud, polite and terrified. Speaks for eighty goblins and their children.
~ Commander Rosa Dunmore | Holds the wooden wall with nineteen tired soldiers. Lost a brother to goblins.
~ The Hungry One | An ogre chief from the north who has been eating his way south.
= The White Flag
> The horns blow at dawn, and everybody runs to the wall. In the field stand eighty goblins in the rain. In front of them, under a white tablecloth on a stick, a very small one in a wedding hat clears his throat. "We would like," he shouts, "to come IN, please."
! They are running from an ogre who takes one village after another. He is a day behind them.
? Go out and talk | Grubnick bows to everyone, including a horse. He will give up every weapon. He will not say why until asked twice.
? Search them for tricks | Insight 11: no trick. They have brought their grandmothers.
? Ask the commander | "My brother is under that field. You go and talk to them. I might not be able to stop."
= What Follows Them
> You ride north to see for yourself. The first village is empty. So is the second. In the third there is a dinner table in the middle of the road, forty feet long and made of doors. The plates are cartwheels. One chair is still warm.
! The ogre's scouts are near, and they are quick for their size.
? Read the tracks | Survival 12: two dozen raiders and one enormous barefoot giant of an ogre. He limps on the left.
? Look for survivors | Perception 13: a baker hides in her oven. She says he sings while he eats and hates bells.
? Lay an ambush | Stealth 13 for the first blow.
fight: fair orc wild-dog
= One Night to Prepare
> You are back by nightfall. Nineteen soldiers, eighty goblins and one wooden wall. The commander and the envoy stand at the same map and do not look at each other. Everybody looks at you.
! Each good plan here makes the last fight easier. Count them.
? Make them work together | Persuasion 14, or let the goblins dig. They are astonishingly good at pits.
? Build something | Smithing, Tinkering or Investigation 13: a bell tower, a pit or a catapult. Each success removes one enemy tomorrow.
? Slip away to face him tonight | Stealth 15 to reach his tent. He is awake, and he is lonely.
= The Hungry One
> He comes singing. The ground counts his steps for you. He wears a church bell for a helmet with the tongue torn out, and he looks at the wall the way you look at bread. "Little town," he calls, "are you done yet?"
! He limps on the left. Bells hurt him. If he falls, the rest run.
? Ring the bells | Every bell in town at once. He has worst of 2 on everything while they ring.
? Hold the wall | Goblins and soldiers, shoulder to shoulder. Name one of each and make the players care.
? Offer him a seat | Persuasion 17: nobody has ever cooked for him. He sits down. This could still go very wrong.
fight: hard ogre orc
= The Morning After
> The rain has stopped. A goblin grandmother is making soup for soldiers. The commander stands where her brother is buried, and somebody small is standing beside her with his hat in his hands.
! Choose the ending that fits what they did.
? The goblins stay | The town grows by eighty. In a year you will not remember which half was which.
? The goblins move on | They leave before breakfast. The wedding hat is on the gatepost, for you.
? The wall fell | You got most of them out. Two peoples, one road and nowhere to go. They follow you.
+ The ogre was not hungry by nature. Something in the north is making things hungry.

# The Last Bridge | Hold one bridge until sunrise, so that a whole city can cross | t.fire
~ General Sten Ironwood | Old and tired, and right about nearly everything. Cannot walk any more.
~ Wren | A messenger of fourteen who lied about her age. Will not leave.
~ The Pale Captain | Leads the dead army. Used to serve under the general, and has a question for him.
= Eleven Hours
> Behind you a city is walking: carts, cows, grandfathers, a man carrying a door. In front of you is a stone bridge, and on the far side of the river there are lights in the fog. The general looks at the sky. "Sunrise in eleven hours," he says. "They need all of it."
! The dead march only at night. If the bridge holds until sunrise, everybody lives.
? Look at the bridge | Investigation 12: the middle arch is weak. It could be brought down, but then nobody else can cross.
? Get people moving | Persuasion 12: they walk faster if somebody sings. Ask the players for the song.
? Set up defenses | Any clever idea gives best of 2 once in the first fight.
= The First Wave
> Around midnight the fog walks onto the bridge. It has feet. They do not hurry and do not shout. The only sound is old armor, and water.
! This wave is a test. Someone is watching from the far bank, and counting you.
? Hold them on the bridge | Only three can stand side by side. A good place to be brave.
? Push them into the river | Athletics 12. The dead do not swim. They do walk on the bottom, and arrive an hour later.
? Look for their leader | Perception 14: a pale man on a pale horse salutes. He salutes the general.
fight: fair skeleton zombie
= The Captain's Question
> The fighting stops. The pale man rides to the middle of the bridge alone and takes off his helmet. "One question for the general," he calls. "Then I will give you an hour." Behind you, the old man closes his eyes. "I know what it is," he says.
! Ten years ago the general left a company behind to save an army. Nobody ever told them why. The question is: did you know?
? Bring the general forward | He says yes, he knew, and he is sorry. The captain nods. You get your hour, and he fights with less anger.
? Answer for him | Deception or Persuasion 15. The captain knows a lie. He respects a kind one.
? Attack him now | Dishonorable, and tempting. He is alone for exactly one round.
= The Hour Before Dawn
> The last carts are at the bridge when it breaks. A wheel, an axle, and forty people stuck behind it. Wren is under the cart pulling at a child's foot. On the far side the whole fog starts to move.
! This is the big one. Offer a hard choice: the bridge, the cart or the captain. They cannot do all three at once.
? Free the cart | Athletics or Tinkering 14. Two rounds. Somebody has to cover them.
? Break the bridge | It needs one great blow in the middle. Whoever strikes it had better be able to jump.
? Face the captain | If he falls, they all stop and wait to be told what to do.
fight: hard grave-knight skeleton
= Sunrise
> The first light touches the water, and the fog lets go. Where an army stood there are only helmets, and the river takes them one by one. Behind you, for the first time all night, it is quiet.
! Choose the ending that fits what they did.
? The bridge held | They will name children after you. The general asks for a chair, so he can watch the sun.
? The bridge is gone | The city is safe, and cut off from everything it was. Somebody has to tell them.
? Somebody stayed behind | Let the player describe the last thing they saw. Every year a lamp is lit in the middle of the river.
+ Dead soldiers do not wake by themselves. Someone called them, and called them by name.

# The Dragon Is Late | Every year the dragon comes for its tribute. This year it did not, and that is worse | e.dragon
~ Tilda Copperpot | Mayor and shepherd. Has paid the dragon forty years running and has grown rather fond of it.
~ Ember | A dragon the size of a dog. Three weeks old, always hungry, and thinks one of you is its mother.
~ Sir Fitch Redfern | Famous dragon slayer. Very handsome. Has never actually slain one, until now, by accident.
= Forty Sheep and No Dragon
> Forty sheep stand in the square with ribbons round their necks. The whole village is looking at the sky. "Every year at noon," says the mayor, "for a hundred and six years. It takes the sheep, and nothing else ever dares come near us." She looks at the woods. "It's gone four."
! The dragon is dead. Everything that was afraid of it will know by tonight.
? Ask about the dragon | They call her Grandmother. She is fierce, punctual and polite. She once put out a barn fire.
? Look at the woods | Perception 12: eyes. A lot of them, and closer than an hour ago.
? Climb the mountain | It is half a day. The mayor packs lunch and asks you to take the smallest sheep.
= The Woods Come Closer
> The first night is loud. Something knocks over the bee hives. Something laughs. In the morning a word is scratched into the mayor's door in letters as long as your arm: OURS.
! The local raiders are testing the village. More come each night until somebody settles it.
? Defend the village | A quick, nasty fight among bee hives.
? Bluff | Deception 14: build a dragon out of a barn roof, lamps and a bellows. Let the players describe it. It buys two nights.
? Follow them home | Survival 13: they are moving up the mountain as well. They want the hoard.
fight: fair gnoll goblin
= The Hero
> Halfway up you meet a knight sitting on a rock, in armor that has never been scratched. He is staring at his hands. "I only shouted," he says. "It's what you do. You shout a challenge. She was so old. She stood up, and she looked at me, and then she just... lay down."
! She was dying anyway. She was guarding something, and he did not look.
? Comfort him | Insight 11: he needs to be useful. He will carry anything, and he is braver than he thinks.
? Ask what she was guarding | "Guarding? There was a noise. Like a kettle." He goes white. "Oh no."
? Send him home | He goes. If you do this he comes back in the last fight, at the perfect moment.
= Grandmother's Cave
> She lies curled like a cat on a hill of gold, and she is bigger than the church. She looks asleep. Under her wing, something hiccups, and a small flame lights up the coins.
! The hoard is a hundred and six years of tribute, and it was never spent. The raiders are right behind you.
? Go to the hatchling | Animal Handling 12: it bites, apologizes with its eyes and climbs into somebody's hood.
? Protect the cave | The raiders come in greedy and loud. They do not look up.
? Take some gold | Nobody stops you. The baby watches which hand you use.
fight: hard gnoll orc
dungeon: dragon
= Noon, One Year Later
> Everybody looks at the sky. Forty sheep stand in the square with ribbons round their necks. A very small shadow comes over the hill, much too fast, and misses the square completely.
! Choose the ending that fits what they did.
? Ember guards the village | She takes one sheep, falls asleep on it, and is carried home by children.
? Ember goes with you | She sets fire to three inns in the first month. She is always, always sorry.
? The hoard was taken | You are rich. Somewhere, a great many old dragons are asking each other where their sister is.
+ There was a second nest, and the egg in it was already gone.

@ Wonder | 165 | t.item | A strange door opens, and you go through
# The Market Under the Moon | A market that sells everything except the way out | t.shop
~ Madam Thistle | Runs the market. Three eyes and perfect manners. Never lies, and never tells you the important part until you ask.
~ Hob | Sells maps of places that do not exist yet. Sold his own name long ago and misses it.
~ Juniper | A girl from your village, missing for a week. She has been bidding, and winning.
= The Wrong Alley
> You turn a corner you have turned a hundred times, and the street goes on. Lanterns float over crooked stalls. A cat is haggling. Somebody is selling thunder by the jar. A tall woman with three eyes bows to you. "First visit? You may pay with anything you have. Anything at all."
! The market appears for three nights. Whoever is inside when it closes belongs to it.
? Look at the stalls | On sale: a good night's sleep, a door, the last word in any argument. Prices: a memory, a color, your left-handedness.
? Ask how to leave | "The way you came, dear, until the third bell." The first bell has just rung.
? Look for Juniper | Perception 11: she sits in the front row of the auction in a coat made of evenings.
= The Things People Pay
> Every stall has a small pile of payments on it. In a jar, somebody's laugh. On a hook, a dozen shadows. A sad man offers you a map. "I would tell you who I am," he says, "but I sold it."
! Each player may buy one thing here. Make the price a detail of their character, not gold.
? Buy something | Roll a magic item. Then ask the player: what do you give up, and who will notice first?
? Help the sad man | His name is on a stall three rows down. Persuasion 13, or a trade: one true secret.
? Steal something | Sleight of Hand 15. If it fails, the lanterns turn red, and the stall holders put down their cups.
fight: fair living-broom imp
= The Auction
> "Lot nineteen," calls Madam Thistle. "One ordinary childhood, barely used." Juniper has her hand up. She has already sold her birthday, her freckles and the way home. She sees you and does not know who you are.
! She came to buy her sick mother another year. She got it. She has kept on paying ever since.
? Bid against her | Ask each player: what would you give? The best answer wins. Do not roll.
? Remind her who she is | Persuasion 14, or best of 2 with anything from home: a song, a smell, a nickname.
? Read the small print | Investigation 13: a buyer may return everything, once, if somebody else stands in as a guarantee.
= The Second Bell
> The second bell rings, and the shutters begin to close. The streets have moved. Something large and well dressed is folding up the stalls, and it folds up a customer as well. "Closing time," it says. "Everything must go."
! It is the market's bailiff, and he only takes what is unpaid. Anyone with a debt is fair game.
? Run | Three checks of any kind at 12. Each player says how they help. Every failure costs one thing they bought.
? Pay the debts | Someone can settle for everybody with one thing they truly love.
? Fight the bailiff | He is very strong and extremely polite.
fight: hard gargoyle living-armor
= The Third Bell
> You fall out into an ordinary alley. It is morning. It smells of rain and bread. When you turn around, there is a brick wall and a cat, who looks at you as if you had been about to say something.
! Choose the ending that fits what they did.
? Juniper is home | She remembers most of it. Her freckles come back in the spring, in slightly different places.
? Somebody took her place | The market has a new stall. It sells whatever that person was best at.
? You got out alone | Her mother is well, for exactly one year. She asks if you have seen her daughter.
+ In somebody's pocket there is a receipt for a thing they do not remember selling.

# The Giant Who Swallowed the Sea | The tide went out and did not come back | t.water
~ Captain Nessa Saltmarsh | Her ship stands upright in the mud. Swears in four languages. Knows the old stories, and hates that they are true.
~ Osk | A giant, as big as a hill, who has a stomach ache. Not wicked. Embarrassed.
~ Queen Coral | Rules the city under the sea, and is now sitting in the open air in front of everyone. Furious.
= No Tide
> The harbor is empty. Not of ships. Of sea. Boats lean in the mud like drunks, and fish look surprised. Children are already running out over the sand. A bell is ringing that has been under the water for three hundred years.
! A giant drank the bay in one go because a voice told him it would make him big enough to be loved. He now cannot let go of it.
? Walk out onto the sea floor | Survival 11: one straight furrow leads to the horizon, as if somebody had used a straw.
? Get the children back | Something in the weeds is hungry too, and has legs.
? Talk to the captain | "My grandmother told it to me. The giant drinks, the sea people blame us, and then there's a war."
fight: easy alligator snake
= The City With No Water
> Towers of shell stand dripping in the sun. The sea people sit in their last pools with wet cloths on their heads and look at you with hatred. On a throne in a bathtub sits a queen. "Land people," she says. "Give it back, or by tomorrow we will come and live in YOUR houses."
! They have about one day. She is proud, frightened and quite right to be angry.
? Swear to help | Persuasion 12: she lends you her horn. One blast calls one great wave, once.
? Carry water | Tiring and kind. Everyone who does it gets best of 2 with the sea people from now on.
? Ask who hates her | Insight 13: a sorcerer she banished. He has a lovely voice.
= The Hill That Groans
> The furrow ends at a hill. The hill has a nose. It is lying on its back with its hands on its belly and its cheeks puffed out, and a tear as big as a pond runs down into its ear. When it sees you it shakes its head, very carefully.
! If he opens his mouth, the sea comes back all at once and drowns the coast. It has to be slow.
? Make him feel better | Medicine 13: he needs to burp. Everybody within a mile needs warning.
? Talk to him | He can only nod. Yes, a voice. Yes, a promise. Yes, he is sorry. No, he does not know how to stop.
? Climb inside | Through the nose. It is dark, wet and full of ships.
dungeon: cave
= The Voice
> A thin man is standing on the giant's chest like a captain on a deck. "Oh, let it all out, my friend," he calls sweetly. "All at once. Think how sorry they will be." The great cheeks tremble.
! If the sorcerer keeps talking for four rounds, Osk lets go. Silence him, or give Osk something better to listen to.
? Stop the sorcerer | He has pets that were grown in the dark.
? Out-talk him | Persuasion or Performance 15. Tell Osk what is true about being big.
? Blow the horn | The wave comes from behind and washes the giant's belly clean, along with the sorcerer and very nearly you.
fight: hard fire-mage giant-spider
= High Water
> It comes back the way it should: a finger deep, then a hand, then a knee. Boats shake themselves and stand up. Out past the harbor wall something the size of a hill waves, very shyly.
! Choose the ending that fits what they did.
? The sea came back gently | There is a party on the beach, half in the water. Osk is asked to dance. He is careful.
? It came back all at once | Half the harbor is gone. Everybody lives, because somebody rang that bell in time.
? The sea people moved in | They have your bathtub. It turns out they are excellent cooks.
+ The sorcerer learned the voice from a shell, and the shell is still talking.

# A Letter From Yourself | A letter in your own handwriting, dated next year, says: do not open the door | t.traps
~ Ivo Quickly | Keeper of a lighthouse with no sea. Repairs clocks. Has met you before, he says, and you were ruder.
~ The Other You | Older, scarred and very tired. Has come back eleven times, and failed each time.
~ The Patient Thing | Waits behind the door. It has never lied to anyone. It never needed to.
= The Letter
> The letter is old and soft from being folded, and the handwriting is yours. "By now you are in the inn at Fairweather, and it has started to rain. Do not go to the lighthouse. Do not open the door. If you read this, I failed again. I am sorry about the horse." Outside, it starts to rain.
! The letter is real. Pick one player as the writer. Later, let them write one line of it.
? Go to the lighthouse | Of course they do. Ivo has already put the kettle on, and there are exactly enough cups.
? Test the letter | Arcana 13: the ink is a year old, and has not been mixed yet.
? Do not go | In the morning there is a second letter: "Good try. That was the fourth time."
= The Lighthouse With No Sea
> It stands in the middle of a wheat field and its lamp turns, though there is no ship for two hundred miles. Four hundred clocks tick inside. They all show different times, except for the one by the cellar stairs. That one is counting down.
! It reaches zero in one hour. Then the door in the cellar opens whether anybody touches it or not.
? Ask Ivo everything | "You came eleven times. You always choose the same thing. Do try to surprise me."
? Look at the clocks | Tinkering or Investigation 13: stopping the right one gives you one do-over later. Any roll, any time.
? Go down | The stairs are longer than the tower is tall. You pass your own muddy footprints, going down. None come back.
= The Other You
> Someone is sitting in front of the door with a sword across their knees. They look up, and it is like a mirror that has had a bad year. "No," they say. "Not again. I will not watch it again." They stand up. They know exactly how you fight.
! They truly believe that stopping you is the only way left. They will not kill.
? Listen | Insight 12: in every version you opened the door to save somebody. You never once asked it a question.
? Fight | They know your best trick. Describe an attack that this character has never tried before.
? Show them the letter | They read it and laugh until they cry. "I never wrote the part about the horse."
fight: fair veteran-soldier
= The Door
> The clock says zero. The door opens without a sound, and behind it is the inn at Fairweather, dry and warm, with everybody you have ever lost sitting at one long table. An empty chair is pulled out. "There is no trick," says a patient voice. "There is only a price. Would you like to hear it?"
! The price: for each person who comes back, someone is forgotten. It keeps its word. That is the horrible part.
? Hear the price and refuse | Resist with Wis 13. Ask the player who they saw. Then the table is gone, and the thing behind it is not patient any more.
? Ask it a question | Nobody ever has. "What do YOU want?" Long silence. "To close," it says. "From the inside, I cannot."
? Say yes | One person comes home. Ask the table quietly: who do you no longer remember?
fight: hard cave-watcher shadow
= The First Line
> You sit in the lighthouse with a clean sheet of paper. The clocks all show the same time now. Ivo puts down a pen. "One letter," he says. "It always gets there. What will you tell them?"
! Choose the ending that fits what they did. Then let the player write the letter, for real, and keep it.
? The door is closed for good | The lamp goes out. In the wheat field, for the first time, you hear the sea.
? The door is still there | You take the chair in front of it, and lay your sword across your knees. For now.
? Somebody came back | They are just as you remember. They keep asking about a friend of yours, and you do not know the name.
+ The letter mentioned a horse, and you do not own a horse. Not yet.
`;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const MOODS = [];
export const STORIES = new Map();
let story, scene;
// Straight quotes are easier to type. Players' screens get curly ones.
const curl = (s) => s.replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/'/g, '’');
for (const line of SOURCE.split('\n').map((l) => curl(l.trim())).filter(Boolean)) {
  const m = line.match(/^(@|#|~|=|>|!|\?|\+|fight:|dungeon:) (.+)$/);
  if (!m) throw new Error(`Unknown story line: ${line}`);
  const [name, ...more] = m[2].split(' | ').map((s) => s.trim());
  if (m[1] === '@') MOODS.push({ id: slug(name), name, hue: +more[0], pic: more[1], text: more[2], stories: [] });
  else if (m[1] === '#') {
    story = { id: slug(name), title: name, about: more[0], pic: more[1], people: [], scenes: [], next: '' };
    MOODS.at(-1).stories.push(story);
    STORIES.set(story.id, story);
  } else if (m[1] === '~') story.people.push({ name, text: more[0] });
  else if (m[1] === '=') { scene = { name, read: '', secret: '', choices: [], fight: '', theme: '' }; story.scenes.push(scene); }
  else if (m[1] === '>') scene.read = m[2];
  else if (m[1] === '!') scene.secret = m[2];
  else if (m[1] === '?') scene.choices.push([name, more[0]]);
  else if (m[1] === '+') story.next = m[2];
  else scene[m[1] === 'fight:' ? 'fight' : 'theme'] = m[2];
}
