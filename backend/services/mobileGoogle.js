const { OAuth2Client } = require('google-auth-library');

// Confidential browser clients with distinct Android and iOS configurations.
// The browser redirects to the HTTPS backend. No Google code goes to the app.
function googleProvider(audience, clientSecret, redirectUri) {
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(audience) || !clientSecret ||
      !/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?\/api\/mobile\/v1\/auth\/callback$/.test(redirectUri)) return;
  const client = new OAuth2Client({ clientId: audience, clientSecret, redirectUri });
  return {
    audience,
    async begin(state, nonce) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const url = new URL(client.generateAuthUrl({
        scope: ['openid', 'email'], state, code_challenge_method: 'S256',
        code_challenge: codeChallenge, prompt: 'select_account',
      }));
      url.searchParams.set('nonce', nonce);
      return { url: url.toString(), verifier: codeVerifier };
    },
    async verify(code, codeVerifier) {
      const { tokens } = await client.getToken({ code, codeVerifier });
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience });
      return ticket.getPayload();
    },
  };
}
module.exports = googleProvider;
