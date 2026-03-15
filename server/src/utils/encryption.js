import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const SECRET_KEY = process.env.ENCRYPTION_KEY || 'datashield_aes256_secret_key_32ch';

const getKey = () => {
  const key = SECRET_KEY.slice(0, 32).padEnd(32, '_');
  return Buffer.from(key, 'utf8');
};

export const encrypt = (text) => {
  try {
    if (!text) return null;
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
    let encrypted = cipher.update(String(text), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
  } catch (error) {
    console.error('Encryption error:', error);
    return null;
  }
};

export const decrypt = (encryptedText) => {
  try {
    if (!encryptedText) return null;
    if (!String(encryptedText).includes(':')) {
      return encryptedText;
    }
    const [ivHex, encrypted] = String(encryptedText).split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    return null;
  }
};

export const isEncrypted = (value) => {
  if (!value) return false;
  const text = String(value);
  return text.includes(':') && text.split(':')[0].length === 32;
};

export const maskAadhaar = (decrypted) => {
  if (!decrypted) return '—';
  const digits = String(decrypted).replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX-XXXX-XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
};

export const maskPan = (decrypted) => {
  if (!decrypted) return '—';
  const text = String(decrypted).trim();
  if (text.length < 4) return 'XXXXXXXXXX';
  return `${text.slice(0, 3)}XXXXX${text.slice(-2)}`;
};

export const maskBankAccount = (decrypted) => {
  if (!decrypted) return '—';
  const digits = String(decrypted).replace(/\D/g, '');
  if (digits.length < 4) return 'XXXXXXXXXXXX';
  return `${'X'.repeat(digits.length - 4)}${digits.slice(-4)}`;
};
