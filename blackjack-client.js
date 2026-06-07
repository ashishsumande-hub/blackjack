// Core blackjack API client
const axios = require('axios');
const config = require('./config');

class BlackjackClient {
  constructor(logger) {
    this.logger = logger;
    
    // Add cookies to headers
    const headers = { ...config.headers };
    if (config.cookies) {
      headers['Cookie'] = config.cookies;
    }
    
    this.client = axios.create({
      baseURL: config.API_BASE,
      headers: headers,
      timeout: 10000
    });
  }

  validateAuth() {
    if (!config.hasAuth()) {
      throw new Error(
        'Missing authentication. Set STAKE_ACCESS_TOKEN and STAKE_LOCKDOWN_TOKEN, or create config.local.js.'
      );
    }
  }

  // Place a bet and start a new game
  async placeBet(amount = 0) {
    try {
      this.validateAuth();
      this.logger.log('📢 PLACING BET', `Amount: ${amount} ${config.currency.toUpperCase()}`);
      const identifier = this.generateIdentifier();
      
      const response = await this.client.post('/bet', {
        identifier,
        amount: amount,
        currency: config.currency
      });

      this.logger.log('✓ BET RESPONSE', response.data);
      return this.normalizeResponse(response.data, identifier);
    } catch (error) {
      this.logger.error('Bet Failed', this.formatError(error));
      throw error;
    }
  }

  // Perform game action (hit, stand, double, split)
  async nextAction(action, gameIdentifier) {
    try {
      this.validateAuth();
      this.logger.log(`🎮 GAME ACTION: ${action.toUpperCase()}`, `Game ID: ${gameIdentifier}`);
      
      const response = await this.client.post('/next', {
        action: action,
        identifier: gameIdentifier
      });

      this.logger.log('✓ ACTION RESPONSE', response.data);
      return this.normalizeResponse(response.data, gameIdentifier);
    } catch (error) {
      this.logger.error('Action Failed', this.formatError(error));
      throw error;
    }
  }

  normalizeResponse(payload, identifier) {
    const bet = payload?.blackjackBet || payload?.blackjackNext || payload?.data?.blackjackBet || payload?.data?.blackjackNext;

    if (!bet) {
      return payload;
    }

    const playerHand = bet.state?.player?.[0] || {};
    const dealerHand = bet.state?.dealer?.[0] || {};
    const playerCards = this.formatCards(playerHand.cards);
    const dealerCards = this.formatCards(dealerHand.cards);
    const firstRank = playerHand.cards?.[0]?.rank;
    const secondRank = playerHand.cards?.[1]?.rank;
    const isActive = bet.active !== false;

    return {
      raw: payload,
      data: {
        identifier,
        betId: bet.id,
        active: bet.active,
        gameActive: isActive,
        playerCards,
        dealerCards,
        playerTotal: playerHand.value || 0,
        dealerTotal: dealerHand.value || 0,
        result: isActive ? null : this.inferResult(bet, playerHand, dealerHand),
        canHit: isActive,
        canStand: isActive,
        canDouble: isActive && playerCards.length === 2,
        canSplit: isActive && playerCards.length === 2 && firstRank === secondRank,
        betAmount: bet.amount || 0,
        payout: bet.payout || 0
      }
    };
  }

  formatCards(cards = []) {
    const suitMap = {
      S: '♠',
      H: '♥',
      D: '♦',
      C: '♣'
    };

    return cards.map(card => `${card.rank}${suitMap[card.suit] || card.suit || ''}`);
  }

  inferResult(bet, playerHand = {}, dealerHand = {}) {
    const playerActions = playerHand.actions || [];
    const dealerActions = dealerHand.actions || [];

    if (playerActions.includes('blackjack')) return 'blackjack';
    if (playerActions.includes('bust') || playerHand.value > 21) return 'bust';
    if (dealerActions.includes('bust') || dealerHand.value > 21) return 'dealer_bust';
    if (playerHand.value > dealerHand.value) return 'win';
    if (playerHand.value < dealerHand.value) return 'loss';
    if (playerHand.value === dealerHand.value) return 'push';
    if (bet.payout > bet.amount) return 'win';
    if (bet.payout === bet.amount) return 'push';
    if (bet.amount > 0 && bet.payout === 0) return 'loss';
    return 'complete';
  }

  formatError(error) {
    const status = error.response?.status;
    const data = error.response?.data;

    if (typeof data === 'string' && data.includes('Just a moment')) {
      return {
        status,
        message: 'Cloudflare challenge page returned instead of API JSON. Refresh your browser session/cookies and try again.',
      };
    }

    if (typeof data === 'string') {
      return {
        status,
        message: error.message,
        data: data.slice(0, 500)
      };
    }

    return {
      status,
      message: error.message,
      data
    };
  }

  generateIdentifier() {
    // Generate random identifier for each game session
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let result = '';
    for (let i = 0; i < 20; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  // Extract game state from response
  parseGameState(response) {
    return this.normalizeResponse(response)?.data || null;
  }
}

module.exports = BlackjackClient;
