const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const User = require("../travel-booking-app/server/models/User");

const FIRST_NAMES = [
  "James","Mary","John","Patricia","Robert","Jennifer","Michael","Linda",
  "William","Elizabeth","David","Barbara","Richard","Susan","Joseph","Jessica",
  "Thomas","Sarah","Charles","Karen","Christopher","Lisa","Daniel","Nancy",
  "Matthew","Betty","Anthony","Margaret","Mark","Sandra","Donald","Ashley",
  "Steven","Kimberly","Paul","Emily","Andrew","Donna","Joshua","Michelle",
  "Kenneth","Dorothy","Kevin","Carol","Brian","Amanda","George","Melissa",
  "Timothy","Deborah","Ronald","Stephanie","Edward","Rebecca","Jason","Sharon",
  "Jeffrey","Laura","Ryan","Cynthia","Jacob","Kathleen","Gary","Amy",
  "Nicholas","Angela","Eric","Shirley","Jonathan","Anna","Stephen","Brenda",
  "Larry","Pamela","Justin","Emma","Scott","Nicole","Brandon","Helen",
  "Benjamin","Samantha","Samuel","Katherine","Raymond","Christine","Gregory","Debra",
  "Frank","Rachel","Alexander","Carolyn","Patrick","Janet","Jack","Catherine",
  "Dennis","Maria","Jerry","Heather","Tyler","Diane","Aaron","Ruth",
  "Jose","Julie","Adam","Olivia","Nathan","Joyce","Henry","Virginia",
  "Douglas","Victoria","Zachary","Kelly","Peter","Lauren","Kyle","Christina",
  "Noah","Joan","Ethan","Evelyn","Jeremy","Judith","Walter","Megan",
  "Christian","Andrea","Keith","Cheryl","Roger","Hannah","Terry","Jacqueline",
  "Austin","Martha","Sean","Gloria","Gerald","Teresa","Carl","Ann",
  "Harold","Sara","Dylan","Madison","Arthur","Frances","Lawrence","Kathryn",
  "Jordan","Janice","Jesse","Jean","Bryan","Abigail","Billy","Alice",
  "Bruce","Judy","Gabriel","Sophia","Joe","Grace","Logan","Denise",
  "Albert","Amber","Willie","Doris","Alan","Marilyn","Eugene","Danielle",
  "Russell","Beverly","Vincent","Isabella","Philip","Theresa","Bobby","Diana",
  "Johnny","Natalie","Bradley","Brittany","Roy","Charlotte","Elijah","Marie",
  "Randy","Kayla","Wayne","Alexis","Howard","Lori",
];

const LAST_NAMES = [
  "Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis",
  "Rodriguez","Martinez","Hernandez","Lopez","Gonzalez","Wilson","Anderson",
  "Thomas","Taylor","Moore","Jackson","Martin","Lee","Perez","Thompson",
  "White","Harris","Sanchez","Clark","Ramirez","Lewis","Robinson","Walker",
  "Young","Allen","King","Wright","Scott","Torres","Nguyen","Hill",
  "Flores","Green","Adams","Nelson","Baker","Hall","Rivera","Campbell",
  "Mitchell","Carter","Roberts","Gomez","Phillips","Evans","Turner","Diaz",
  "Parker","Cruz","Edwards","Collins","Reyes","Stewart","Morris","Morales",
  "Murphy","Cook","Rogers","Gutierrez","Ortiz","Morgan","Cooper","Peterson",
  "Bailey","Reed","Kelly","Howard","Ramos","Kim","Cox","Ward",
  "Richardson","Watson","Brooks","Chavez","Wood","James","Bennett","Gray",
  "Mendoza","Ruiz","Hughes","Price","Alvarez","Castillo","Sanders","Patel",
  "Myers","Long","Ross","Foster","Jimenez","Powell","Jenkins","Perry",
  "Russell","Sullivan","Bell","Coleman","Butler","Henderson","Barnes","Gonzales",
  "Fisher","Vasquez","Simmons","Patterson","Jordan","Reynolds","Hamilton","Graham",
];

const COUNTRIES = [
  "USA","Canada","UK","Germany","France","Australia","Japan","Brazil",
  "India","Mexico","Spain","Italy","Netherlands","Sweden","Switzerland",
  "Turkey","Egypt","Nigeria","Kenya","South Africa","China","South Korea",
  "Thailand","Vietnam","Indonesia","Argentina","Colombia","Chile","Peru","Morocco",
];

function randomPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function seed() {
  const MONGO_URI = process.env.MONGO_URI;
  if (!MONGO_URI) {
    console.error("MONGO_URI not found in .env");
    process.exit(1);
  }

  console.log("Connecting to MongoDB...");
  await mongoose.connect(MONGO_URI);
  console.log("Connected.");

  const countBefore = await User.countDocuments();
  console.log(`Users before seed: ${countBefore}`);

  const passwordHash = await bcrypt.hash("test1234", 10);
  const users = [];
  const usedEmails = new Set();

  for (let i = 0; i < 2000; i++) {
    const first = randomPick(FIRST_NAMES);
    const last = randomPick(LAST_NAMES);
    const num = randomInt(1, 9999);
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${num}@testmail.com`;

    if (usedEmails.has(email)) {
      i--;
      continue;
    }
    usedEmails.add(email);

    users.push({
      name: `${first} ${last}`,
      email,
      password: passwordHash,
      role: "user",
    });
  }

  console.log(`Inserting ${users.length} users...`);

  const batchSize = 500;
  for (let i = 0; i < users.length; i += batchSize) {
    const batch = users.slice(i, i + batchSize);
    await User.insertMany(batch, { ordered: false });
    console.log(`  Inserted ${Math.min(i + batchSize, users.length)} / ${users.length}`);
  }

  const countAfter = await User.countDocuments();
  console.log(`Users after seed: ${countAfter}`);
  console.log("Done!");

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
