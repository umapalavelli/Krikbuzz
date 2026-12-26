function squad(team, names) {
  return names.map(([name, role]) => ({ name, role, team }));
}

export const teams = {
  India: squad('India', [
    ['Rohit Sharma', 'batter'], ['Virat Kohli', 'batter'], ['Suryakumar Yadav', 'batter'],
    ['Hardik Pandya', 'bowling_all_rounder'], ['Rishabh Pant', 'batter'], ['Shubman Gill', 'batter'],
    ['Ravindra Jadeja', 'bowling_all_rounder'], ['Axar Patel', 'bowling_all_rounder'],
    ['Jasprit Bumrah', 'bowler'], ['Kuldeep Yadav', 'bowler'], ['Mohammed Siraj', 'bowler']
  ]),
  Australia: squad('Australia', [
    ['David Warner', 'batter'], ['Travis Head', 'batter'], ['Mitchell Marsh', 'bowling_all_rounder'],
    ['Glenn Maxwell', 'bowling_all_rounder'], ['Marcus Stoinis', 'bowling_all_rounder'], ['Josh Inglis', 'batter'],
    ['Tim David', 'batter'], ['Pat Cummins', 'bowler'], ['Mitchell Starc', 'bowler'], ['Adam Zampa', 'bowler'],
    ['Josh Hazlewood', 'bowler']
  ]),
  England: squad('England', [
    ['Jos Buttler', 'batter'], ['Phil Salt', 'batter'], ['Harry Brook', 'batter'],
    ['Liam Livingstone', 'bowling_all_rounder'], ['Ben Stokes', 'bowling_all_rounder'], ['Moeen Ali', 'bowling_all_rounder'],
    ['Sam Curran', 'bowling_all_rounder'], ['Jofra Archer', 'bowler'], ['Adil Rashid', 'bowler'],
    ['Mark Wood', 'bowler'], ['Reece Topley', 'bowler']
  ]),
  Pakistan: squad('Pakistan', [
    ['Babar Azam', 'batter'], ['Mohammad Rizwan', 'batter'], ['Fakhar Zaman', 'batter'],
    ['Iftikhar Ahmed', 'bowling_all_rounder'], ['Shadab Khan', 'bowling_all_rounder'], ['Imad Wasim', 'bowling_all_rounder'],
    ['Shaheen Afridi', 'bowler'], ['Naseem Shah', 'bowler'], ['Haris Rauf', 'bowler'],
    ['Abrar Ahmed', 'bowler'], ['Saim Ayub', 'bowling_all_rounder']
  ]),
  'Coastal Comets': squad('Coastal Comets', [
    ['Ari Solis', 'batter'], ['Nico Vale', 'batter'], ['Tavi Rowan', 'batter'],
    ['Mika Dune', 'bowling_all_rounder'], ['Juno Pike', 'batter'], ['Remy Coast', 'batter'],
    ['Koa Finch', 'bowling_all_rounder'], ['Luz Harbor', 'bowling_all_rounder'],
    ['Cato Reef', 'bowler'], ['Indi Shoal', 'bowler'], ['Sage Current', 'bowler']
  ]),
  'Highland Meteors': squad('Highland Meteors', [
    ['Orin Frost', 'batter'], ['Veda Summit', 'batter'], ['Kellan Ridge', 'batter'],
    ['Mara Cloud', 'bowling_all_rounder'], ['Eli Peak', 'batter'], ['Nia Vale', 'batter'],
    ['Tomas Gale', 'bowling_all_rounder'], ['Priya Stone', 'bowling_all_rounder'],
    ['Rafi Snow', 'bowler'], ['Esme North', 'bowler'], ['Dara Alpine', 'bowler']
  ]),
  'Desert Foxes': squad('Desert Foxes', [
    ['Zara Dune', 'batter'], ['Omar Flint', 'batter'], ['Leila Sand', 'batter'],
    ['Farid Mirage', 'bowling_all_rounder'], ['Hana Sirocco', 'batter'], ['Kareem Oasis', 'batter'],
    ['Yara Cactus', 'bowling_all_rounder'], ['Samir Arid', 'bowling_all_rounder'],
    ['Nabil Ember', 'bowler'], ['Rima Quartz', 'bowler'], ['Tariq Sun', 'bowler']
  ]),
  'Forest Guardians': squad('Forest Guardians', [
    ['Asha Grove', 'batter'], ['Dev Cedar', 'batter'], ['Mira Fern', 'batter'],
    ['Rohan Moss', 'bowling_all_rounder'], ['Tara Birch', 'batter'], ['Ishan Leaf', 'batter'],
    ['Neel Aspen', 'bowling_all_rounder'], ['Sana Willow', 'bowling_all_rounder'],
    ['Kabir Pine', 'bowler'], ['Anya Bloom', 'bowler'], ['Vikram Oak', 'bowler']
  ])
};

export const demoFixtures = [
  { id: 'demo', title: 'India vs Australia · T20 Demo', team_a: 'India', team_b: 'Australia' },
  { id: 'eng-pak', title: 'England vs Pakistan · T20 Demo', team_a: 'England', team_b: 'Pakistan' },
  { id: 'coast-highland', title: 'Coastal Comets vs Highland Meteors · T20 Demo', team_a: 'Coastal Comets', team_b: 'Highland Meteors' },
  { id: 'desert-forest', title: 'Desert Foxes vs Forest Guardians · T20 Demo', team_a: 'Desert Foxes', team_b: 'Forest Guardians' }
];

export function teamsForMatch(match) {
  return {
    firstInnings: teams[match.team_a],
    secondInnings: teams[match.team_b]
  };
}
