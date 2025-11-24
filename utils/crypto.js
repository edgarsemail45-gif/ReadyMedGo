import crypto from 'crypto';

const IV_LENGTH = 16;

export function encrypt(text) {
  if (!text || typeof text !== 'string' || text === '' || text === null || text === undefined) {
    console.log('encrypt() called with invalid input:', { text, type: typeof text });
    throw new Error('Cannot encrypt undefined or null value');
  }
  
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex'); // 🔹 FIXED
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  } catch (error) {
    console.error('encrypt() error:', error.message, 'for input:', text);
    throw error;
  }
}

export function decrypt(text) {
  if (!text || typeof text !== 'string' || text === '' || text === null || text === undefined) {
    console.log('decrypt() called with invalid input:', { text, type: typeof text });
    return '';
  }
  
  try {
    // Check if encryption key exists
    if (!process.env.ENCRYPTION_KEY) {
      console.error('decrypt() error: ENCRYPTION_KEY environment variable is not set');
      return '';
    }
    
    const [ivHex, encrypted] = text.split(':');
    if (!ivHex || !encrypted) {
      console.log('decrypt() called with malformed encrypted text:', text);
      return '';
    }
    
    console.log('decrypt() processing:', { 
      ivHex: ivHex.substring(0, 10) + '...', 
      encrypted: encrypted.substring(0, 10) + '...',
      keyExists: !!process.env.ENCRYPTION_KEY,
      keyLength: process.env.ENCRYPTION_KEY?.length
    });
    
    const iv = Buffer.from(ivHex, 'hex');
    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('decrypt() error:', error.message, 'for input:', text);
    return '';
  }
}
