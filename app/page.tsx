'use client';

import { FormEvent, useMemo, useState } from 'react';

type FormState = {
  agentName: string;
  contactName: string;
  phoneNumber: string;
  objective: string;
  keyNotes: string;
  openingLine: string;
  closingLine: string;
  voice: string;
};

type CallRecord = {
  id: string;
  createdAt: string;
  contactName: string;
  phoneNumber: string;
  objective: string;
  script: string;
  status: 'pending' | 'scheduled' | 'error';
  sid?: string;
  error?: string;
};

const defaultForm: FormState = {
  agentName: 'Ava',
  contactName: '',
  phoneNumber: '',
  objective: '',
  keyNotes: '',
  openingLine: 'Hi! This is {{agent}} calling for {{contact}}.',
  closingLine:
    "Thanks again for your time today. We'll send a follow-up summary right after this call.",
  voice: 'alice'
};

const voiceOptions: { id: string; label: string }[] = [
  { id: 'alice', label: 'Alice (US female)' },
  { id: 'man', label: 'Man (US male)' },
  { id: 'woman', label: 'Woman (US female)' }
];

function buildScript(form: FormState) {
  const agent = form.agentName.trim() || 'Your agent';
  const contact = form.contactName.trim() || 'there';
  const greeting = form.openingLine
    .replaceAll('{{agent}}', agent)
    .replaceAll('{{contact}}', contact);
  const closing = form.closingLine
    .replaceAll('{{agent}}', agent)
    .replaceAll('{{contact}}', contact);

  const notes = form.keyNotes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const noteLines = notes.length
    ? notes.map((line, idx) => `${idx + 1}. ${line}`).join(' ')
    : '';

  const body =
    form.objective.trim().length > 0
      ? `${agent} is reaching out to ${contact} because ${form.objective.trim()}.`
      : `${agent} is reaching out to ${contact} for a quick check-in.`;

  const followUp = noteLines.length
    ? `Here are the key points to cover: ${noteLines}`
    : '';

  return [greeting, body, followUp, closing]
    .filter((section) => section.trim().length > 0)
    .join(' ');
}

function formatDateTime(value: string) {
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value));
  } catch (error) {
    return value;
  }
}

