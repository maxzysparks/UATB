const nacl = require('tweetnacl');
const { encodeBase64, decodeUTF8 } = require('tweetnacl-util');

/**
 * Signer service for attestation
 * Supports local Ed25519 signing (for MVP) and AWS KMS (for production)
 */

class Signer {
  constructor() {
    this.keyPair = null;
    this.kmsClient = null;
    this.mode = process.env.SIGNER_MODE || 'local'; // 'local' or 'kms'
  }

  /**
   * Initialize the signer
   */
  async init() {
    if (this.mode === 'local') {
      await this.initLocalSigner();
    } else if (this.mode === 'kms') {
      await this.initKMSSigner();
    } else {
      throw new Error(`Unknown signer mode: ${this.mode}`);
    }
  }

  /**
   * Initialize local Ed25519 signer (for development/MVP)
   */
  async initLocalSigner() {
    // In production, load from secure storage
    // For MVP, generate a new keypair (or load from env)
    const seed = process.env.SIGNING_KEY_SEED;
    
    if (seed) {
      // Decode seed from base64 and generate keypair
      const seedBytes = Buffer.from(seed, 'base64');
      this.keyPair = nacl.sign.keyPair.fromSeed(seedBytes);
    } else {
      // Generate new keypair for development
      this.keyPair = nacl.sign.keyPair();
      console.warn('⚠️  Generated new signing keypair. Set SIGNING_KEY_SEED in production.');
      console.log('Public key (base64):', encodeBase64(this.keyPair.publicKey));
    }
    
    console.log('✅ Local signer initialized (Ed25519)');
  }

  /**
   * Initialize AWS KMS signer (for production)
   */
  async initKMSSigner() {
    const { KMSClient } = require('@aws-sdk/client-kms');
    
    const region = process.env.AWS_REGION;
    const keyId = process.env.AWS_KMS_KEY_ID;
    
    if (!region || !keyId) {
      throw new Error('AWS_REGION and AWS_KMS_KEY_ID required for KMS mode');
    }
    
    this.kmsClient = new KMSClient({ region });
    this.kmsKeyId = keyId;
    
    console.log('✅ KMS signer initialized');
  }

  /**
   * Sign a payload
   * @param {Object} payload - The payload to sign
   * @returns {Object} - { payload: base64, signature: base64 }
   */
  async sign(payload) {
    const payloadJson = JSON.stringify(payload);
    
    if (this.mode === 'local') {
      return this.signLocal(payloadJson);
    } else if (this.mode === 'kms') {
      return this.signKMS(payloadJson);
    }
  }

  /**
   * Sign with local Ed25519 key
   */
  signLocal(payloadJson) {
    const payloadBytes = decodeUTF8(payloadJson);
    const signature = nacl.sign.detached(payloadBytes, this.keyPair.secretKey);
    
    return {
      payload: encodeBase64(payloadBytes),
      signature: encodeBase64(signature)
    };
  }

  /**
   * Sign with AWS KMS
   */
  async signKMS(payloadJson) {
    const { SignCommand } = require('@aws-sdk/client-kms');
    
    const payloadBytes = Buffer.from(payloadJson, 'utf8');
    
    const command = new SignCommand({
      KeyId: this.kmsKeyId,
      Message: payloadBytes,
      MessageType: 'RAW',
      SigningAlgorithm: 'ECDSA_SHA_256' // or RSASSA_PSS_SHA_256
    });
    
    const response = await this.kmsClient.send(command);
    
    return {
      payload: payloadBytes.toString('base64'),
      signature: Buffer.from(response.Signature).toString('base64')
    };
  }

  /**
   * Get public key (for local mode)
   */
  getPublicKey() {
    if (this.mode === 'local' && this.keyPair) {
      return encodeBase64(this.keyPair.publicKey);
    }
    return null;
  }

  /**
   * Verify a signature (for testing)
   */
  verify(payloadBase64, signatureBase64) {
    if (this.mode !== 'local') {
      throw new Error('Verification only supported in local mode');
    }
    
    const payload = Buffer.from(payloadBase64, 'base64');
    const signature = Buffer.from(signatureBase64, 'base64');
    
    return nacl.sign.detached.verify(payload, signature, this.keyPair.publicKey);
  }
}

// Singleton instance
const signer = new Signer();

module.exports = signer;
