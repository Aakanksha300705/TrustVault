import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: process.env.PORT || 5001,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGO_URI || 'mongodb+srv://jui_admin:jui_admin123@cluster0.rvqput0.mongodb.net/datashield?retryWrites=true&w=majority&appName=Cluster0',
  accessSecret: process.env.JWT_ACCESS_SECRET || 'datashield_access_secret_123',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'datashield_refresh_secret_456',
  accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  refreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  encryptionKey: process.env.ENCRYPTION_KEY || 'datashield_aes256_secret_key_32ch',
  featherlessApiKey: process.env.FEATHERLESS_API_KEY || 'rc_0baa8cbee4bd8a8579c1eb8f5eb94a7c5ad65f96cd84c695182c18b025edecfd',
  integrationApiKeySecret: process.env.INTEGRATION_API_KEY_SECRET || ''
};