export default function HomePage() {
  const [form, setForm] = useState<FormState>(defaultForm);
  const [scriptPreview, setScriptPreview] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDialing, setIsDialing] = useState(false);
  const [calls, setCalls] = useState<CallRecord[]>([]);

  const liveScript = useMemo(() => {
    if (scriptPreview.trim().length > 0) {
      return scriptPreview;
    }
    return buildScript(form);
  }, [form, scriptPreview]);

  const canLaunch = form.phoneNumber.trim().length >= 8 && liveScript.length > 0;

  function handleChange<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleGenerateScript(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsGenerating(true);
    try {
      setScriptPreview(buildScript(form));
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleLaunch() {
    if (!canLaunch || isDialing) {
      return;
    }

    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    const createdAt = new Date().toISOString();
    const requestScript = liveScript;

    const pendingRecord: CallRecord = {
      id,
      createdAt,
      contactName: form.contactName || 'Unspecified Contact',
      phoneNumber: form.phoneNumber,
      objective: form.objective || 'General outreach',
      script: requestScript,
      status: 'pending'
    };

    setCalls((prev) => [pendingRecord, ...prev]);
    setIsDialing(true);
    try {
      const response = await fetch('/api/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: form.phoneNumber,
          script: requestScript,
          agentName: form.agentName,
          voice: form.voice
        })
      });

      if (!response.ok) {
        const { error } = await response.json();
        throw new Error(error || 'Failed to create call');
      }

      const payload = await response.json();

      setCalls((prev) =>
        prev.map((call) =>
          call.id === id
            ? {
                ...call,
                status: 'scheduled',
                sid: payload.sid
              }
            : call
        )
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      setCalls((prev) =>
        prev.map((call) =>
          call.id === id
            ? {
                ...call,
                status: 'error',
                error: message
              }
            : call
        )
      );
    } finally {
      setIsDialing(false);
    }
  }

  return (
    <main className="page">
      <header className="page__header">
        <div>
          <h1>Calling Agent Control Center</h1>
          <p>
            Draft high-quality call scripts in seconds and trigger AI-powered
            outbound calls through Twilio.
          </p>
        </div>
        <div className="page__badges">
          <span className="badge">AI Voice</span>
          <span className="badge">Outbound Automation</span>
          <span className="badge">Twilio Ready</span>
        </div>
      </header>

      <section className="grid">
        <form className="card" onSubmit={handleGenerateScript}>
          <h2>Call Brief</h2>
          <div className="form-grid">
            <label className="field">
              <span>Agent name</span>
              <input
                value={form.agentName}
                onChange={(event) => handleChange('agentName', event.target.value)}
                placeholder="Ava"
              />
            </label>
            <label className="field">
              <span>Contact name</span>
              <input
                value={form.contactName}
                onChange={(event) => handleChange('contactName', event.target.value)}
                placeholder="Jordan Smith"
              />
            </label>
            <label className="field">
              <span>Phone number</span>
              <input
                value={form.phoneNumber}
                onChange={(event) => handleChange('phoneNumber', event.target.value)}
                placeholder="+15555551234"
                required
              />
            </label>
            <label className="field">
              <span>Call objective</span>
              <input
                value={form.objective}
                onChange={(event) => handleChange('objective', event.target.value)}
                placeholder="Confirm tomorrow's onboarding session"
              />
            </label>
          </div>

          <label className="field">
            <span>Key notes (one per line)</span>
            <textarea
              rows={4}
              value={form.keyNotes}
              onChange={(event) => handleChange('keyNotes', event.target.value)}
              placeholder={'Share bullet notes that the agent should cover\nE.g.\n- Mention updated pricing tier\n- Offer to send recap email'}
            />
          </label>

          <div className="form-grid">
            <label className="field">
              <span>Opening line</span>
              <input
                value={form.openingLine}
                onChange={(event) => handleChange('openingLine', event.target.value)}
              />
              <small>Use tokens like {'{{agent}}'} and {'{{contact}}'}.</small>
            </label>
            <label className="field">
              <span>Closing line</span>
              <input
                value={form.closingLine}
                onChange={(event) => handleChange('closingLine', event.target.value)}
              />
              <small>The agent will read this verbatim at the end of the call.</small>
            </label>
          </div>

          <label className="field">
            <span>Voice preset</span>
            <select
              value={form.voice}
              onChange={(event) => handleChange('voice', event.target.value)}
            >
              {voiceOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="form-actions">
            <button
              type="submit"
              className="button button--secondary"
              disabled={isGenerating}
            >
              {isGenerating ? 'Generating script...' : 'Refresh script preview'}
            </button>
            <button
              type="button"
              className="button"
              onClick={handleLaunch}
              disabled={!canLaunch || isDialing}
            >
              {isDialing ? 'Scheduling...' : 'Launch call'}
            </button>
          </div>
        </form>

        <aside className="card">
          <h2>Script Preview</h2>
          <pre className="script-preview">{liveScript}</pre>
          <div className="helper">
            <h3>How it works</h3>
            <ul>
              <li>Fill out the brief and generate a tailored call script.</li>
              <li>Confirm the destination number and hit “Launch call”.</li>
              <li>
                The API triggers a Twilio outbound call that reads your script in the
                selected voice.
              </li>
            </ul>
          </div>
        </aside>
      </section>

      <section className="card">
        <div className="history__header">
          <h2>Recent Calls</h2>
          <p>
            Monitor call creation status, the final script sent to Twilio, and delivery
            metadata.
          </p>
        </div>
        {calls.length === 0 ? (
          <div className="empty-state">
            <strong>No calls launched yet.</strong>
            <span>Build your first script to see history populate here.</span>
          </div>
        ) : (
          <ul className="timeline">
            {calls.map((call) => (
              <li key={call.id} className="timeline__item">
                <div className={`status status--${call.status}`}>
                  {call.status === 'pending' && 'Pending'}
                  {call.status === 'scheduled' && 'Scheduled'}
                  {call.status === 'error' && 'Error'}
                </div>
                <div className="timeline__body">
                  <div className="timeline__meta">
                    <strong>{call.contactName}</strong>
                    <span>{call.phoneNumber}</span>
                    <span>{formatDateTime(call.createdAt)}</span>
                  </div>
                  <p>{call.objective}</p>
                  <details>
                    <summary>View script</summary>
                    <pre>{call.script}</pre>
                  </details>
                  {call.sid && (
                    <p className="timeline__sid">
                      Twilio Call SID
                      <code>{call.sid}</code>
                    </p>
                  )}
                  {call.error && <p className="timeline__error">{call.error}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
