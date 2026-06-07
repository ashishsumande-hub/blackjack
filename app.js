import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const ROOT = process.cwd();
const FILES = {
  bet: path.join(ROOT, "bet-curl.txt"),
  next: path.join(ROOT, "next.txt"),
  track: path.join(ROOT, "track.txt"),
};

const SUITS = ["S", "H", "D", "C"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

function readMaybe(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function parseCurl(curlText) {
  const url = curlText.match(/curl\s+'([^']+)'/)?.[1] ?? null;
  const headers = {};
  for (const match of curlText.matchAll(/-H\s+'([^:']+):\s*([^']*)'/g)) {
    headers[match[1].toLowerCase()] = match[2];
  }

  const rawData = curlText.match(/--data-raw\s+'([\s\S]*)'\s*$/)?.[1] ?? null;
  let data = rawData;
  let json = null;

  if (rawData?.trim().startsWith("{")) {
    try {
      json = JSON.parse(rawData);
    } catch {
      json = null;
    }
  }

  if (rawData?.startsWith("data=")) {
    const decoded = decodeURIComponent(rawData.slice("data=".length).replace(/\+/g, " "));
    try {
      json = JSON.parse(decoded);
      data = decoded;
    } catch {
      data = decoded;
    }
  }

  return { url, headers, data, json };
}

function redact(value) {
  if (!value || value.length < 10) return value;
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function printRequestSummary(name, parsed) {
  console.log(`\n${name}`);
  console.log("-".repeat(name.length));
  console.log(`URL: ${parsed.url ?? "not found"}`);

  const endpoint = parsed.url?.includes("/blackjack/bet")
    ? "Starts a blackjack round and places the wager."
    : parsed.url?.includes("/blackjack/next")
      ? "Sends the next player action for an existing round."
      : parsed.url?.includes("mixpanel.com/track")
        ? "Analytics/event tracking, not required for game logic."
        : "Unknown captured request.";
  console.log(`Meaning: ${endpoint}`);

  if (parsed.headers["x-access-token"]) {
    console.log(`x-access-token: ${redact(parsed.headers["x-access-token"])} (secret)`);
  }
  if (parsed.headers["x-lockdown-token"]) {
    console.log(`x-lockdown-token: ${redact(parsed.headers["x-lockdown-token"])} (secret)`);
  }

  if (parsed.json) {
    console.log("Payload:");
    console.log(JSON.stringify(redactObject(parsed.json), null, 2));
  } else if (parsed.data) {
    console.log(`Payload: ${parsed.data.slice(0, 300)}${parsed.data.length > 300 ? "..." : ""}`);
  }
}

function redactObject(value) {
  if (Array.isArray(value)) return value.map(redactObject);
  if (!value || typeof value !== "object") return value;

  const result = {};
  for (const [key, inner] of Object.entries(value)) {
    if (/token|access|authorization|device_id|distinct_id|userId|user_id|initial_referrer/i.test(key)) {
      result[key] = typeof inner === "string" ? redact(inner) : "[redacted]";
    } else if (typeof inner === "object") {
      result[key] = redactObject(inner);
    } else {
      result[key] = inner;
    }
  }
  return result;
}

function explainCapturedFiles() {
  printRequestSummary("bet-curl.txt", parseCurl(readMaybe(FILES.bet)));
  printRequestSummary("next.txt", parseCurl(readMaybe(FILES.next)));
  printRequestSummary("track.txt", parseCurl(readMaybe(FILES.track)));

  console.log("\nPlain-English flow");
  console.log("1. bet-curl.txt sends { identifier, amount, currency } to create the blackjack round.");
  console.log("2. next.txt sends { action: \"hit\", identifier } to draw another card in that round.");
  console.log("3. track.txt sends Mixpanel events like bet_submit. It is analytics, not the bet itself.");
  console.log("4. If your hand total goes over 21 after hit, that is a bust and the round is lost.");
}

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }

  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

function cardValue(rank) {
  if (rank === "A") return 11;
  if (["K", "Q", "J"].includes(rank)) return 10;
  return Number(rank);
}

function handValue(hand) {
  let total = hand.reduce((sum, card) => sum + cardValue(card.rank), 0);
  let aces = hand.filter((card) => card.rank === "A").length;

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  const soft = hand.some((card) => card.rank === "A") && total <= 21 && hand.reduce((sum, card) => sum + cardValue(card.rank), 0) === total;
  return { total, soft, bust: total > 21, blackjack: hand.length === 2 && total === 21 };
}

function showCard(card) {
  return `${card.rank}${card.suit}`;
}

function showHand(label, hand, hideFirst = false) {
  const cards = hideFirst ? ["??", ...hand.slice(1).map(showCard)] : hand.map(showCard);
  const value = hideFirst ? "?" : handValue(hand).total;
  console.log(`${label}: ${cards.join(" ")} (${value})`);
}

function advice(playerHand, dealerUpCard) {
  const player = handValue(playerHand);
  const dealer = cardValue(dealerUpCard.rank) === 11 ? 11 : cardValue(dealerUpCard.rank);

  if (player.total >= 17) return "stand";
  if (player.total <= 11) return "hit";
  if (player.total === 12) return dealer >= 4 && dealer <= 6 ? "stand" : "hit";
  if (player.total >= 13 && player.total <= 16) return dealer >= 2 && dealer <= 6 ? "stand" : "hit";
  return "hit";
}

function availableActions(playerHand, dealerUpCard, isFirstDecision = true) {
  const value = handValue(playerHand);
  if (value.bust || value.total === 21) return ["stand"];

  const actions = ["hit", "stand"];
  if (isFirstDecision) actions.push("double");
  if (isFirstDecision && playerHand.length === 2 && cardValue(playerHand[0].rank) === cardValue(playerHand[1].rank)) {
    actions.push("split");
  }
  if (isFirstDecision && dealerUpCard.rank === "A") {
    actions.push("insurance");
  }
  return actions;
}

function exploreLocalOptions(rounds = 30) {
  const seen = new Map();

  console.log(`\nExploring ${rounds} local blackjack starting states`);
  console.log("This is local only. It does not call Stake.");

  for (let round = 1; round <= rounds; round += 1) {
    const deck = createDeck();
    const player = [deck.pop(), deck.pop()];
    const dealer = [deck.pop(), deck.pop()];
    const value = handValue(player);
    const actions = availableActions(player, dealer[1], true);
    const key = actions.join(", ");

    if (!seen.has(key)) {
      seen.set(key, {
        count: 0,
        examples: [],
      });
    }

    const bucket = seen.get(key);
    bucket.count += 1;
    if (bucket.examples.length < 3) {
      bucket.examples.push({
        player: player.map(showCard).join(" "),
        total: value.total,
        dealer: showCard(dealer[1]),
        suggestion: advice(player, dealer[1]),
      });
    }

    console.log(
      `${String(round).padStart(2, "0")}. You ${player.map(showCard).join(" ")} (${value.total}) vs dealer ${showCard(dealer[1])}: ${actions.join(", ")}`
    );
  }

  console.log("\nAction groups seen");
  for (const [actions, info] of seen.entries()) {
    console.log(`\n${actions} - ${info.count} time(s)`);
    for (const example of info.examples) {
      console.log(`  You ${example.player} (${example.total}) vs ${example.dealer}; suggestion ${example.suggestion}`);
    }
  }

  console.log("\nTypical meaning");
  console.log("hit: draw one card.");
  console.log("stand: stop taking cards.");
  console.log("double: double the wager and take one final card, usually only on first decision.");
  console.log("split: if first two cards have same value, separate them into two hands.");
  console.log("insurance: side bet sometimes offered when dealer shows an Ace.");
}

async function playLocalBlackjack(rl) {
  let balance = 1000;

  console.log("\nLocal blackjack trainer");
  console.log("Rules: hit draws a card, stand ends your turn, over 21 is bust. Dealer hits until 17.");

  while (balance > 0) {
    const wagerAnswer = await rl.question(`\nBalance ${balance}. Bet amount, or q to quit: `);
    if (wagerAnswer.trim().toLowerCase() === "q") break;

    const wager = Number(wagerAnswer);
    if (!Number.isFinite(wager) || wager <= 0 || wager > balance) {
      console.log("Enter a valid bet within your local balance.");
      continue;
    }

    const deck = createDeck();
    const player = [deck.pop(), deck.pop()];
    const dealer = [deck.pop(), deck.pop()];

    console.log("\nNew round");
    showHand("Dealer", dealer, true);
    showHand("You", player);

    if (handValue(player).blackjack) {
      showHand("Dealer", dealer);
      if (handValue(dealer).blackjack) {
        console.log("Push. Both have blackjack.");
      } else {
        const win = Math.floor(wager * 1.5);
        balance += win;
        console.log(`Blackjack. You win ${win}.`);
      }
      continue;
    }

    let playerDone = false;
    while (!playerDone) {
      const current = handValue(player);
      if (current.bust) {
        console.log("Bust. You went over 21.");
        balance -= wager;
        playerDone = true;
        break;
      }

      const suggested = advice(player, dealer[1]);
      const actions = availableActions(player, dealer[1], player.length === 2);
      const action = (await rl.question(`Action [h]it/[s]tand? available: ${actions.join(", ")}; suggestion: ${suggested}: `)).trim().toLowerCase();

      if (["h", "hit"].includes(action)) {
        player.push(deck.pop());
        showHand("You", player);
      } else if (["s", "stand"].includes(action)) {
        playerDone = true;
      } else {
        console.log("Type h for hit or s for stand.");
      }
    }

    if (handValue(player).bust) continue;

    showHand("Dealer", dealer);
    while (handValue(dealer).total < 17) {
      dealer.push(deck.pop());
      showHand("Dealer hits", dealer);
    }

    const p = handValue(player).total;
    const d = handValue(dealer).total;

    if (d > 21 || p > d) {
      balance += wager;
      console.log(`You win ${wager}.`);
    } else if (p < d) {
      balance -= wager;
      console.log(`You lose ${wager}.`);
    } else {
      console.log("Push. Bet returned.");
    }
  }

  console.log(`\nFinal local balance: ${balance}`);
}

async function main() {
  const rl = readline.createInterface({ input, output });

  console.log("Stake blackjack terminal helper");
  console.log("This app does not send real-money bets. It safely explains captured requests and runs local practice rounds.");

  while (true) {
    console.log("\nChoose:");
    console.log("1. Inspect bet-curl.txt, next.txt, and track.txt");
    console.log("2. Play local blackjack trainer");
    console.log("3. Explore 30 local starting states and available actions");
    console.log("4. Quit");

    const choice = (await rl.question("> ")).trim();
    if (choice === "1") explainCapturedFiles();
    else if (choice === "2") await playLocalBlackjack(rl);
    else if (choice === "3") exploreLocalOptions(30);
    else if (choice === "4" || choice.toLowerCase() === "q") break;
    else console.log("Choose 1, 2, 3, or 4.");
  }

  rl.close();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
