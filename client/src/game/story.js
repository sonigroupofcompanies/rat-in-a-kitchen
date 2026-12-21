// The story of Rat in a Kitchen.
//
// The Nibble Clan lives under the floor of number twelve, Maple Lane. Winter came early, the barn granary is gone,
// and the only food for miles is in the kitchen of Roger: a grey-haired night owl in plaid pyjamas and round glasses,
// who is far less sleepy than he looks. Elder Whiskers, the clan's grandmother, tells the tale.

export const NARRATOR = 'Elder Whiskers';

/** The paper-cut intro: one narrated line per page. */
export const INTRO_LINES = [
  'Midnight at number twelve, Maple Lane. The whole house is fast asleep…',
  '…except the Nibble Clan, huddled beneath the floorboards. Winter came early. The old barn is gone, and our larder is empty.',
  'Above us lives Roger. Night owl. Pyjama enthusiast. Guardian of the last good cheese in the county.',
  'Beyond the hole lies his kitchen. Shelves of food, enough to last the whole winter…',
  '…but Roger is not as sleepy as he looks. Traps. Locks. A cat. And, rumour has it, a pellet gun.',
  'So here is the plan, little ones. Sneak. Steal. Dig. And fill the nest before the thaw.',
];

/** Length in seconds of each recorded intro clip, used to time the word-by-word captions. */
export const INTRO_SECS = [6.3, 8.9, 8.0, 6.4, 9.3, 8.0];

/**
 * One chapter per night: `story` is read aloud on the night card, `win` after a cleared night, `lose` after a bust.
 * The last night also has an epilogue.
 */
export const STORY = {
  1: {
    story: 'Listen close, little ones. Roger sleeps like a log, and the fridge hums a lullaby. Slip out, grab what you can, and come straight home.',
    win: 'Not bad, pups. The nest eats tonight. But Roger will notice the missing cheese by morning.',
  },
  2: {
    story: 'Roger noticed. Now there are glue traps on the floor. Sticky, shiny, and mean. Watch your paws, and if you get stuck, call a friend.',
    win: 'Sticky business, but you made it. Roger muttered all morning about a mouse. He has no idea how many of us there are.',
  },
  3: {
    story: 'Roger bought child locks for the cupboards. For rats! Two noses are better than one. And I hear he fetched something from the garden shed. A pellet gun. Keep moving, and sidestep when the red ring appears.',
    win: 'You dodged a pellet and cracked a lock. Roger is out there right now, polishing that gun and talking to himself.',
  },
  4: {
    story: 'Little lamps that blink when you pass. Motion sensors! Roger thinks he is very clever. He is, a little. Stay out of their glow.',
    win: 'The lamps flashed, but you were quicker. Roger is checking the batteries and wondering why they keep going off.',
  },
  5: {
    story: 'Mr. Biscuit moved in today. Orange, smug, and fast. But hear me: no cat can follow you under the table, or down a hole.',
    win: 'Mr. Biscuit sat by the hole all night, purring at nothing. Cats are brave until you are underneath them.',
  },
  6: {
    story: 'Roger\u2019s sister visited, and now the pantry is overflowing. Big food, slow rats. Do not carry it alone. Team up, and haul.',
    win: 'A whole wheel of cheese, carried home by four tiny rats. They will sing about this one for years.',
  },
  7: {
    story: 'Roger cannot sleep anymore. He blames the noises, and he is right. Use the tunnels, hide under the table, and be patient.',
    win: 'He lay awake all night, listening to the walls. We lay awake too, full and happy.',
  },
  8: {
    story: 'He has done everything. Locks, lamps, a cat, glue, and pellets, all at once. Tonight only the bravest rats eat.',
    win: 'Fortress Kitchen has fallen. Roger sat on the stairs at dawn and said nothing at all. Nothing printable, anyway.',
  },
  9: {
    story: 'Roger bought a robot vacuum. It hums, it bumps, and it eats crumbs. Our crumbs! Do not drop anything, and mind your tails.',
    win: 'You outran a machine. It is still going round in circles, looking for crumbs that are already in our nest.',
  },
  10: {
    story: 'The cat patrols. The vacuum patrols. Roger runs on coffee. Sprint when you must, but mind your stamina.',
    win: 'The night shift is over, and so are the nerves of one very tired human.',
  },
  11: {
    story: 'The whole house is baking. Roger is having guests, and there is more food here than we could eat in a winter. If we dare take it, together.',
    win: 'We took the best of the feast. Roger found the empty platters and counted the guests twice.',
  },
  12: {
    story: 'This is it, little ones. Every trap. Every guard. Roger awake at his sharpest. Fill the nest tonight, or we do not see the spring. One last heist.',
    win: 'The nest is full. The winter is beaten.',
    ending: [
      'At dawn Roger came downstairs and found a spotless kitchen, an empty fridge, and one slice of cheese in the middle of the floor.',
      'He looked at the little hole in the wall for a long time. Then he laughed, took off his glasses, and said, \u201cFine. Share.\u201d',
      'And that is how the Nibble Clan and Roger made peace. Well, mostly.',
    ],
  },
};

