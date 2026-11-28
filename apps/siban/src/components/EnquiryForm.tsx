import { useState } from 'react';
import { PROJECT } from '../data/project';
import { Icon } from '@austial/city3d-react';
import { INTERESTS, buildEnquiry, validEnquiry, type EnquiryContext, type EnquiryData } from '../ui/enquiry';

interface Props {
  ctx?: EnquiryContext;
  variant?: 'card' | 'modal';
}

export default function EnquiryForm({ ctx = {}, variant = 'card' }: Props) {
  const brochure = ctx.brochure ? PROJECT.brochures.find((b) => b.id === ctx.brochure) : null;
  const [done, setDone] = useState<{ name: string; text: string; mail: string; wa: string; pref: string } | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const bad = (f: string) => invalid.has(f) || undefined;
  const clear = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const n = e.currentTarget.name;
    if (invalid.has(n)) { const next = new Set(invalid); next.delete(n); setInvalid(next); if (!next.size) setError(''); }
  };

  if (done) {
    return (
      <div className="form-done">
        <div className="tick"><Icon name="check" size={24} /></div>
        <h3>Thank you, {done.name.split(' ')[0]}</h3>
        <p>
          {done.pref === 'Email'
            ? 'Your email app should open with the enquiry ready to send.'
            : 'WhatsApp should open with your enquiry ready to send — just tap send.'}
        </p>
        <p className="done-links">
          <a href={done.wa} target="_blank" rel="noopener">Open WhatsApp</a> ·{' '}
          <a href={done.mail}>Send by email instead</a> ·{' '}
          <a href={PROJECT.phoneHref}>Call {PROJECT.phone}</a>
        </p>
        {brochure && (
          <p>
            <a className="btn btn-ghost" href={brochure.file} download>Download again</a>
          </p>
        )}
      </div>
    );
  }

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const d = Object.fromEntries(fd) as unknown as EnquiryData & { consent?: string };
    const err = validEnquiry({ ...d, consent: !!fd.get('consent') });
    if (err) {
      const form = e.currentTarget;
      const f = new Set<string>();
      if (!d.name?.trim()) f.add('name');
      if (!/^[+\d][\d\s-]{7,}$/.test((d.phone || '').trim())) f.add('phone');
      if (!f.size && !fd.get('consent')) f.add('consent');
      setInvalid(f);
      setError(err);
      requestAnimationFrame(() => (form.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus());
      return;
    }
    setError('');
    setSending(true);
    const { text, mail, wa } = buildEnquiry(d, brochure?.title);
    if (brochure) {
      const a = document.createElement('a');
      a.href = brochure.file;
      a.download = brochure.file.split('/').pop()!;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    if (d.pref === 'Email') window.location.href = mail;
    else window.open(wa, '_blank', 'noopener');
    setDone({ name: d.name, text, mail, wa, pref: d.pref });
  };

  return (
    <form className="enquiry-form" noValidate onSubmit={submit}>
      <h3 id="modal-title">
        {brochure ? `Download the ${brochure.title}` : ctx.unit ? `Enquire about ${ctx.unit}` : 'Book a visit or ask a question'}
      </h3>
      <p className="form-sub">{brochure ? 'Share your details and the download starts right away.' : 'We usually reply within a working day.'}</p>
      <div className="field-row">
        <label><span>Full name<span className="req" aria-hidden="true">*</span></span><input name="name" required autoComplete="name" aria-invalid={bad('name')} onInput={clear} /></label>
        <label><span>Mobile<span className="req" aria-hidden="true">*</span></span><input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" aria-invalid={bad('phone')} onInput={clear} /></label>
      </div>
      <label>Email<input name="email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={bad('email')} onInput={clear} /></label>
      <div className="field-row">
        <label>
          Interested in
          <select name="interest" defaultValue={ctx.interest || INTERESTS[0]}>
            {INTERESTS.map((i) => <option key={i}>{i}</option>)}
          </select>
        </label>
        <label>Home / unit<input name="unit" defaultValue={ctx.unit || ''} placeholder="e.g. A-1204" /></label>
      </div>
      <label>Message<textarea name="message" rows={3} placeholder="Preferred visit date, questions…" /></label>
      <fieldset className="contact-pref">
        <legend>Reply on</legend>
        <label><input type="radio" name="pref" value="WhatsApp" defaultChecked /> WhatsApp</label>
        <label><input type="radio" name="pref" value="Call" /> Call</label>
        <label><input type="radio" name="pref" value="Email" /> Email</label>
      </fieldset>
      <label className="consent"><input type="checkbox" name="consent" required aria-invalid={bad('consent')} onChange={clear} /> I agree to be contacted by the Siban sales team about this enquiry.</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" type="submit" disabled={sending}>
        <Icon name={brochure ? 'download' : 'arrowRight'} size={16} />
        {brochure ? 'Download brochure' : 'Send enquiry'}
      </button>
      <p className="fine">This website doesn’t store your details — your enquiry opens in WhatsApp (or your email app) addressed to Siban.</p>
      {variant === 'modal' && <input type="hidden" />}
    </form>
  );
}
