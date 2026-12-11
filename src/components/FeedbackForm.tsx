import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { SiteConfig } from '@/lib/supabase';

export function FeedbackForm({ config }: { config: SiteConfig }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [showFallback, setShowFallback] = useState(false);
  const [fallbackText, setFallbackText] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const entry = {
      name: name.trim().slice(0, 80),
      contact: contact.trim().slice(0, 120),
      rating,
      message: message.trim().slice(0, 1500),
    };
    if (!entry.message) return;
    setStatus('Sending...');

    try {
      const { error } = await supabase.from('feedback').insert([entry]);
      if (error) throw error;
      setStatus('Thank you. Your feedback has reached the temple committee. জয় মা!');
      setName('');
      setContact('');
      setRating(0);
      setMessage('');
      setShowFallback(false);
    } catch {
      setStatus('');
      const txt = `Feedback for Buri Kali Mata, Jiaganj\nName: ${entry.name || '-'}\nContact: ${entry.contact || '-'}\nRating: ${entry.rating || '-'}/5\n\n${entry.message}`;
      setFallbackText(txt);
      setShowFallback(true);
    }
  };

  const copyFallback = () => {
    navigator.clipboard.writeText(fallbackText).then(() => {}).catch(() => {});
  };

  return (
    <div className="card" id="feedback">
      <h3>Feedback · মতামত</h3>
      <form onSubmit={handleSubmit} autoComplete="off" style={{ marginTop: '1rem' }}>
        <div className="row2">
          <label>
            Your name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Name"
            />
          </label>
          <label>
            Phone or email (optional)
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              maxLength={120}
              placeholder="So we can reply"
            />
          </label>
        </div>
        <label>
          Your rating
          <span className="stars" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} of 5`}
                className={n <= rating ? 'on' : ''}
                onClick={() => setRating(n)}
              >
                ★
              </button>
            ))}
          </span>
        </label>
        <label>
          Your message
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1500}
            required
            placeholder="Write your feedback, wishes or suggestions"
          />
        </label>
        <button className="btn solid" type="submit">
          Send feedback
        </button>
        <p className="hint" role="status">
          {status}
        </p>
      </form>
      {showFallback && (
        <div className="fallback">
          <p>
            We could not save your message on the site from this view. Copy it and email it to{' '}
            <b>{config.email}</b>.
          </p>
          <textarea readOnly value={fallbackText} />
          <div className="mailrow">
            <button className="btn small" type="button" onClick={copyFallback}>
              Copy message
            </button>
            <a
              className="btn small"
              href={`mailto:${config.email}?subject=${encodeURIComponent('Feedback for Buri Kali Mata')}&body=${encodeURIComponent(fallbackText)}`}
            >
              Open mail app
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
