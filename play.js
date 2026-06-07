// INTERACTIVE GAME: Play blackjack with real decisions
const readline = require('readline');
const BlackjackClient = require('./blackjack-client');
const Logger = require('./logger');
const config = require('./config');

const logger = new Logger(true);
const client = new BlackjackClient(logger);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function playGame() {
  try {
    logger.section('🎰 BLACKJACK - INTERACTIVE GAME');

    let keepPlaying = true;
    while (keepPlaying) {
      keepPlaying = await playSingleRound();

      if (keepPlaying) {
        const playAgain = await askQuestion('Play again? (y/n): ');
        keepPlaying = playAgain.trim().toLowerCase() === 'y';
      }
    }

    logger.saveLog('play_log.txt');
  } catch (error) {
    logger.error('Game error:', error.message);
  } finally {
    rl.close();
  }
}

async function playSingleRound() {
  const betAmount = await askQuestion('Enter bet amount (0 for demo, or enter amount): ');
  const amount = Number(betAmount);

  if (!Number.isFinite(amount) || amount < 0) {
    logger.error('Invalid amount');
    return false;
  }

  logger.info(`Starting game with ${amount} ${config.currency.toUpperCase()}`);

  const betResponse = await client.placeBet(amount);

  if (!betResponse.data) {
    logger.error('Failed to start game');
    return false;
  }

  const gameId = betResponse.data.identifier;
  let gameState = betResponse.data;
  let gameActive = gameState.gameActive !== false && !gameState.result;

  displayGameState(gameState);

  while (gameActive) {
    const actions = getAvailableActions(gameState);

    if (actions.length === 0) {
      logger.info('No actions available; waiting for final game result.');
      break;
    }

    logger.info(`Available actions: ${actions.map(action => action.label).join(', ')}`);

    const input = (await askQuestion('Choose action (h/s/d/sp) or q to quit: ')).trim().toLowerCase();

    if (input === 'q') {
      logger.info('Game quit by player');
      return false;
    }

    const selected = actions.find(action => action.shortcut === input);
    if (!selected) {
      logger.error('Invalid or unavailable action');
      continue;
    }

    try {
      const response = await client.nextAction(selected.name, gameId);

      if (!response.data) {
        logger.error('No game data returned from action');
        return true;
      }

      gameState = response.data;
      displayGameState(gameState);

      if (gameState.result || gameState.gameActive === false) {
        logger.section('🎯 GAME RESULT');
        logger.success(`Result: ${(gameState.result || 'complete').toUpperCase()}`);
        logger.info(`Payout: ${gameState.payout || 0} ${config.currency.toUpperCase()}`);
        gameActive = false;
      }
    } catch (error) {
      logger.error('Action failed');
      return true;
    }
  }

  return true;
}

function getAvailableActions(state) {
  const actions = [];

  if (state.canHit !== false) actions.push({ name: 'hit', shortcut: 'h', label: 'hit (h)' });
  if (state.canStand !== false) actions.push({ name: 'stand', shortcut: 's', label: 'stand (s)' });
  if (state.canDouble !== false) actions.push({ name: 'double', shortcut: 'd', label: 'double (d)' });
  if (state.canSplit !== false) actions.push({ name: 'split', shortcut: 'sp', label: 'split (sp)' });

  return actions;
}

function displayGameState(state) {
  console.log('\n' + '═'.repeat(60));
  console.log('DEALER HAND:');
  console.log(`  Cards: ${state.dealerCards.join(', ')}`);
  console.log(`  Total: ${state.dealerTotal}`);
  console.log();
  console.log('YOUR HAND:');
  console.log(`  Cards: ${state.playerCards.join(', ')}`);
  console.log(`  Total: ${state.playerTotal}`);
  console.log('═'.repeat(60) + '\n');
}

function askQuestion(question) {
  return new Promise(resolve => {
    rl.question(question, answer => {
      resolve(answer);
    });
  });
}

playGame().catch(error => {
  logger.error('Fatal error:', error.message);
  rl.close();
  process.exit(1);
});
