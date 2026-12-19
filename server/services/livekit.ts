import { AccessToken } from 'livekit-server-sdk';
import { config } from '../config.ts';

export function isLiveKitConfigured(): boolean {
  return Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret);
}

export async function createLiveKitToken(params: {
  roomName: string;
  participantIdentity: string;
  participantName: string;
  isHost: boolean;
}): Promise<{
  configured: boolean;
  url?: string;
  token?: string;
  requiredEnv?: string[];
}> {
  if (!isLiveKitConfigured()) {
    return {
      configured: false,
      requiredEnv: ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'],
    };
  }

  const at = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
    identity: params.participantIdentity,
    name: params.participantName,
    ttl: '2h',
  });

  at.addGrant({
    room: params.roomName,
    roomJoin: true,
    canPublish: true,
    canPublishData: true,
    canSubscribe: true,
    roomAdmin: params.isHost,
    roomCreate: params.isHost,
  });

  const token = await at.toJwt();
  return {
    configured: true,
    url: config.livekitUrl,
    token,
  };
}
