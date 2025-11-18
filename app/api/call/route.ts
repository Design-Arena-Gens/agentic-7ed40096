import { NextRequest, NextResponse } from 'next/server';
import twilio from 'twilio';

type CallPayload = {
  to?: string;
  script?: string;
  agentName?: string;
  voice?: string;
};

const VOICE_FALLBACK = 'alice';

function escapeForXml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeVoice(value?: string) {
  if (!value) {
    return VOICE_FALLBACK;
  }
  if (['alice', 'man', 'woman'].includes(value)) {
    return value;
  }
  return VOICE_FALLBACK;
}

function buildTwiml(script: string, agentName?: string, voice?: string) {
  const readableVoice = sanitizeVoice(voice);
  const attribution = agentName?.trim().length
    ? `This call was placed by ${agentName.trim()} using the calling agent workflow.`
    : 'This call was placed using the calling agent workflow.';

  const message =
    script.trim().length > 0
      ? script.trim()
      : 'Hello from your automated calling agent. No script content was provided.';

  const escaped = escapeForXml(message);
  const closing = escapeForXml(attribution);

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${readableVoice}" language="en-US">${escaped}</Say>
  <Pause length="1"/>
  <Say voice="${readableVoice}" language="en-US">${closing}</Say>
</Response>`;
}

export async function POST(request: NextRequest) {
  let payload: CallPayload;
  try {
    payload = (await request.json()) as CallPayload;
  } catch (error) {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400 }
    );
  }

  const to = payload.to?.trim();
  const script = payload.script?.trim();

  if (!to) {
    return NextResponse.json(
      { error: 'Missing required field: to' },
      { status: 400 }
    );
  }

  if (!script) {
    return NextResponse.json(
      { error: 'Missing required field: script' },
      { status: 400 }
    );
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const callerId = process.env.TWILIO_CALLER_ID;

  if (!accountSid || !authToken || !callerId) {
    return NextResponse.json(
      {
        error:
          'Twilio credentials are not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_CALLER_ID environment variables.'
      },
      { status: 500 }
    );
  }

  const client = twilio(accountSid, authToken);

  const twiml = buildTwiml(script, payload.agentName, payload.voice);

  try {
    const params: Record<string, unknown> = {
      to,
      from: callerId,
      twiml,
      machineDetection: 'Enable'
    };

    const statusWebhook = process.env.TWILIO_STATUS_WEBHOOK;
    if (statusWebhook) {
      params.statusCallback = statusWebhook;
      params.statusCallbackMethod = 'POST';
      params.statusCallbackEvent = ['initiated', 'ringing', 'answered', 'completed'];
    }

    const call = await client.calls.create(params as any);

    return NextResponse.json(
      {
        sid: call.sid,
        status: call.status,
        queuedAt: new Date().toISOString()
      },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
