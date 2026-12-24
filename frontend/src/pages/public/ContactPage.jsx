import { useState } from 'react';
import { Mail, MapPin, Clock, Send, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function ContactPage() {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest('/market/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      toast.success(res.message || 'Inquiry submitted!');
      setSubmitted(true);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Contact Desk</p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-[var(--text)]">
              Connect With ARTHX
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-3 leading-relaxed">
              Questions about market data transparency, user accounts, or broker desk access? Reach out and our operations team will respond promptly.
            </p>
          </div>

          <div className="space-y-4">
            {[
              { icon: Mail, label: 'Support Desk', value: 'support@arthx.market' },
              { icon: MapPin, label: 'Operations Hub', value: 'Bandra Kurla Complex, Mumbai, India' },
              { icon: Clock, label: 'Desk Hours', value: 'Mon – Fri · 09:00 AM – 06:00 PM IST' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="arthx-card p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#16C784]/12 text-[#16C784] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">{label}</p>
                  <p className="text-sm font-semibold text-[var(--text)]">{value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#16C784]/25 bg-[#16C784]/10 p-4 flex items-start gap-3 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="w-5 h-5 text-[#16C784] shrink-0" />
            <p>
              ARTHX is strictly a stock market information and management platform. We never request brokerage passwords or process real-money trades.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 arthx-card p-6 sm:p-8">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#16C784]/15 text-[#16C784] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[var(--text)]">Message Received</h2>
              <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
                Thank you for reaching out to ARTHX. Your inquiry has been securely logged for our Broker operations team.
              </p>
              <button onClick={() => setSubmitted(false)} className="arthx-btn-secondary">
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <h2 className="font-display text-xl font-bold text-[var(--text)]">Send an Inquiry</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="arthx-label">Full Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Your name"
                    className="arthx-input"
                  />
                </div>
                <div>
                  <label className="arthx-label">Email Address</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@example.com"
                    className="arthx-input"
                  />
                </div>
              </div>
              <div>
                <label className="arthx-label">Subject</label>
                <input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="How can we help?"
                  className="arthx-input"
                />
              </div>
              <div>
                <label className="arthx-label">Message</label>
                <textarea
                  required
                  rows={5}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Write your question or request..."
                  className="arthx-input resize-none"
                />
              </div>
              <button type="submit" disabled={submitting} className="arthx-btn-primary w-full sm:w-auto px-7">
                <Send className="w-4 h-4" />
                {submitting ? 'Sending...' : 'Submit Inquiry'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
