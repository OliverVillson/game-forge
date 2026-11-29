/** Port neighbours: who they are, where they hang out, what they like, and what they say. */
import type { State } from './state';

export type NpcId = 'krrsh' | 'miravel' | 'grumble' | 'silk' | 'pib' | 'quillix' | 'nonna' | 'ozzle' | 'zix';
export const NPC_IDS: NpcId[] = ['krrsh', 'miravel', 'grumble', 'silk', 'pib', 'quillix', 'nonna', 'ozzle', 'zix'];

export type Spot = 'board' | 'office' | 'cantina' | 'market' | 'shipyard' | 'upgrade' | 'lab' | 'pads' | 'plaza' | 'window' | 'customs' | 'vent';

interface Line { text: string; when?: (s: State) => boolean; weight?: number }

export interface NpcDef {
  name: string;
  species: string;
  title: string;
  color: string;
  schedule: { from: number; spot: Spot }[];
  loves: string[];
  likes: string[];
  dislikes: string[];
  perk: string;
  lines: Line[];
  scenes: [string[], string[]];
  /** appears only when this flag is set */
  needsFlag?: string;
}

const contrabandHelix = (s: State) => (s.flags.smuggledHelix ?? 0) > 0;
const ships = (s: State) => s.ships.length;

export const NPCS: Record<NpcId, NpcDef> = {
  krrsh: {
    name: 'Krrsh', species: 'Four-armed crab', title: 'Dockmaster', color: '#C8553D',
    schedule: [{ from: 6, spot: 'board' }, { from: 12, spot: 'pads' }, { from: 19, spot: 'cantina' }, { from: 23, spot: 'board' }],
    loves: ['ore', 'bolt'], likes: ['food', 'tea'], dislikes: ['spice', 'ink'],
    perk: 'Berths cost 15% less.',
    lines: [
      { text: 'Pads are clear, berths are dry, skies are mostly not on fire. Good morning!' },
      { text: 'Old Bessie rattles like a tin of bolts. I like her. Honest rattle.' },
      { text: 'Contract Board updates at dawn. The early crab gets the medical run.' },
      { text: 'Four arms. One for the clipboard, one for coffee, two for pointing.' },
      { text: 'Three ships on my pads! Rustwater is waking up, boss.', when: (s) => ships(s) >= 3 },
      { text: 'Heard customs sniffing around our berths. Whatever you are doing... do less of it?', when: (s) => s.heat >= 50 },
      { text: 'Clean record, clean pads. Helix people have started asking about you.', when: (s) => s.heat <= 5 && s.stats.deliveries >= 5 },
      { text: 'Every berth full! I may need a fifth arm.', when: (s) => s.berths >= 6 },
      { text: 'The Regatta is coming. I polish my claws for the starting flag.', when: (_s) => true, weight: 0.5 },
      { text: 'A deed holder! I always knew you had a captain in you.', when: (s) => s.deedOwned },
    ],
    scenes: [
      ['Krrsh: You know, this berth was my father\'s before it rusted shut.', 'Krrsh: He hauled ice for twenty cycles with one claw tied behind his back. Long story.', 'Krrsh: Seeing ships land here again... it clicks something in my shell.', 'Krrsh: Thank you, boss. Truly.'],
      ['Krrsh: I made you something. Do not laugh.', 'Krrsh: It is a berth flag. Hand-stitched. Four-handed-stitched.', 'Krrsh: Every pad in Rustwater flies one now. Yours is the only one with a crab on it.', 'Krrsh: I will put in a word with the Port Authority. Berths will cost you less from now on.'],
    ],
  },
  miravel: {
    name: 'Mira-Vel', species: 'Floating jellyfish', title: 'Accountant', color: '#9C7BC4',
    schedule: [{ from: 6, spot: 'office' }, { from: 13, spot: 'window' }, { from: 18, spot: 'office' }, { from: 22, spot: 'cantina' }],
    loves: ['lily', 'chart'], likes: ['tea', 'medical'], dislikes: ['ore', 'blackfuel'],
    perk: 'All payouts +5%.',
    lines: [
      { text: 'Your upkeep forecast glows a gentle amber. I find that soothing.' },
      { text: 'I float because gravity has never sent me an invoice.' },
      { text: 'Debts are just promises with interest. Keep them small and sweet.', when: (s) => !!s.loan },
      { text: 'Profit three days running! I am bioluminescing with pride.', when: (s) => s.ledger.slice(-3).length === 3 && s.ledger.slice(-3).every((d) => d.income > d.expense) },
      { text: 'Your Heat is high enough to warm my tank. Please be careful, dear.', when: (s) => s.heat >= 60 },
      { text: 'Over ten thousand credits in the account. I may faint. Gracefully.', when: (s) => s.credits >= 10000 },
      { text: 'I keep two ledgers: one for numbers, one for kind deeds. Both look good for you.' },
      { text: 'The window is my favourite spot. Gas giants never ask for receipts.' },
    ],
    scenes: [
      ['Mira-Vel: May I confess something? I was not always an accountant.', 'Mira-Vel: I was a lighthouse. Well, part of a lighthouse colony. Thousands of us, glowing together.', 'Mira-Vel: Numbers felt like being part of something again.', 'Mira-Vel: Your port feels a little like that too.'],
      ['Mira-Vel: I ran the figures on our friendship.', 'Mira-Vel: The result was... unquantifiable. Which is a first.', 'Mira-Vel: I have rearranged your books. Clients will pay you a little more, and they will not even notice why.', 'Mira-Vel: It is called charm. I put it in a spreadsheet.'],
    ],
  },
  grumble: {
    name: 'Grumblestone', species: 'Moss rock-person', title: 'Mechanic', color: '#6E8B3D',
    schedule: [{ from: 6, spot: 'upgrade' }, { from: 11, spot: 'pads' }, { from: 16, spot: 'upgrade' }, { from: 21, spot: 'vent' }],
    loves: ['bolt', 'tea'], likes: ['ore', 'tech'], dislikes: ['tart', 'lily'],
    perk: 'Repairs cost half.',
    lines: [
      { text: 'Hrm.' },
      { text: 'Hrm. Your engine sounds sad. Bring her here.' },
      { text: 'Moss grows on me when I sit still. I do not sit still often.' },
      { text: 'Steam vents keep my moss happy. Good for thinking.' },
      { text: 'You let a ship get that scratched? Hrm. I will fix it. Hrm.', when: (s) => s.ships.some((sh) => sh.hull < 30) },
      { text: 'Mk II modules. Now we are talking. Well. I am grumbling. Same thing.', when: (s) => s.research.done.includes('eng2') },
      { text: 'Big barge on the pad. Good rock. Good ship.', when: (s) => s.ships.some((sh) => sh.cls === 'barge') },
      { text: 'Bolt is a bolt. Good bolt is a friend.' },
    ],
    scenes: [
      ['Grumblestone: Hrm. Sit.', 'Grumblestone: This moss. It is from my home world. Last patch anywhere.', 'Grumblestone: I keep it alive with vent steam and bad jokes.', 'Grumblestone: ...You may water it sometimes. Hrm.'],
      ['Grumblestone: I fixed your coffee machine. It was not broken. Now it is better.', 'Grumblestone: You are good to your ships. Good to me.', 'Grumblestone: From now on, my repairs cost you half. Do not tell the others. Hrm.'],
    ],
  },
  silk: {
    name: 'Silk', species: 'Lanky moth', title: 'Smuggler', color: '#5B3F7A',
    schedule: [{ from: 6, spot: 'cantina' }, { from: 14, spot: 'customs' }, { from: 18, spot: 'vent' }, { from: 21, spot: 'cantina' }],
    loves: ['spice', 'artifacts'], likes: ['lily', 'ink'], dislikes: ['medical', 'tea'],
    perk: 'Bribes cost 25% less.',
    lines: [
      { text: 'Lamps are lovely. I simply prefer to admire them from the shadows.' },
      { text: 'Every crate has two manifests, darling. The one you show, and the true one.' },
      { text: 'Heard you hauled Void Spice past the Helix patrol... impressive. And stupid.', when: contrabandHelix },
      { text: 'Your Heat is a bonfire. Even I would not stand that close.', when: (s) => s.heat >= 70 },
      { text: 'Squeaky clean? How dull. How profitable. How very Helix of you.', when: (s) => s.everContraband === false && s.stats.deliveries >= 6 },
      { text: 'Gutterstar sends its regards. And a slightly sticky fruit basket.', when: (s) => s.rep.syndicate >= 30 },
      { text: 'My coat has eleven pockets. Nine are legal.' },
      { text: 'A Shadowrunner! Oh, she is gorgeous. Matte as midnight.', when: (s) => s.ships.some((sh) => sh.cls === 'shadow') },
    ],
    scenes: [
      ['Silk: Walk with me. Not under the lamp. There.', 'Silk: I was a courier for a Helix vault, once. Wings clipped, wages clipped, dreams clipped.', 'Silk: One night I flew off with a single crate. It held seeds. Only seeds.', 'Silk: I gave them to Verdance. Best thing I ever stole.'],
      ['Silk: You never lectured me. Not once.', 'Silk: People like you are rarer than Xeno-Relics.', 'Silk: Here. A list of customs officers who like gifts. Your bribes will be... gentler.', 'Silk: Burn it after reading. Or frame it. Your call, darling.'],
    ],
  },
  pib: {
    name: 'Pib', species: 'Frog, ex-customs', title: 'Ex-Inspector', color: '#2A9D8F',
    schedule: [{ from: 6, spot: 'customs' }, { from: 12, spot: 'market' }, { from: 17, spot: 'plaza' }, { from: 22, spot: 'customs' }],
    loves: ['ink', 'livestock'], likes: ['food', 'chart'], dislikes: ['spice', 'aicores'],
    perk: 'Heat cools 1 extra point a day.',
    lines: [
      { text: 'This cap? Regulation size. The regulation was written by a much larger frog.' },
      { text: 'Inspections are like weather. Patterns, if you pay attention. Ribbit.' },
      { text: 'I retired after I found a whole smuggler INSIDE a smuggler. Too much paperwork.' },
      { text: 'Your Heat is climbing. My old colleagues will notice. Ribbit.', when: (s) => s.heat >= 40 },
      { text: 'Heat zero! A clean manifest is a beautiful thing.', when: (s) => s.heat === 0 && s.stats.deliveries > 2 },
      { text: 'Space slugs! I love them. Do not tell Helix. They are technically "vermin".' },
      { text: 'Trusted Hauler status. My old badge would salute you.', when: (s) => s.heat <= 10 && s.cleanDays >= 5 },
    ],
    scenes: [
      ['Pib: Can I tell you why I quit customs? The real reason?', 'Pib: A family came through with a slug in a jar. Illegal. Their kid\'s pet.', 'Pib: Rules said confiscate. I said ribbit, and looked away.', 'Pib: Got fired the next week. Best ribbit of my life.'],
      ['Pib: I still have friends in the scanning office.', 'Pib: I told them you are a good egg. Tadpole. Whatever.', 'Pib: Your Heat will cool faster now. Officially, I said nothing.'],
    ],
  },
  quillix: {
    name: 'Dr. Quillix', species: 'Three-eyed owl', title: 'Scientist', color: '#F2C14E',
    schedule: [{ from: 6, spot: 'lab' }, { from: 12, spot: 'window' }, { from: 15, spot: 'lab' }, { from: 22, spot: 'window' }],
    loves: ['chart', 'aicores'], likes: ['tech', 'lily'], dislikes: ['livestock', 'ore'],
    perk: 'Research is 20% faster.',
    lines: [
      { text: 'Three eyes: one for theory, one for practice, one for spotting snacks.' },
      { text: 'Build me a lab and I will build you the future. Probably. Peer review pending.', when: (s) => !s.buildings.rdlab },
      { text: 'The lab hums! Or that is me. Hard to tell before coffee.', when: (s) => s.buildings.rdlab },
      { text: 'Data, my friend! Bring me Data! Anomalies, derelicts, Syndicate gossip!' },
      { text: 'A Xeno-Relic! The patterns on it... they count in primes.', when: (s) => s.relics > 0 },
      { text: 'Six projects complete. My third eye is weeping with joy.', when: (s) => s.research.done.length >= 6 },
      { text: 'The gas giant out there has a storm older than my species. I wave at it daily.' },
      { text: 'Fold Drive works! Mostly! Do not stand near the exhaust of reality.', when: (s) => s.research.done.includes('eng6') },
    ],
    scenes: [
      ['Dr. Quillix: Hoo. You have a moment? Look through this lens.', 'Dr. Quillix: That faint smudge? A signal. Very old. Very patient.', 'Dr. Quillix: Someone out there has been knocking for a long time.', 'Dr. Quillix: One day we will knock back. Together, I hope.'],
      ['Dr. Quillix: I rewrote the lab scheduler. Cut out the coffee breaks. Mine, mostly.', 'Dr. Quillix: Do not worry, I will nap in shifts. Owls are good at that.', 'Dr. Quillix: Our projects will finish faster from now on. Hoo-ray.'],
    ],
  },
  nonna: {
    name: 'Nonna Vrell', species: 'Four-eyed snail', title: 'Cantina Keeper', color: '#FFB347',
    schedule: [{ from: 6, spot: 'cantina' }, { from: 10, spot: 'market' }, { from: 13, spot: 'cantina' }],
    loves: ['tart', 'food'], likes: ['tea', 'ink'], dislikes: ['blackfuel', 'bolt'],
    perk: 'Captain wages 25% less.',
    lines: [
      { text: 'Sit, sit! You look thin. Even for a biped.' },
      { text: 'My shell is my house, but the cantina is my home.' },
      { text: 'Captains come to my bar to brag. I listen. I remember. I recommend.' },
      { text: 'Glowberry tarts on Thursdays. Every day is Thursday if you ask nicely.' },
      { text: 'You hired a captain! Feed them well. Hungry captains take shortcuts.', when: (s) => s.captains.some((c) => c.hired) },
      { text: 'The whole port talks about you now. Mostly nice things. Mostly.', when: (s) => s.stats.deliveries >= 15 },
      { text: 'Festival day! Everyone drinks for free. Except Silk. Silk knows why.', when: (_s) => false },
    ],
    scenes: [
      ['Nonna Vrell: Come, help me stir. Clockwise. Slowly. Snail-slowly.', 'Nonna Vrell: My grandchildren live out at the Shoal. Forty-one of them.', 'Nonna Vrell: Every cargo ship that leaves here carries one of my letters.', 'Nonna Vrell: Yours too, now. You did not know? Well. Now you know.'],
      ['Nonna Vrell: You are family now. Do not argue, it is decided.', 'Nonna Vrell: I told every captain in my cantina: work for my grandchild, take a little less pay.', 'Nonna Vrell: Your captains will cost you less. Eat something before you go.'],
    ],
  },
  ozzle: {
    name: 'Ozzle', species: 'Mushroom-cap merchant', title: 'Market Trader', color: '#9B2D30',
    schedule: [{ from: 6, spot: 'market' }, { from: 20, spot: 'cantina' }],
    loves: ['livestock', 'lily'], likes: ['food', 'artifacts'], dislikes: ['ore', 'chart'],
    perk: 'Market prices 10% cheaper.',
    lines: [
      { text: 'Buy low, haul far, sell high! The oldest song in the galaxy.' },
      { text: 'My spores? Decorative. Mostly. Do not sneeze near the tarts.' },
      { text: 'Check the news ticker before you buy, friend. Prices dance to it.' },
      { text: 'Food is cheap on Verdance today. Just saying. Wink. Can mushrooms wink?' },
      { text: 'You made a profit on a trade run! The market spirit lives in you.', when: (s) => (s.flags.tradeProfit ?? 0) > 0 },
      { text: 'A warehouse! Now you can hoard like a real merchant.', when: (s) => s.buildings.warehouse },
      { text: 'Tomorrow\'s trends, glowing on my board. Fancy research. Takes the fun out of guessing.', when: (s) => s.research.done.includes('log3') },
    ],
    scenes: [
      ['Ozzle: Want to know a secret? I grow my own stock. On my head.', 'Ozzle: Those Lumen Lilies? Spore-grown. Every single one.', 'Ozzle: My whole family were merchants. Spores travel far, you see.', 'Ozzle: You travel far too. We are cousins of a kind.'],
      ['Ozzle: Friend-price! For you only. Forever.', 'Ozzle: Do not tell Nonna. She will want friend-price on tarts.', 'Ozzle: Everything in my stall is now ten percent cheaper. For you.'],
    ],
  },
  zix: {
    name: 'Zix', species: 'Stowaway alien kid', title: 'Deck Scamp', color: '#4FF0FF', needsFlag: 'zix',
    schedule: [{ from: 6, spot: 'pads' }, { from: 10, spot: 'vent' }, { from: 14, spot: 'window' }, { from: 19, spot: 'plaza' }],
    loves: ['tart', 'ink'], likes: ['livestock', 'lily'], dislikes: ['tech', 'ore'],
    perk: 'Gives you the Zix Stripes paint job and a Xeno-Relic.',
    lines: [
      { text: 'I found a bolt! It is mine now. That is how bolts work.' },
      { text: 'When I grow up I will have SIX ships. And a slug. A big slug.' },
      { text: 'Krrsh lets me ride the crane hook if I am very quiet. I am never very quiet.' },
      { text: 'The stars go WHOOSH when your ships launch. Do it again!' },
      { text: 'I named a steam puff after you. It is gone now. It was a good puff.' },
      { text: 'Is the ship with the stripes for me?? It is for me!', when: (s) => (s.flags.zixPaint ?? 0) > 0 },
    ],
    scenes: [
      ['Zix: Can I tell you where I came from? I do not remember much.', 'Zix: A big ship. Lots of humming. Then a crate. Then your crate!', 'Zix: Nonna says I can sleep in the cantina storeroom. It smells like tarts.', 'Zix: This is a good port. I like it here.'],
      ['Zix: I drew you a picture! It is your ship! With STRIPES!', 'Zix: Grumblestone said he could paint it on for real. Can he? Please?', 'Zix: Also I found this shiny rock. It hums. You can have it. It is a present.'],
    ],
  },
};

