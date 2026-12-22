import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';

const ROOT = process.cwd();
const PLAIN_FILE = path.join(ROOT, 'SKILL.md');
const LOCKED_FILE = path.join(ROOT, 'SKILL.md.locked');

// Hardened scrypt parameters (~64 MB RAM per derivation) + AES-256-GCM authenticated encryption
const SCRYPT_PARAMS = { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const KEY_LEN = 32;
const SALT_LEN = 32;
const IV_LEN = 12;

function deriveKey(password, salt, params = SCRYPT_PARAMS) {
  const safeParams = {
    N: params.N || SCRYPT_PARAMS.N,
    r: params.r || SCRYPT_PARAMS.r,
    p: params.p || SCRYPT_PARAMS.p,
    maxmem: Math.max(params.maxmem || 0, 128 * 1024 * 1024),
  };
  return crypto.scryptSync(password, salt, KEY_LEN, safeParams);
}

function encryptBuffer(plaintext, password) {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveKey(password, salt, SCRYPT_PARAMS);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify(
    {
      format: 'bkm-skill-lock-v2',
      kdf: 'scrypt',
      scrypt: { N: SCRYPT_PARAMS.N, r: SCRYPT_PARAMS.r, p: SCRYPT_PARAMS.p },
      cipher: 'aes-256-gcm',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    },
    null,
    2
  ) + '\n';
}

function decryptPayload(rawJson, password) {
  const payload = JSON.parse(rawJson);
  if (
    (payload?.format !== 'bkm-skill-lock-v1' && payload?.format !== 'bkm-skill-lock-v2') ||
    payload?.cipher !== 'aes-256-gcm'
  ) {
    throw new Error('Unsupported or corrupted SKILL.md.locked format.');
  }
  const salt = Buffer.from(payload.salt, 'base64');
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');
  const params = payload.scrypt || SCRYPT_PARAMS;
  const key = deriveKey(password, salt, params);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function readPasswordFromPrompt(label) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: Boolean(process.stdin.isTTY),
    });
    if (process.stdin.isTTY) {
      const origWrite = rl._writeToOutput;
      rl._writeToOutput = function (str) {
        if (str.includes(label)) {
          origWrite.call(rl, str);
        }
      };
    }
    rl.question(label, (answer) => {
      rl.close();
      if (process.stdin.isTTY) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function getPassword(promptLabel) {
  if (process.env.SKILL_PASSWORD) {
    return process.env.SKILL_PASSWORD;
  }
  const input = await readPasswordFromPrompt(promptLabel);
  if (!input) {
    throw new Error('Password is required (pass SKILL_PASSWORD env var or enter interactively).');
  }
  return input;
}

async function main() {
  const cmd = (process.argv[2] || '').toLowerCase();
  const customSource = process.argv[3] ? path.resolve(ROOT, process.argv[3]) : PLAIN_FILE;

  if (cmd === 'lock') {
    if (!fs.existsSync(customSource)) {
      throw new Error(`Source file not found: ${customSource}`);
    }
    const password = await getPassword('Enter password to lock SKILL.md: ');
    const plaintext = fs.readFileSync(customSource);
    const lockedContent = encryptBuffer(plaintext, password);
    const check = decryptPayload(lockedContent, password);
    if (!check.equals(plaintext)) {
      throw new Error('Round-trip encryption verification failed; source kept intact.');
    }
    fs.writeFileSync(LOCKED_FILE, lockedContent, { mode: 0o644 });
    fs.unlinkSync(customSource);
    console.log('Locked -> SKILL.md.locked (AES-256-GCM + scrypt N=65536). Plaintext removed.');
    return;
  }

  if (cmd === 'unlock') {
    if (!fs.existsSync(LOCKED_FILE)) {
      throw new Error('SKILL.md.locked not found in project root.');
    }
    const password = await getPassword('Enter password to unlock SKILL.md.locked: ');
    const raw = fs.readFileSync(LOCKED_FILE, 'utf8');
    let plaintext;
    try {
      plaintext = decryptPayload(raw, password);
    } catch {
      throw new Error('Incorrect password or corrupted SKILL.md.locked file.');
    }
    fs.writeFileSync(PLAIN_FILE, plaintext, { mode: 0o600 });
    console.log('Unlocked SKILL.md.locked -> SKILL.md.');
    return;
  }

  if (cmd === 'verify') {
    if (!fs.existsSync(LOCKED_FILE)) {
      throw new Error('SKILL.md.locked not found in project root.');
    }
    const password = await getPassword('Enter password to verify SKILL.md.locked: ');
    const raw = fs.readFileSync(LOCKED_FILE, 'utf8');
    try {
      const plaintext = decryptPayload(raw, password);
      console.log(`Password verified OK (${plaintext.length} bytes encrypted).`);
    } catch {
      throw new Error('Incorrect password or corrupted SKILL.md.locked file.');
    }
    return;
  }

  console.error('Usage: node scripts/skill-lock.mjs <lock [sourcePath]|unlock|verify>');
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
