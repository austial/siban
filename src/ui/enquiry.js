import { PROJECT } from '../data/project.js';

const INTERESTS = ['Studio', '1 BHK', '2 BHK', '2.5 BHK', 'Duplex penthouse', 'Retail / showroom', 'Investment / leasing', 'Not sure yet'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function waLink(text) {
  return `https://wa.me/${PROJECT.whatsapp}?text=${encodeURIComponent(text)}`;
}

// Renders the enquiry form into `form`. ctx: { unit, interest, brochure }
export function renderEnquiryForm(form, ctx = {}, { onDone } = {}) {
  const brochure = ctx.brochure ? PROJECT.brochures.find((b) => b.id === ctx.brochure) : null;
  form.innerHTML = `
    <h3 id="modal-title">${brochure ? `Download the ${esc(brochure.title)}` : ctx.unit ? `Enquire about ${esc(ctx.unit)}` : 'Book a visit or ask a question'}</h3>
    <p class="form-sub">${brochure ? 'Share your details and the download starts right away.' : 'We usually reply within a working day.'}</p>
    <div class="field-row">
      <label>Full name<input name="name" required autocomplete="name" /></label>
      <label>Mobile<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="+91" /></label>
    </div>
    <label>Email<input name="email" type="email" autocomplete="email" /></label>
    <div class="field-row">
      <label>Interested in
        <select name="interest">${INTERESTS.map((i) => `<option ${i === ctx.interest ? 'selected' : ''}>${i}</option>`).join('')}</select>
      </label>
      <label>Home / unit<input name="unit" value="${esc(ctx.unit || '')}" placeholder="e.g. A-1204" /></label>
    </div>
    <label>Message<textarea name="message" rows="3" placeholder="Preferred visit date, questions…"></textarea></label>
    <fieldset class="contact-pref"><legend>Reply on</legend>
      <label><input type="radio" name="pref" value="WhatsApp" checked /> WhatsApp</label>
      <label><input type="radio" name="pref" value="Call" /> Call</label>
      <label><input type="radio" name="pref" value="Email" /> Email</label>
    </fieldset>
    <label class="consent"><input type="checkbox" name="consent" required /> I agree to be contacted by the Siban sales team about this enquiry.</label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">${brochure ? 'Download brochure' : 'Send enquiry on WhatsApp'}</button>
    <p class="fine">This website doesn’t store your details — your enquiry opens in WhatsApp (or your email app) addressed to Siban.</p>
  `;
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const err = form.querySelector('.form-error');
    if (!d.name?.trim() || !/^[+\d][\d\s-]{7,}$/.test(d.phone?.trim() || '')) { err.textContent = 'Please add your name and a valid mobile number.'; return; }
    if (!d.consent) { err.textContent = 'Please tick the consent box so we can reply.'; return; }
    err.textContent = '';
    const lines = [
      `Hello Siban team, I’d like to know more${d.unit ? ` about ${d.unit}` : ''}.`,
      `Name: ${d.name}`,
      `Mobile: ${d.phone}`,
      d.email ? `Email: ${d.email}` : null,
      `Interested in: ${d.interest}`,
      d.unit ? `Home: ${d.unit}` : null,
      brochure ? `Downloaded: ${brochure.title}` : null,
      d.message ? `Message: ${d.message}` : null,
      `Reply on: ${d.pref}`,
    ].filter(Boolean);
    const text = lines.join('\n');
    const mail = `mailto:${PROJECT.email}?subject=${encodeURIComponent(`Siban enquiry${d.unit ? ` – ${d.unit}` : ''}`)}&body=${encodeURIComponent(text)}`;
    if (brochure) {
      const a = document.createElement('a');
      a.href = brochure.file; a.download = brochure.file.split('/').pop();
      document.body.appendChild(a); a.click(); a.remove();
    }
    if (d.pref === 'Email') window.location.href = mail;
    else window.open(waLink(text), '_blank', 'noopener');
    form.innerHTML = `
      <div class="form-done">
        <div class="tick">✓</div>
        <h3>Thank you, ${esc(d.name.split(' ')[0])}</h3>
        <p>${d.pref === 'Email' ? 'Your email app should open with the enquiry ready to send.' : 'WhatsApp should open with your enquiry ready to send — just tap send.'}</p>
        <p class="done-links">
          <a href="${waLink(text)}" target="_blank" rel="noopener">Open WhatsApp</a> ·
          <a href="${mail}">Send by email instead</a> ·
          <a href="${PROJECT.phoneHref}">Call ${PROJECT.phone}</a>
        </p>
        ${brochure ? `<p><a class="btn btn-ghost" href="${brochure.file}" download>Download again</a></p>` : ''}
      </div>`;
    onDone?.(d);
  };
}