export const LOSE_LINES = [
  'Roger sleeps easy tonight. Brush off your whiskers, little one. We try again.',
  'That was close. Remember the tunnels, and remember Roger never forgets a trap.',
  'Caught! But no rat was ever made by playing it safe. Again!',
];

/** Roger\u2019s barks. Each is shown in a speech bubble and spoken in his voice. */
export const ROGER = {
  wake: ['*yawn* Something smells like rats\u2026', 'Three a.m. again\u2026 who is in my kitchen?', 'Mmf\u2026 did I hear a squeak?'],
  bed: ['Back to bed\u2026 I\u2019ll deal with you tomorrow.', 'Nothing here. Must be the pipes\u2026', 'Oh well. Bed.'],
  noise: ['What was that?', 'Huh? A noise\u2026', 'Hello\u2026? Is someone there?', 'Not again\u2026'],
  search: ['Come out, come out, wherever you are\u2026', 'I know you\u2019re in here somewhere.', 'Every corner. I\u2019ll check every corner.', 'You can\u2019t hide forever\u2026'],
  under: ['Anyone under there?', 'Checking under the table\u2026', 'Hello? Under the chairs?'],
  behind: ['Behind the fridge, maybe\u2026', 'Hiding behind the bins, are we?', 'Nothing in here\u2026 yet.'],
  giveup: ['Hmph. Gone. For now.', 'Must have slipped away\u2026', 'Fine. But I\u2019m watching.'],
  found: ['THERE you are!', 'Found you!', 'Hiding under my table, huh?!'],
  swat: ['Off my counter!', 'Shoo! Get down from there!', 'Not on the worktop!'],
  tree: ['Come down from there!', 'I can see you up there\u2026', 'You can\u2019t stay up there forever!'],
  suspicious: ['Hm? What\u2019s that\u2026?', 'Did something move?', 'Wait\u2026'],
  spot: ['A RAT!!', 'Get out of my kitchen!', 'I see you!', 'Not my cheese, you little thief!'],
  aim: ['Hold still\u2026', 'Gotcha\u2026', 'Don\u2019t you move\u2026', 'Easy now\u2026 nice and easy\u2026'],
  miss: ['Missed! Come back here!', 'Drat! Again!', 'Stay still, you!'],
  hit: ['Ha! Got one!', 'Take that!'],
  hole: ['It went down a hole! Clever\u2026', 'Down the hole again\u2026'],
  lost: ['Where did it go\u2026?', 'Where did you go\u2026?', 'I know you\u2019re in here\u2026'],
  plug: ['A hole in my kitchen?!', 'Who dug THAT?!', 'My beautiful floor!'],
  trap: ['A little glue trap here\u2026', 'Try this cheese, rats!'],
  gun: ['Time to use the pellet gun.', 'This will sort you out.'],
};
