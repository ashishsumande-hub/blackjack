// Logging utility to show what's happening
const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, 'game_log.txt');

class Logger {
  constructor(verbose = true) {
    this.verbose = verbose;
    this.logBuffer = [];
  }

  log(title, data, depth = 0) {
    const indent = '  '.repeat(depth);
    const timestamp = new Date().toLocaleTimeString();
    
    let message = `${indent}[${timestamp}] ${title}`;
    
    if (this.verbose) {
      console.log(message);
      if (data) {
        console.log(indent + '─'.repeat(50));
        if (typeof data === 'string') {
          console.log(indent + data);
        } else {
          console.log(JSON.stringify(data, null, 2).split('\n').map(line => indent + line).join('\n'));
        }
        console.log(indent + '─'.repeat(50));
      }
    }
    
    this.logBuffer.push(`${message}\n`);
    if (data) {
      this.logBuffer.push(`${indent}─ Data:\n`);
      if (typeof data === 'string') {
        this.logBuffer.push(`${indent}${data}\n`);
      } else {
        this.logBuffer.push(`${indent}${JSON.stringify(data, null, 2)}\n`);
      }
    }
  }

  section(title) {
    const line = '═'.repeat(70);
    console.log(`\n${line}`);
    console.log(`  ${title}`);
    console.log(`${line}\n`);
    
    this.logBuffer.push(`\n${line}\n  ${title}\n${line}\n`);
  }

  success(message) {
    console.log(`✓ ${message}`);
    this.logBuffer.push(`✓ ${message}\n`);
  }

  error(message, data = null) {
    console.log(`✗ ${message}`);
    if (data) {
      console.log(JSON.stringify(data, null, 2));
      this.logBuffer.push(`✗ ${message}\n${JSON.stringify(data, null, 2)}\n`);
    } else {
      this.logBuffer.push(`✗ ${message}\n`);
    }
  }

  saveLog(filename = 'game_log.txt') {
    const filepath = path.join(__dirname, filename);
    fs.writeFileSync(filepath, this.logBuffer.join(''));
    console.log(`\n📝 Log saved to: ${filename}`);
  }

  info(message) {
    console.log(`ℹ️  ${message}`);
    this.logBuffer.push(`ℹ️  ${message}\n`);
  }
}

module.exports = Logger;