export function npcVisible(s: State, id: NpcId) {
  const d = NPCS[id];
  return !d.needsFlag || (s.flags[d.needsFlag] ?? 0) > 0;
}

export function hearts(s: State, id: NpcId) {
  return Math.min(5, Math.floor(s.npcs[id].points / 10));
}

export function giftReaction(id: NpcId, gift: string): 'love' | 'like' | 'neutral' | 'dislike' {
  const d = NPCS[id];
  if (d.loves.includes(gift)) return 'love';
  if (d.likes.includes(gift)) return 'like';
  if (d.dislikes.includes(gift)) return 'dislike';
  return 'neutral';
}

export function spotAt(id: NpcId, hour24: number): Spot {
  const sch = NPCS[id].schedule;
  let spot = sch[0].spot;
  for (const e of sch) if (hour24 >= e.from) spot = e.spot;
  if (hour24 < sch[0].from) spot = sch[sch.length - 1].spot;
  return spot;
}

/** Pick today's line deterministically from the available ones. */
export function pickLine(s: State, id: NpcId, day: number): string {
  const lines = NPCS[id].lines.filter((l) => !l.when || l.when(s));
  // prefer reactive lines (with conditions) when they exist
  const reactive = lines.filter((l) => l.when);
  const pool = reactive.length && (day % 2 === 0) ? reactive : lines;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pool[(h + day * 7) % pool.length].text;
}
