// Configuration file. Put private tokens in environment variables or config.local.js.
let localConfig = {};

try {
  localConfig = require('./config.local');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') {
    throw error;
  }
}

const currency = process.env.STAKE_CURRENCY || localConfig.currency || 'inr';
const accessToken = process.env.STAKE_ACCESS_TOKEN || localConfig.accessToken || '';
const lockdownToken = process.env.STAKE_LOCKDOWN_TOKEN || localConfig.lockdownToken || '';
const cookies = process.env.STAKE_COOKIES || localConfig.cookies || '';

const headers = {
  accept: '*/*',
  'accept-language': 'en-US,en;q=0.9',
  'content-type': 'application/json',
  origin: 'https://stake.ac',
  referer: 'https://stake.ac/casino/games/blackjack',
  'user-agent': process.env.STAKE_USER_AGENT ||
    localConfig.userAgent ||
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
};

if (accessToken) headers['x-access-token'] = accessToken;
if (lockdownToken) headers['x-lockdown-token'] = lockdownToken;

module.exports = {
  API_BASE: process.env.STAKE_API_BASE ||
    localConfig.API_BASE ||
    'https://stake.ac/_api/casino/blackjack',

  headers,
  cookies,

  currency,
  demoAmount: Number(process.env.STAKE_DEMO_AMOUNT ?? localConfig.demoAmount ?? 0),
  realAmount: Number(process.env.STAKE_REAL_AMOUNT ?? localConfig.realAmount ?? 10),

  hasAuth() {
    return Boolean(headers['x-access-token'] && headers['x-lockdown-token']);
  }
};
